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

export type ProjectWorkOrder = {
  id: string;
  number: string;
  title: string;
  description: string | null;
  type: string;
  jobSystem: string | null;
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
  estimatedHours: string | null;
  actualHours: string | null;
  estimatedCost: string | null;
  actualCost: string | null;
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
  priority?: WorkOrderPriority;
  status?: WorkOrderStatus;
  scheduleStart: string;
  scheduleEnd: string;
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
