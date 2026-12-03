// Maps to /vessels/:vesselId/projects -- projects.projects, nested under
// its vessel, full CRUD as of CreateVesselProjectDto/UpdateVesselProjectDto
// in ems-backend. vesselId/createdBy are never sent -- the path and the
// authenticated caller supply them server-side.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "./client.ts";

export const PROJECT_STATUSES = ["planning", "active", "on_hold", "completed", "cancelled"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type ProjectPriority = (typeof PROJECT_PRIORITIES)[number];

export type VesselProject = {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  priority: ProjectPriority;
  color: string;
  startDate: string | null;
  dueDate: string | null;
  budget: string | null;
  clientId: string | null;
  vesselId: string;
  berthArrivalDate: string | null;
  berthDepartureDate: string | null;
  portName: string | null;
  ownerName: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
};

export type CreateVesselProjectInput = {
  name: string;
  description?: string;
  status?: ProjectStatus;
  priority?: ProjectPriority;
  color: string;
  startDate?: string;
  dueDate?: string;
  budget?: number;
  clientId?: string;
  berthArrivalDate?: string;
  berthDepartureDate?: string;
  portName?: string;
  ownerName?: string;
};

export type UpdateVesselProjectInput = Partial<Omit<CreateVesselProjectInput, "clientId" | "budget">> & {
  clientId?: string | null;
  budget?: number | null;
};

const key = (vesselId: string) => ["vessels", vesselId, "projects"] as const;

export function useVesselProjects(vesselId: string | undefined) {
  return useQuery({
    queryKey: vesselId ? key(vesselId) : ["vessels", "projects"],
    queryFn: () => apiClient.get<VesselProject[]>(`/vessels/${vesselId}/projects`),
    enabled: !!vesselId,
  });
}

export function useVesselProject(vesselId: string | undefined, projectId: string | undefined) {
  return useQuery({
    queryKey: [...(vesselId ? key(vesselId) : ["vessels", "projects"]), projectId],
    queryFn: () => apiClient.get<VesselProject>(`/vessels/${vesselId}/projects/${projectId}`),
    enabled: !!vesselId && !!projectId,
  });
}

export function useCreateVesselProject(vesselId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateVesselProjectInput) => apiClient.post<VesselProject>(`/vessels/${vesselId}/projects`, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: key(vesselId) });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      void queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
      void queryClient.invalidateQueries({ queryKey: ["technician-reports"] });
      void queryClient.invalidateQueries({ queryKey: ["job-parts"] });
    },
  });
}

export function useUpdateVesselProject(vesselId: string, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateVesselProjectInput) => apiClient.patch<VesselProject>(`/vessels/${vesselId}/projects/${projectId}`, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: key(vesselId) });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      void queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
      void queryClient.invalidateQueries({ queryKey: ["technician-reports"] });
      void queryClient.invalidateQueries({ queryKey: ["job-parts"] });
    },
  });
}

export function useDeleteVesselProject(vesselId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (projectId: string) => apiClient.delete<void>(`/vessels/${vesselId}/projects/${projectId}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: key(vesselId) });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      void queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
      void queryClient.invalidateQueries({ queryKey: ["technician-reports"] });
      void queryClient.invalidateQueries({ queryKey: ["job-parts"] });
    },
  });
}
