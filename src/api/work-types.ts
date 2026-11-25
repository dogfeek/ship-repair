// Maps to /work-types -- operations.work_types, full CRUD as of
// CreateWorkTypeDto/UpdateWorkTypeDto in ems-backend.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "./client.ts";

export type WorkType = {
  id: string;
  code: number;
  name: string;
  createdAt: string;
  updatedAt: string;
};

export type CreateWorkTypeInput = { code: number; name: string };
export type UpdateWorkTypeInput = Partial<CreateWorkTypeInput>;

const WORK_TYPES_KEY = ["work-types"] as const;

export function useWorkTypes() {
  return useQuery({
    queryKey: WORK_TYPES_KEY,
    queryFn: () => apiClient.get<WorkType[]>("/work-types"),
  });
}

export function useCreateWorkType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWorkTypeInput) => apiClient.post<WorkType>("/work-types", input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: WORK_TYPES_KEY }),
  });
}

export function useUpdateWorkType(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateWorkTypeInput) => apiClient.patch<WorkType>(`/work-types/${id}`, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: WORK_TYPES_KEY }),
  });
}

export function useDeleteWorkType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete<void>(`/work-types/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: WORK_TYPES_KEY }),
  });
}
