// Maps to GET /work-sessions in ems-backend (hr.work_sessions)
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "./client.ts";

export type WorkSession = {
  id: string;
  teamMemberId: string;
  projectId: string | null;
  workOrderId: string | null;
  scheduledJobId: string | null;
  taskId: string | null;
  status: string;
  currentSegmentType?: string | null;
  checkInAt: string;
  startedAt: string | null;
  checkOutAt: string | null;
  checkoutType: string;
  jobStatusAtCheckout?: string | null;
  notes?: string | null;
  createdAt: string;
};

function normalizeWorkSessions(response: unknown): WorkSession[] {
  let rows: unknown[];
  if (Array.isArray(response)) {
    rows = response;
  } else if (response && typeof response === "object") {
    const body = response as Record<string, unknown>;
    const list = body.data ?? body.items ?? body.workSessions ?? body.sessions;
    if (!Array.isArray(list)) throw new Error("Work sessions API returned an invalid response.");
    rows = list;
  } else {
    throw new Error("Work sessions API returned an invalid response.");
  }

  return rows
    .map((value): WorkSession | null => {
      if (!value || typeof value !== "object") return null;
      const raw = value as Record<string, unknown>;
      const id = String(raw.id ?? "").trim();
      if (!id) return null;
      return {
        ...(raw as unknown as WorkSession),
        id,
        teamMemberId: String(raw.teamMemberId ?? raw.userId ?? raw.user_id ?? raw.team_member_id ?? ""),
        projectId: String(raw.projectId ?? raw.project_id ?? "") || null,
        workOrderId: String(raw.workOrderId ?? raw.work_order_id ?? "") || null,
        scheduledJobId: String(raw.scheduledJobId ?? raw.scheduled_job_id ?? "") || null,
        taskId: String(raw.taskId ?? raw.task_id ?? "") || null,
        status: String(raw.status ?? ""),
        currentSegmentType: String(raw.currentSegmentType ?? raw.current_segment_type ?? "") || null,
        startedAt: String(raw.startedAt ?? raw.started_at ?? "") || null,
        checkOutAt: String(raw.checkOutAt ?? raw.check_out_at ?? "") || null,
        checkoutType: String(raw.checkoutType ?? raw.checkout_type ?? ""),
        jobStatusAtCheckout: String(raw.jobStatusAtCheckout ?? raw.job_status_at_checkout ?? "") || null,
        notes: String(raw.notes ?? "") || null,
        checkInAt: String(raw.checkInAt ?? raw.check_in_at ?? ""),
        createdAt: String(raw.createdAt ?? raw.created_at ?? ""),
      };
    })
    .filter((s): s is WorkSession => s !== null);
}

function sortWorkSessions(list: WorkSession[]) {
  return [...list].sort((a, b) => {
    const tA = new Date(a.checkInAt || a.createdAt).getTime();
    const tB = new Date(b.checkInAt || b.createdAt).getTime();
    return (Number.isFinite(tA) ? tA : 0) - (Number.isFinite(tB) ? tB : 0);
  });
}

export function useAllWorkSessions(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ["work-sessions"],
    queryFn: async () => sortWorkSessions(normalizeWorkSessions(await apiClient.get<unknown>("/work-sessions"))),
    enabled: options?.enabled ?? true,
  });
}

export function useWorkOrderSessions(workOrderId: string | undefined, scheduledJobIds?: string[]) {
  const sjKey = scheduledJobIds?.join(",") ?? "";
  return useQuery({
    queryKey: ["work-sessions", "work-order", workOrderId, sjKey],
    queryFn: async () => {
      if (!workOrderId) return [];
      const sjSet = new Set((scheduledJobIds ?? []).map((id) => id.trim().toLowerCase()).filter(Boolean));
      if (sjSet.size > 0) {
        const [woRes, allRes] = await Promise.all([
          apiClient.get<unknown>(`/work-sessions?workOrderId=${encodeURIComponent(workOrderId)}`).catch(() => []),
          apiClient.get<unknown>("/work-sessions").catch(() => []),
        ]);
        const mergedMap = new Map<string, WorkSession>();
        for (const s of [...normalizeWorkSessions(woRes), ...normalizeWorkSessions(allRes)]) {
          if (
            s.workOrderId === workOrderId ||
            (Boolean(s.scheduledJobId) && sjSet.has(s.scheduledJobId!.toLowerCase()))
          ) {
            mergedMap.set(s.id, s);
          }
        }
        return sortWorkSessions(Array.from(mergedMap.values()));
      }
      const res = await apiClient.get<unknown>(`/work-sessions?workOrderId=${encodeURIComponent(workOrderId)}`);
      return sortWorkSessions(normalizeWorkSessions(res));
    },
    enabled: !!workOrderId,
    refetchInterval: 10000,
  });
}
