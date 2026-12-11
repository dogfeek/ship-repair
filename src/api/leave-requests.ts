import { useQuery } from "@tanstack/react-query";
import { ApiError, apiClient } from "./client.ts";
import { toLocalDateKey } from "@/lib/date-utils.ts";

export type LeaveDayOption = "full" | "half_morning" | "half_afternoon";

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string | null;
  type: string;
  startDate: string;
  endDate: string;
  days: number;
  dayOption: LeaveDayOption;
  reason: string | null;
  cleanReason: string | null;
  status: string;
}

function parseHalfDayOption(
  reason: string | null,
  days: number,
  startDate: string,
  endDate: string,
): { dayOption: LeaveDayOption; cleanReason: string | null } {
  const trimmed = reason?.trim() || "";
  if (/^\[Half-day Morning\]/i.test(trimmed)) {
    return {
      dayOption: "half_morning",
      cleanReason: trimmed.replace(/^\[Half-day Morning\]\s*/i, "").trim() || null,
    };
  }
  if (/^\[Half-day Afternoon\]/i.test(trimmed)) {
    return {
      dayOption: "half_afternoon",
      cleanReason: trimmed.replace(/^\[Half-day Afternoon\]\s*/i, "").trim() || null,
    };
  }
  if (days > 0 && days <= 0.5 && startDate === endDate) {
    if (/afternoon/i.test(trimmed) || trimmed.includes("บ่าย")) {
      return { dayOption: "half_afternoon", cleanReason: trimmed || null };
    }
    return { dayOption: "half_morning", cleanReason: trimmed || null };
  }
  return { dayOption: "full", cleanReason: trimmed || null };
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
    const startDate = toLocalDateKey(String(raw.startDate ?? raw.start_date ?? ""));
    const endDate = toLocalDateKey(String(raw.endDate ?? raw.end_date ?? ""));
    if (!id || !employeeId || !startDate || !endDate) continue;

    const rawDays = raw.days;
    const parsedDays = rawDays != null && rawDays !== "" ? Number(rawDays) : NaN;
    const days = Number.isFinite(parsedDays) && parsedDays > 0 ? parsedDays : 1;
    const rawReason = raw.reason ? String(raw.reason) : null;
    const { dayOption, cleanReason } = parseHalfDayOption(rawReason, days, startDate, endDate);

    result.push({
      id,
      employeeId,
      employeeName: raw.employeeName || raw.employee_name ? String(raw.employeeName ?? raw.employee_name) : null,
      type: String(raw.type ?? "other"),
      startDate,
      endDate,
      days,
      dayOption,
      reason: rawReason,
      cleanReason,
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

export function getLeavesOnDate(
  leaves: readonly LeaveRequest[],
  employeeId: string,
  ymd: string,
): LeaveRequest[] {
  if (!employeeId || !ymd) return [];
  const targetId = employeeId.toLowerCase();
  return leaves.filter(
    (l) =>
      l.employeeId.toLowerCase() === targetId &&
      l.startDate <= ymd &&
      ymd <= l.endDate,
  );
}

export function getLeaveOnDate(
  leaves: readonly LeaveRequest[],
  employeeId: string,
  ymd: string,
): LeaveRequest | undefined {
  return getLeavesOnDate(leaves, employeeId, ymd)[0];
}

export function getLeaveBlockedTimeRange(leave: LeaveRequest): {
  startTime: string;
  endTime: string;
} {
  if (leave.dayOption === "half_morning") {
    return { startTime: "08:00", endTime: "12:00" };
  }
  if (leave.dayOption === "half_afternoon") {
    return { startTime: "13:00", endTime: "17:00" };
  }
  return { startTime: "00:00", endTime: "23:59" };
}

export function isFullDayLeaveOnDate(
  leaves: readonly LeaveRequest[],
  employeeId: string,
  ymd: string,
): boolean {
  const list = getLeavesOnDate(leaves, employeeId, ymd);
  if (list.some((l) => l.dayOption === "full")) return true;
  const hasAm = list.some((l) => l.dayOption === "half_morning");
  const hasPm = list.some((l) => l.dayOption === "half_afternoon");
  return hasAm && hasPm;
}

export function getConflictingLeave(
  leaves: readonly LeaveRequest[],
  employeeId: string,
  ymd: string,
  startTime: string,
  endTime: string,
): LeaveRequest | undefined {
  const list = getLeavesOnDate(leaves, employeeId, ymd);
  return list.find((leave) => {
    if (leave.dayOption === "full") return true;
    const blocked = getLeaveBlockedTimeRange(leave);
    return startTime < blocked.endTime && endTime > blocked.startTime;
  });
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

export function formatLeaveDurationLabel(leave: LeaveRequest, lang: "th" | "en"): string {
  if (leave.dayOption === "half_morning") {
    return lang === "th" ? "ครึ่งวันเช้า" : "AM";
  }
  if (leave.dayOption === "half_afternoon") {
    return lang === "th" ? "ครึ่งวันบ่าย" : "PM";
  }
  return "";
}

export function formatLeaveSummary(leave: LeaveRequest, lang: "th" | "en"): string {
  const typeLabel = formatLeaveTypeLabel(leave.type, lang);
  const durLabel = formatLeaveDurationLabel(leave, lang);
  return durLabel ? `${typeLabel} (${durLabel})` : typeLabel;
}
