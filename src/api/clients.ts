// Maps to /crm/clients -- crm.clients, full CRUD as of CreateClientDto/
// UpdateClientDto in ems-backend (read from the real DTO/entity/controller
// directly, not the trimmed subset ems-frontend's own api/clients.ts
// exposes). Permission-guarded (crm.read/create/update/delete), unlike
// this app's other, JwtAuthGuard-only routes -- a 403 here is expected
// and real, not a bug.
//
// lastContactDate/nextFollowUpDate exist on the entity but are
// trigger-maintained from crm.interactions and are NOT in either DTO --
// correctly absent from both Create/UpdateClientInput below, and from
// every form.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "./client.ts";

export const CLIENT_STATUSES = ["lead", "prospect", "active", "inactive", "churned"] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];

export const PIPELINE_STAGES = ["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];

export type Client = {
  id: string;
  name: string;
  companyName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  website: string | null;
  industry: string | null;
  status: ClientStatus;
  pipelineStage: PipelineStage;
  tags: string[] | null;
  assignedTo: string | null;
  dealValue: string | null;
  lastContactDate: string | null;
  nextFollowUpDate: string | null;
  source: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
};

export type CreateClientInput = {
  name: string;
  companyName?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  country?: string;
  website?: string;
  industry?: string;
  status?: ClientStatus;
  pipelineStage?: PipelineStage;
  tags?: string[];
  assignedTo?: string;
  dealValue?: number;
  source?: string;
  notes?: string;
};

export type UpdateClientInput = Partial<
  Omit<
    CreateClientInput,
    | "companyName"
    | "email"
    | "phone"
    | "address"
    | "city"
    | "country"
    | "website"
    | "industry"
    | "source"
    | "notes"
    | "assignedTo"
    | "dealValue"
  >
> & {
  companyName?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  website?: string | null;
  industry?: string | null;
  source?: string | null;
  notes?: string | null;
  assignedTo?: string | null;
  dealValue?: number | null;
};

const CLIENTS_KEY = ["clients"] as const;

// Shared by this module's own Clients page AND the vessel-project
// drawer's client selector -- one query key, so a create/update/delete
// here invalidates both without either needing to know about the other.
export function useClients(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: CLIENTS_KEY,
    queryFn: () => apiClient.get<Client[]>("/crm/clients"),
    enabled: options?.enabled ?? true,
  });
}

export function useClient(id: string | undefined) {
  return useQuery({
    queryKey: [...CLIENTS_KEY, id],
    queryFn: () => apiClient.get<Client>(`/crm/clients/${id}`),
    enabled: !!id,
  });
}

export function useCreateClient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateClientInput) => apiClient.post<Client>("/crm/clients", input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLIENTS_KEY }),
  });
}

export function useUpdateClient(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateClientInput) => apiClient.patch<Client>(`/crm/clients/${id}`, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLIENTS_KEY }),
  });
}

export function useDeleteClient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete<void>(`/crm/clients/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLIENTS_KEY }),
  });
}
