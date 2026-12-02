import { useQuery } from "@tanstack/react-query";
import { ApiError, apiClient } from "./client.ts";

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string | null;
  type: string;
  startDate: string;
  endDate: string;
  days: number;
  reason: string | null;
  status: string;
}

function normalizeLeaveRequests(response: unknown): LeaveRequest[] {
  let rawList: unknown = response;
  if (response && typeof response === "object" && !Array.isArray(response)) {
    const body = response as Record<string, unknown>;
    rawList = body.data ?? body.items ?? body.leaveRequests ?? [];
  }
  if (!Array.isArray(rawList)) return [];

  const result: LeaveRequest[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const id = String(raw.id ?? "").trim();
    const employeeId = String(raw.employeeId ?? raw.employee_id ?? "").trim();
    const startDate = String(raw.startDate ?? raw.start_date ?? "").slice(0, 10);
    const endDate = String(raw.endDate ?? raw.end_date ?? "").slice(0, 10);
    if (!id || !employeeId || !startDate || !endDate) continue;

    result.push({
      id,
      employeeId,
      employeeName: raw.employeeName || raw.employee_name ? String(raw.employeeName ?? raw.employee_name) : null,
      type: String(raw.type ?? "other"),
      startDate,
      endDate,
      days: Number.isFinite(Number(raw.days)) ? Number(raw.days) : 1,
      reason: raw.reason ? String(raw.reason) : null,
      status: String(raw.status ?? "pending").toLowerCase(),
    });
  }
  return result;
}

export function useApprovedLeaveRequests(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ["leave", "approved"],
    queryFn: async () => {
      try {
        const res = await apiClient.get<unknown>("/leave?status=approved");
        return normalizeLeaveRequests(res).filter((r) => r.status === "approved");
      } catch (err) {
        if (err instanceof ApiError && (err.statusCode === 403 || err.statusCode === 404)) {
          return [];
        }
        throw err;
      }
    },
    enabled: options?.enabled ?? true,
  });
}

export function getLeaveOnDate(
  leaves: readonly LeaveRequest[],
  employeeId: string,
  ymd: string,
): LeaveRequest | undefined {
  if (!employeeId || !ymd) return undefined;
  const targetId = employeeId.toLowerCase();
  return leaves.find(
    (l) =>
      l.employeeId.toLowerCase() === targetId &&
      l.startDate <= ymd &&
      ymd <= l.endDate,
  );
}

export function formatLeaveTypeLabel(type: string, lang: "th" | "en"): string {
  switch (type.toLowerCase()) {
    case "annual":
      return lang === "th" ? "ลาพักร้อน" : "Annual";
    case "sick":
      return lang === "th" ? "ลาป่วย" : "Sick";
    case "personal":
      return lang === "th" ? "ลากิจ" : "Personal";
    default:
      return lang === "th" ? "ลางาน" : "Leave";
  }
}
