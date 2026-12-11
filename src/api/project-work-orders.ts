// Maps to /projects/:projectId/work-orders -- operations.work_orders,
// nested under its project, full CRUD as of CreateProjectWorkOrderDto/
// UpdateProjectWorkOrderDto in ems-backend. number/type/projectId/createdBy
// are never sent -- number is DB-generated (WO-000001 style), type is
// always "other", projectId comes from the path, createdBy from the
// authenticated caller.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, ApiError } from "./client.ts";
import {
  deleteDispatchesByWorkOrderId,
  reconcileDispatchesWithWorkOrders,
} from "./technician-dispatches.ts";

export const WORK_ORDER_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type WorkOrderPriority = (typeof WORK_ORDER_PRIORITIES)[number];

export const WORK_ORDER_STATUSES = ["open", "in_progress", "on_hold", "completed", "cancelled"] as const;
export type WorkOrderStatus = (typeof WORK_ORDER_STATUSES)[number];

export const JOB_SYSTEMS = [
  "electrical_electronic",
  "generator_power",
  "engine_room_pumps_auxiliary",
  "cooling",
  "water_maker",
  "plumbing",
  "cleaning",
  "others",
] as const;
export type JobSystem = (typeof JOB_SYSTEMS)[number];

export const JOB_SYSTEM_LABELS: Record<JobSystem, { th: string; en: string }> = {
  electrical_electronic: { th: "ระบบไฟฟ้า & อิเล็กทรอนิกส์", en: "Electrical & Electronic" },
  generator_power: { th: "เครื่องกำเนิดไฟฟ้า & กำลังไฟ", en: "Generator & Power" },
  engine_room_pumps_auxiliary: { th: "ห้องเครื่อง & ปั๊ม", en: "Engine Room & Pumps" },
  cooling: { th: "ระบบทำความเย็น / แอร์", en: "Cooling & HVAC" },
  water_maker: { th: "ระบบผลิตน้ำจืด", en: "Water Maker" },
  plumbing: { th: "ระบบท่อ & สุขาภิบาล", en: "Plumbing" },
  cleaning: { th: "งานทำความสะอาด & ขัดพ่นสี", en: "Cleaning & Coating" },
  others: { th: "ระบบอื่นๆ", en: "Others" },
};

export const WORK_NATURES = [
  "service",
  "repair",
  "new_installation",
  "rebuild",
  "additional_work",
] as const;
export type WorkNature = (typeof WORK_NATURES)[number];

export const WORK_NATURE_LABELS: Record<WorkNature, { th: string; en: string }> = {
  service: { th: "ตรวจเช็คตามระยะ", en: "Service" },
  repair: { th: "งานซ่อมแซม", en: "Repair" },
  new_installation: { th: "ติดตั้งใหม่", en: "New Installation" },
  rebuild: { th: "โอเวอร์ฮอล / ยกเครื่อง", en: "Rebuild" },
  additional_work: { th: "งานเพิ่มเติม", en: "Additional Work" },
};

export type ProjectWorkOrder = {
  id: string;
  number: string;
  title: string;
  description: string | null;
  type: string;
  jobSystem: JobSystem | string | null;
  workNature?: WorkNature | string | null;
  workTypeId: string | null;
  priority: WorkOrderPriority;
  status: WorkOrderStatus;
  assetId: string | null;
  projectId: string;
  assignedTo: string | null;
  requestedBy: string | null;
  scheduleStart: string;
  scheduleEnd: string;
  billable: boolean;
  completedDate: string | null;
  estimatedHours: string | number | null;
  actualHours: string | number | null;
  estimatedCost: string | number | null;
  actualCost: string | number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  progress?: number | null;
  laborHours?: number | null;
  laborRate?: number | null;
  gasMode?: "unit" | "direct" | null;
  gasQty?: number | null;
  gasUnitPrice?: number | null;
  gasAmount?: number | null;
  partsExtraCost?: number | null;
  otherCost?: number | null;
  includeVat?: boolean | null;
  technicians: { id: string; name: string }[];
};

export type CreateProjectWorkOrderInput = {
  title: string;
  description?: string;
  workTypeId?: string;
  jobSystem?: JobSystem | null;
  workNature?: WorkNature | null;
  priority?: WorkOrderPriority;
  status?: WorkOrderStatus;
  scheduleStart: string;
  scheduleEnd: string;
  progress?: number | null;
  estimatedHours?: number | null;
  actualHours?: number | null;
  estimatedCost?: number | null;
  actualCost?: number | null;
  laborHours?: number | null;
  laborRate?: number | null;
  gasMode?: "unit" | "direct" | null;
  gasQty?: number | null;
  gasUnitPrice?: number | null;
  gasAmount?: number | null;
  partsExtraCost?: number | null;
  otherCost?: number | null;
  includeVat?: boolean | null;
  billable?: boolean;
  notes?: string;
  assignedTo?: string | null;
  technicianIds?: string[];
};

export type UpdateProjectWorkOrderInput = Partial<CreateProjectWorkOrderInput> & {
  id?: string;
};

// DTO shape strictly accepted by NestJS ValidationPipe (CreateProjectWorkOrderDto / UpdateProjectWorkOrderDto)
type StrictBackendWorkOrderDto = {
  title?: string;
  description?: string;
  workTypeId?: string;
  priority?: WorkOrderPriority;
  status?: WorkOrderStatus;
  scheduleStart?: string;
  scheduleEnd?: string;
  billable?: boolean;
  notes?: string;
  technicianIds?: string[];
};

export type WorkOrderExtras = {
  jobSystem?: JobSystem | null;
  workNature?: WorkNature | null;
  progress?: number | null;
  estimatedHours?: number | null;
  actualHours?: number | null;
  estimatedCost?: number | null;
  actualCost?: number | null;
  laborHours?: number | null;
  laborRate?: number | null;
  gasMode?: "unit" | "direct" | null;
  gasQty?: number | null;
  gasUnitPrice?: number | null;
  gasAmount?: number | null;
  partsExtraCost?: number | null;
  otherCost?: number | null;
  includeVat?: boolean | null;
};

const WO_META_RE = /\s*\[WO_META:(\{[\s\S]*?\})\]/;

function parseWorkOrderNotes(rawNotes?: string | null): { cleanNotes: string | null; extras: WorkOrderExtras } {
  const raw = rawNotes ?? "";
  const match = raw.match(WO_META_RE);
  let extras: WorkOrderExtras = {};
  if (match) {
    try {
      extras = JSON.parse(match[1]) as WorkOrderExtras;
    } catch {
      extras = {};
    }
  }
  const clean = raw.replace(WO_META_RE, "").trim();
  return { cleanNotes: clean || null, extras };
}

function formatWorkOrderNotes(cleanNotes?: string | null, extras?: WorkOrderExtras): string | undefined {
  const base = (cleanNotes ?? "").replace(WO_META_RE, "").trim();
  const filteredExtras: Record<string, unknown> = {};
  if (extras) {
    for (const [k, v] of Object.entries(extras)) {
      if (v !== undefined && v !== null) {
        filteredExtras[k] = v;
      }
    }
  }
  if (Object.keys(filteredExtras).length > 0) {
    const metaTag = `[WO_META:${JSON.stringify(filteredExtras)}]`;
    return base ? `${base} ${metaTag}` : metaTag;
  }
  return base || undefined;
}

export function normalizeProjectWorkOrder(wo: ProjectWorkOrder): ProjectWorkOrder {
  const { cleanNotes, extras } = parseWorkOrderNotes(wo.notes);
  return {
    ...wo,
    notes: cleanNotes,
    technicians: Array.isArray(wo.technicians) ? wo.technicians : [],
    jobSystem: wo.jobSystem ?? extras.jobSystem ?? null,
    workNature: wo.workNature ?? extras.workNature ?? null,
    progress: wo.progress ?? extras.progress ?? null,
    estimatedHours:
      wo.estimatedHours ??
      (extras.estimatedHours !== undefined && extras.estimatedHours !== null ? String(extras.estimatedHours) : null),
    actualHours:
      wo.actualHours ??
      (extras.actualHours !== undefined && extras.actualHours !== null ? String(extras.actualHours) : null),
    estimatedCost:
      wo.estimatedCost ??
      (extras.estimatedCost !== undefined && extras.estimatedCost !== null ? String(extras.estimatedCost) : null),
    actualCost:
      wo.actualCost ??
      (extras.actualCost !== undefined && extras.actualCost !== null ? String(extras.actualCost) : null),
    laborHours: wo.laborHours ?? extras.laborHours ?? null,
    laborRate: wo.laborRate ?? extras.laborRate ?? null,
    gasMode: wo.gasMode ?? extras.gasMode ?? null,
    gasQty: wo.gasQty ?? extras.gasQty ?? null,
    gasUnitPrice: wo.gasUnitPrice ?? extras.gasUnitPrice ?? null,
    gasAmount: wo.gasAmount ?? extras.gasAmount ?? null,
    partsExtraCost: wo.partsExtraCost ?? extras.partsExtraCost ?? null,
    otherCost: wo.otherCost ?? extras.otherCost ?? null,
    includeVat: wo.includeVat ?? extras.includeVat ?? null,
  };
}

function sanitizeForBackend(input: CreateProjectWorkOrderInput | UpdateProjectWorkOrderInput): StrictBackendWorkOrderDto {
  const dto: StrictBackendWorkOrderDto = {};
  if (input.title !== undefined) dto.title = input.title;
  if (input.description !== undefined) dto.description = input.description;
  if (input.workTypeId !== undefined && input.workTypeId !== "__none__" && input.workTypeId !== "") {
    dto.workTypeId = input.workTypeId;
  }
  if (input.priority !== undefined) dto.priority = input.priority;
  if (input.status !== undefined) dto.status = input.status;
  if (input.scheduleStart !== undefined) dto.scheduleStart = input.scheduleStart;
  if (input.scheduleEnd !== undefined) dto.scheduleEnd = input.scheduleEnd;
  if (input.billable !== undefined) dto.billable = input.billable;
  if (input.notes !== undefined) dto.notes = input.notes;
  if (input.technicianIds !== undefined) {
    dto.technicianIds = input.technicianIds;
  }
  return dto;
}

const key = (projectId: string) => ["projects", projectId, "work-orders"] as const;

export function useProjectWorkOrders(projectId: string | undefined) {
  return useQuery({
    queryKey: projectId ? key(projectId) : ["projects", "work-orders"],
    queryFn: async () => {
      const list = await apiClient.get<ProjectWorkOrder[]>(`/projects/${projectId}/work-orders`);
      if (projectId && Array.isArray(list)) {
        reconcileDispatchesWithWorkOrders(projectId, list);
      }
      return (list || []).map(normalizeProjectWorkOrder);
    },
    enabled: !!projectId,
  });
}

export function useProjectWorkOrder(projectId: string | undefined, id: string | undefined) {
  return useQuery({
    queryKey: [...(projectId ? key(projectId) : ["projects", "work-orders"]), id],
    queryFn: async () => {
      const wo = await apiClient.get<ProjectWorkOrder>(`/projects/${projectId}/work-orders/${id}`);
      if (!wo) return wo;
      return normalizeProjectWorkOrder(wo);
    },
    enabled: !!projectId && !!id,
  });
}

async function syncWorkOrderNumericColumns(
  id: string,
  input: {
    jobSystem?: JobSystem | null;
    estimatedHours?: number | null;
    actualHours?: number | null;
    estimatedCost?: number | null;
  },
) {
  const patch: Record<string, unknown> = {};
  if (input.jobSystem !== undefined) patch.jobSystem = input.jobSystem;
  if (input.estimatedHours !== undefined) patch.estimatedHours = input.estimatedHours;
  if (input.actualHours !== undefined) patch.actualHours = input.actualHours;
  if (input.estimatedCost !== undefined) patch.estimatedCost = input.estimatedCost;
  if (Object.keys(patch).length === 0) return;
  try {
    await apiClient.patch<ProjectWorkOrder>(`/work-orders/${id}`, patch);
  } catch (err) {
    if (err instanceof ApiError && (err.statusCode === 403 || err.statusCode === 404 || err.statusCode === 405)) {
      return;
    }
    throw err;
  }
}

export function useCreateProjectWorkOrder(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateProjectWorkOrderInput) => {
      const sanitized = sanitizeForBackend(input);
      const formattedNotes = formatWorkOrderNotes(input.notes, {
        jobSystem: input.jobSystem,
        workNature: input.workNature,
        progress: input.progress,
        estimatedHours: input.estimatedHours,
        estimatedCost: input.estimatedCost,
        actualHours: input.actualHours,
        actualCost: input.actualCost,
      });
      if (formattedNotes !== undefined) {
        sanitized.notes = formattedNotes;
      }
      const res = await apiClient.post<ProjectWorkOrder>(`/projects/${projectId}/work-orders`, sanitized);
      if (res?.id) {
        await syncWorkOrderNumericColumns(res.id, {
          jobSystem: input.jobSystem,
          estimatedHours: input.estimatedHours,
          actualHours: input.actualHours,
          estimatedCost: input.estimatedCost,
        });
      }
      return res ? normalizeProjectWorkOrder(res) : res;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: key(projectId) });
      void queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
    },
  });
}

export function useUpdateProjectWorkOrder(projectId: string, id?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: UpdateProjectWorkOrderInput) => {
      const targetId = input.id || id;
      if (!targetId) {
        throw new Error("Work order ID is required for update (ไม่พบรหัสใบสั่งงาน)");
      }
      const sanitized = sanitizeForBackend(input);
      const hasExtraUpdate =
        input.notes !== undefined ||
        input.jobSystem !== undefined ||
        input.workNature !== undefined ||
        input.progress !== undefined ||
        input.estimatedHours !== undefined ||
        input.estimatedCost !== undefined ||
        input.actualHours !== undefined ||
        input.actualCost !== undefined ||
        input.laborHours !== undefined ||
        input.laborRate !== undefined ||
        input.gasMode !== undefined ||
        input.gasQty !== undefined ||
        input.gasUnitPrice !== undefined ||
        input.gasAmount !== undefined ||
        input.partsExtraCost !== undefined ||
        input.otherCost !== undefined ||
        input.includeVat !== undefined;

      if (hasExtraUpdate) {
        const cachedList = queryClient.getQueryData<ProjectWorkOrder[]>(key(projectId));
        const cachedItem = cachedList?.find((w) => w.id === targetId);
        let existingNotes = cachedItem?.notes ?? null;
        let existingExtras: WorkOrderExtras = cachedItem
          ? {
              jobSystem: (cachedItem.jobSystem as JobSystem | null | undefined) ?? null,
              workNature: (cachedItem.workNature as WorkNature | null | undefined) ?? null,
              progress: cachedItem.progress,
              estimatedHours: cachedItem.estimatedHours !== null ? Number(cachedItem.estimatedHours) : null,
              estimatedCost: cachedItem.estimatedCost !== null ? Number(cachedItem.estimatedCost) : null,
              actualHours: cachedItem.actualHours !== null ? Number(cachedItem.actualHours) : null,
              actualCost: cachedItem.actualCost !== null ? Number(cachedItem.actualCost) : null,
              laborHours: cachedItem.laborHours ?? null,
              laborRate: cachedItem.laborRate ?? null,
              gasMode: cachedItem.gasMode ?? null,
              gasQty: cachedItem.gasQty ?? null,
              gasUnitPrice: cachedItem.gasUnitPrice ?? null,
              gasAmount: cachedItem.gasAmount ?? null,
              partsExtraCost: cachedItem.partsExtraCost ?? null,
              otherCost: cachedItem.otherCost ?? null,
              includeVat: cachedItem.includeVat ?? null,
            }
          : {};
        if (!cachedItem) {
          const rawExisting = await apiClient.get<ProjectWorkOrder>(`/projects/${projectId}/work-orders/${targetId}`);
          const parsed = parseWorkOrderNotes(rawExisting?.notes);
          existingNotes = parsed.cleanNotes;
          existingExtras = parsed.extras;
        }
        const mergedExtras: WorkOrderExtras = {
          ...existingExtras,
          ...(input.jobSystem !== undefined && { jobSystem: input.jobSystem }),
          ...(input.workNature !== undefined && { workNature: input.workNature }),
          ...(input.progress !== undefined && { progress: input.progress }),
          ...(input.estimatedHours !== undefined && { estimatedHours: input.estimatedHours }),
          ...(input.estimatedCost !== undefined && { estimatedCost: input.estimatedCost }),
          ...(input.actualHours !== undefined && { actualHours: input.actualHours }),
          ...(input.actualCost !== undefined && { actualCost: input.actualCost }),
          ...(input.laborHours !== undefined && { laborHours: input.laborHours }),
          ...(input.laborRate !== undefined && { laborRate: input.laborRate }),
          ...(input.gasMode !== undefined && { gasMode: input.gasMode }),
          ...(input.gasQty !== undefined && { gasQty: input.gasQty }),
          ...(input.gasUnitPrice !== undefined && { gasUnitPrice: input.gasUnitPrice }),
          ...(input.gasAmount !== undefined && { gasAmount: input.gasAmount }),
          ...(input.partsExtraCost !== undefined && { partsExtraCost: input.partsExtraCost }),
          ...(input.otherCost !== undefined && { otherCost: input.otherCost }),
          ...(input.includeVat !== undefined && { includeVat: input.includeVat }),
        };
        const hasExplicitMetaUpdate =
          input.estimatedHours !== undefined ||
          input.estimatedCost !== undefined ||
          input.actualHours !== undefined ||
          input.actualCost !== undefined ||
          input.laborHours !== undefined ||
          input.laborRate !== undefined ||
          input.gasMode !== undefined ||
          input.gasQty !== undefined ||
          input.gasUnitPrice !== undefined ||
          input.gasAmount !== undefined ||
          input.partsExtraCost !== undefined ||
          input.otherCost !== undefined ||
          input.includeVat !== undefined;
        const formattedNotes = formatWorkOrderNotes(
          input.notes !== undefined ? input.notes : existingNotes,
          mergedExtras,
        );
        if (formattedNotes !== undefined) {
          sanitized.notes = formattedNotes;
        } else if (hasExplicitMetaUpdate) {
          sanitized.notes = "";
        }
      }

      const res = await apiClient.patch<ProjectWorkOrder>(`/projects/${projectId}/work-orders/${targetId}`, sanitized);
      await syncWorkOrderNumericColumns(targetId, {
        jobSystem: input.jobSystem,
        estimatedHours: input.estimatedHours,
        actualHours: input.actualHours,
        estimatedCost: input.estimatedCost,
      });
      return res ? normalizeProjectWorkOrder(res) : res;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: key(projectId) });
      void queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
    },
  });
}

export function useDeleteProjectWorkOrder(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await apiClient.delete<void>(`/projects/${projectId}/work-orders/${id}`);
      deleteDispatchesByWorkOrderId(id);
      return res;
    },
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: key(projectId) });
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches", "work-order", id] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}
