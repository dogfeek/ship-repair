// Maps to /projects/:projectId/work-orders -- operations.work_orders,
// nested under its project, full CRUD as of CreateProjectWorkOrderDto/
// UpdateProjectWorkOrderDto in ems-backend. number/type/projectId/createdBy
// are never sent -- number is DB-generated (WO-000001 style), type is
// always "other", projectId comes from the path, createdBy from the
// authenticated caller.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "./client.ts";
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
  assignedTo?: string | null;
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
};

const EXTRAS_KEY = "ems_wo_extras_store";

function getExtrasStore(): Record<string, WorkOrderExtras> {
  try {
    const raw = localStorage.getItem(EXTRAS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveWorkOrderExtras(id: string, extras: WorkOrderExtras) {
  try {
    const store = getExtrasStore();
    store[id] = { ...(store[id] || {}), ...extras };
    localStorage.setItem(EXTRAS_KEY, JSON.stringify(store));
  } catch {
    // ignore
  }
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
  if (input.assignedTo !== undefined) dto.assignedTo = input.assignedTo;
  if (input.technicianIds !== undefined) dto.technicianIds = input.technicianIds;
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
      const store = getExtrasStore();
      return (list || []).map((wo) => {
        const extra = store[wo.id];
        return {
          ...wo,
          jobSystem: wo.jobSystem ?? extra?.jobSystem ?? null,
          workNature: wo.workNature ?? extra?.workNature ?? null,
          progress: wo.progress ?? extra?.progress ?? null,
          estimatedHours: wo.estimatedHours ?? (extra?.estimatedHours !== undefined && extra?.estimatedHours !== null ? String(extra.estimatedHours) : null),
          actualHours: wo.actualHours ?? (extra?.actualHours !== undefined && extra?.actualHours !== null ? String(extra.actualHours) : null),
          estimatedCost: wo.estimatedCost ?? (extra?.estimatedCost !== undefined && extra?.estimatedCost !== null ? String(extra.estimatedCost) : null),
          actualCost: wo.actualCost ?? (extra?.actualCost !== undefined && extra?.actualCost !== null ? String(extra.actualCost) : null),
        };
      });
    },
    enabled: !!projectId,
  });
}

export function useProjectWorkOrder(projectId: string | undefined, id: string | undefined) {
  return useQuery({
    queryKey: [...(projectId ? key(projectId) : ["projects", "work-orders"]), id],
    queryFn: async () => {
      const wo = await apiClient.get<ProjectWorkOrder>(`/projects/${projectId}/work-orders/${id}`);
      const extra = id ? getExtrasStore()[id] : undefined;
      if (!wo) return wo;
      return {
        ...wo,
        jobSystem: wo.jobSystem ?? extra?.jobSystem ?? null,
        workNature: wo.workNature ?? extra?.workNature ?? null,
        progress: wo.progress ?? extra?.progress ?? null,
        estimatedHours: wo.estimatedHours ?? (extra?.estimatedHours !== undefined && extra?.estimatedHours !== null ? String(extra.estimatedHours) : null),
        actualHours: wo.actualHours ?? (extra?.actualHours !== undefined && extra?.actualHours !== null ? String(extra.actualHours) : null),
        estimatedCost: wo.estimatedCost ?? (extra?.estimatedCost !== undefined && extra?.estimatedCost !== null ? String(extra.estimatedCost) : null),
        actualCost: wo.actualCost ?? (extra?.actualCost !== undefined && extra?.actualCost !== null ? String(extra.actualCost) : null),
      };
    },
    enabled: !!projectId && !!id,
  });
}

export function useCreateProjectWorkOrder(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateProjectWorkOrderInput) => {
      const sanitized = sanitizeForBackend(input);
      const res = await apiClient.post<ProjectWorkOrder>(`/projects/${projectId}/work-orders`, sanitized);
      if (res?.id) {
        saveWorkOrderExtras(res.id, {
          jobSystem: input.jobSystem,
          workNature: input.workNature,
          progress: input.progress,
          estimatedHours: input.estimatedHours,
          estimatedCost: input.estimatedCost,
          actualHours: input.actualHours,
          actualCost: input.actualCost,
        });
      }
      return res;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(projectId) }),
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
      const res = await apiClient.patch<ProjectWorkOrder>(`/projects/${projectId}/work-orders/${targetId}`, sanitized);
      saveWorkOrderExtras(targetId, {
        ...(input.jobSystem !== undefined && { jobSystem: input.jobSystem }),
        ...(input.workNature !== undefined && { workNature: input.workNature }),
        ...(input.progress !== undefined && { progress: input.progress }),
        ...(input.estimatedHours !== undefined && { estimatedHours: input.estimatedHours }),
        ...(input.estimatedCost !== undefined && { estimatedCost: input.estimatedCost }),
        ...(input.actualHours !== undefined && { actualHours: input.actualHours }),
        ...(input.actualCost !== undefined && { actualCost: input.actualCost }),
      });
      return res;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(projectId) }),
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
