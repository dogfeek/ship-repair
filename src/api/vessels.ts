// Maps to /vessels -- projects.vessels, full CRUD as of
// CreateVesselDto/UpdateVesselDto in ems-backend.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "./client.ts";

export type Vessel = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
};

export type CreateVesselInput = { name: string };
export type UpdateVesselInput = { name?: string };

const VESSELS_KEY = ["vessels"] as const;

export function useVessels() {
  return useQuery({
    queryKey: VESSELS_KEY,
    queryFn: () => apiClient.get<Vessel[]>("/vessels"),
  });
}

export function useVessel(id: string | undefined) {
  return useQuery({
    queryKey: [...VESSELS_KEY, id],
    queryFn: () => apiClient.get<Vessel>(`/vessels/${id}`),
    enabled: !!id,
  });
}

export function useCreateVessel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateVesselInput) => apiClient.post<Vessel>("/vessels", input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: VESSELS_KEY }),
  });
}

export function useUpdateVessel(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateVesselInput) => apiClient.patch<Vessel>(`/vessels/${id}`, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: VESSELS_KEY }),
  });
}

export function useDeleteVessel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete<void>(`/vessels/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: VESSELS_KEY }),
  });
}
