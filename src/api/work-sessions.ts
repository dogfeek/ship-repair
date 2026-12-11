// Maps to GET /work-sessions in ems-backend (hr.work_sessions)
import { useQuery } from "@tanstack/react-query";
import { apiClient, BASE_URL } from "./client.ts";
import { toLocalDateKey } from "@/lib/date-utils.ts";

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
  checkInSelfieStorageKey?: string | null;
  checkOutSelfieStorageKey?: string | null;
  checkInLatitude?: number | null;
  checkInLongitude?: number | null;
  checkOutLatitude?: number | null;
  checkOutLongitude?: number | null;
  jobStatusAtCheckout?: string | null;
  notes?: string | null;
  createdAt: string;
};

export function toStorageFileUrl(storageKey?: string | null): string | null {
  if (!storageKey) return null;
  const trimmed = storageKey.trim();
  if (!trimmed) return null;
  const storageMatch = trimmed.match(/\/storage\/(?:files|download)\/(.+)$/i);
  if (storageMatch?.[1]) {
    const cleanKey = storageMatch[1].replace(/^\/+/, "");
    return `${BASE_URL}/storage/files/${cleanKey}`;
  }
  if (
    trimmed.startsWith("http") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }
  const cleanKey = trimmed.replace(/^\/+/, "");
  return `${BASE_URL}/storage/files/${cleanKey}`;
}

export function mergeReportAndSessionPhotos(
  reportPhotoUrls: readonly string[] | undefined,
  session?: WorkSession | null,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (url: string | null | undefined) => {
    if (!url) return;
    const trimmed = url.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    out.push(trimmed);
  };

  for (const url of reportPhotoUrls ?? []) {
    push(url);
  }
  push(toStorageFileUrl(session?.checkInSelfieStorageKey));
  push(toStorageFileUrl(session?.checkOutSelfieStorageKey));
  return out;
}

export function getSessionPhotoKind(
  url: string,
  session?: WorkSession | null,
): "checkin" | "checkout" | null {
  if (!session) return null;
  const checkInUrl = toStorageFileUrl(session.checkInSelfieStorageKey);
  if (checkInUrl && url === checkInUrl) return "checkin";
  const checkOutUrl = toStorageFileUrl(session.checkOutSelfieStorageKey);
  if (checkOutUrl && url === checkOutUrl) return "checkout";
  return null;
}

export function findSessionForReport(
  report: {
    workSessionId?: string | null;
    scheduledJobId?: string | null;
    workOrderId?: string | null;
    technicianId?: string | null;
    date?: string | null;
    createdAt?: string | null;
  },
  sessions: readonly WorkSession[],
): WorkSession | undefined {
  if (report.workSessionId) {
    const targetId = report.workSessionId.toLowerCase();
    const exact = sessions.find((s) => s.id.toLowerCase() === targetId);
    if (exact) return exact;
  }

  const techId = report.technicianId ? report.technicianId.toLowerCase() : null;

  if (report.scheduledJobId) {
    const sjId = report.scheduledJobId.toLowerCase();
    const bySj = sessions.filter(
      (s) =>
        s.scheduledJobId?.toLowerCase() === sjId &&
        (!techId || s.teamMemberId.toLowerCase() === techId),
    );
    if (bySj.length === 1) return bySj[0];
  }

  const reportDay = toLocalDateKey(report.date || report.createdAt);
  if (techId && report.workOrderId && /^\d{4}-\d{2}-\d{2}$/.test(reportDay)) {
    const woId = report.workOrderId.toLowerCase();
    const byDay = sessions.filter((s) => {
      if (s.teamMemberId.toLowerCase() !== techId) return false;
      if (s.workOrderId?.toLowerCase() !== woId) return false;
      const sessionDay = toLocalDateKey(s.checkInAt || s.createdAt);
      return sessionDay === reportDay;
    });
    if (byDay.length === 1) return byDay[0];
  }

  return undefined;
}

function toNullableCoord(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function isValidCoordPair(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (lat === 0 && lng === 0) return false;
  return true;
}

export function getSessionGpsLink(
  lat?: number | null,
  lng?: number | null,
  fallbackNotes?: string | null,
): string | null {
  if (typeof lat === "number" && typeof lng === "number" && isValidCoordPair(lat, lng)) {
    return `https://www.google.com/maps?q=${lat},${lng}`;
  }
  if (fallbackNotes) {
    const match = /GPS:\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/i.exec(fallbackNotes);
    if (match) {
      const parsedLat = Number(match[1]);
      const parsedLng = Number(match[2]);
      if (isValidCoordPair(parsedLat, parsedLng)) {
        return `https://www.google.com/maps?q=${parsedLat},${parsedLng}`;
      }
    }
  }
  return null;
}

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
        checkInSelfieStorageKey:
          String(raw.checkInSelfieStorageKey ?? raw.check_in_selfie_storage_key ?? "") || null,
        checkOutSelfieStorageKey:
          String(raw.checkOutSelfieStorageKey ?? raw.check_out_selfie_storage_key ?? "") || null,
        checkInLatitude: toNullableCoord(raw.checkInLatitude ?? raw.check_in_latitude),
        checkInLongitude: toNullableCoord(raw.checkInLongitude ?? raw.check_in_longitude),
        checkOutLatitude: toNullableCoord(raw.checkOutLatitude ?? raw.check_out_latitude),
        checkOutLongitude: toNullableCoord(raw.checkOutLongitude ?? raw.check_out_longitude),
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
