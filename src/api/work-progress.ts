import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "./client.ts";

export interface WorkProgressUpdate {
  id: string;
  teamMemberId: string;
  projectId?: string | null;
  workOrderId?: string | null;
  scheduledJobId?: string | null;
  progressPercent: number | null;
  status?: string | null;
  notes?: string | null;
  occurredAt: string;
  createdBy: string;
}

function normalizeWorkProgressUpdates(response: unknown): WorkProgressUpdate[] {
  let rawList: unknown = response;
  if (response && typeof response === "object" && !Array.isArray(response)) {
    const body = response as Record<string, unknown>;
    rawList = body.data ?? body.items ?? body.updates ?? [];
  }
  if (!Array.isArray(rawList)) return [];

  const result: WorkProgressUpdate[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const id = String(raw.id ?? "").trim();
    if (!id) continue;

    const rawPct = raw.progressPercent ?? raw.progress_percent;
    const parsedPct =
      rawPct === null || rawPct === undefined || rawPct === ""
        ? null
        : Math.max(0, Math.min(100, Math.round(Number(rawPct))));

    result.push({
      id,
      teamMemberId: String(raw.teamMemberId ?? raw.team_member_id ?? raw.userId ?? raw.user_id ?? ""),
      projectId: (raw.projectId ?? raw.project_id ?? null) as string | null,
      workOrderId: (raw.workOrderId ?? raw.work_order_id ?? null) as string | null,
      scheduledJobId: (raw.scheduledJobId ?? raw.scheduled_job_id ?? null) as string | null,
      progressPercent: parsedPct !== null && Number.isFinite(parsedPct) ? parsedPct : null,
      status: raw.status ? String(raw.status) : null,
      notes: raw.notes ? String(raw.notes) : null,
      occurredAt: String(raw.occurredAt ?? raw.occurred_at ?? raw.createdAt ?? raw.created_at ?? ""),
      createdBy: String(raw.createdBy ?? raw.created_by ?? ""),
    });
  }

  return result.sort((a, b) => {
    const rawA = a.occurredAt ? new Date(a.occurredAt).getTime() : 0;
    const rawB = b.occurredAt ? new Date(b.occurredAt).getTime() : 0;
    const ta = Number.isFinite(rawA) ? rawA : 0;
    const tb = Number.isFinite(rawB) ? rawB : 0;
    return tb - ta;
  });
}

export function useWorkOrderProgress(
  workOrderId: string | undefined,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: ["work-progress-updates", "work-order", workOrderId],
    queryFn: async () => {
      if (!workOrderId) return [];
      const res = await apiClient.get<unknown>(
        `/work-progress-updates?workOrderId=${encodeURIComponent(workOrderId)}`,
      );
      return normalizeWorkProgressUpdates(res);
    },
    enabled: Boolean(workOrderId) && (options?.enabled ?? true),
  });
}

export interface CreateWorkProgressInput {
  teamMemberId: string;
  progressPercent: number;
  notes?: string;
  createdBy: string;
}

export function useCreateWorkProgress(workOrderId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateWorkProgressInput) => {
      if (!Number.isFinite(input.progressPercent)) {
        throw new Error("เปอร์เซ็นต์ความคืบหน้าไม่ถูกต้อง");
      }
      const pct = Math.max(0, Math.min(100, Math.round(input.progressPercent)));
      const trimmedNotes = input.notes?.trim();
      const payload: Record<string, unknown> = {
        teamMemberId: input.teamMemberId,
        workOrderId,
        progressPercent: pct,
        status: pct >= 100 ? "completed" : "in_progress",
        createdBy: input.createdBy,
      };
      if (trimmedNotes) {
        payload.notes = trimmedNotes;
      }
      return apiClient.post<unknown>("/work-progress-updates", payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["work-progress-updates", "work-order", workOrderId] });
    },
  });
}
