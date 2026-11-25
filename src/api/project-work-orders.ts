// Maps to /projects/:projectId/work-orders -- operations.work_orders,
// nested under its project, full CRUD as of CreateProjectWorkOrderDto/
// UpdateProjectWorkOrderDto in ems-backend. number/type/projectId/createdBy
// are never sent -- number is DB-generated (WO-000001 style), type is
// always "other", projectId comes from the path, createdBy from the
// authenticated caller.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "./client.ts";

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
  water_maker: { th: "ระบบผลิตน้ำจืด (Water Maker)", en: "Water Maker" },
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
  service: { th: "ตรวจเช็คตามระยะ (Service)", en: "Service" },
  repair: { th: "งานซ่อมแซม (Repair)", en: "Repair" },
  new_installation: { th: "ติดตั้งใหม่ (New Installation)", en: "New Installation" },
  rebuild: { th: "โอเวอร์ฮอล / ยกเครื่อง (Rebuild)", en: "Rebuild" },
  additional_work: { th: "งานเพิ่มเติม (Additional)", en: "Additional Work" },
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
  progress: number | null;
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
  technicianIds?: string[];
};

export type UpdateProjectWorkOrderInput = Partial<CreateProjectWorkOrderInput>;

const key = (projectId: string) => ["projects", projectId, "work-orders"] as const;

export function useProjectWorkOrders(projectId: string | undefined) {
  return useQuery({
    queryKey: projectId ? key(projectId) : ["projects", "work-orders"],
    queryFn: () => apiClient.get<ProjectWorkOrder[]>(`/projects/${projectId}/work-orders`),
    enabled: !!projectId,
  });
}

export function useProjectWorkOrder(projectId: string | undefined, id: string | undefined) {
  return useQuery({
    queryKey: [...(projectId ? key(projectId) : ["projects", "work-orders"]), id],
    queryFn: () => apiClient.get<ProjectWorkOrder>(`/projects/${projectId}/work-orders/${id}`),
    enabled: !!projectId && !!id,
  });
}

export function useCreateProjectWorkOrder(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProjectWorkOrderInput) => apiClient.post<ProjectWorkOrder>(`/projects/${projectId}/work-orders`, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(projectId) }),
  });
}

export function useUpdateProjectWorkOrder(projectId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProjectWorkOrderInput) => apiClient.patch<ProjectWorkOrder>(`/projects/${projectId}/work-orders/${id}`, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(projectId) }),
  });
}

export function useDeleteProjectWorkOrder(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete<void>(`/projects/${projectId}/work-orders/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(projectId) }),
  });
}
