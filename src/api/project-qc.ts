// Maps to operations.qc_inspections and operations.technician_reports in database schema
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, ApiError, BASE_URL } from "./client.ts";
import { toLocalDateKey } from "@/lib/date-utils.ts";

function isEndpointNotMounted(err: unknown): boolean {
  return err instanceof ApiError && (err.statusCode === 404 || err.statusCode === 405);
}

export const QC_STATUSES = ["scheduled", "in_progress", "passed", "failed", "conditional", "cancelled"] as const;
export type QcStatus = (typeof QC_STATUSES)[number];

export const QC_STATUS_LABELS: Record<QcStatus, { th: string; en: string; color: string }> = {
  scheduled: { th: "นัดหมายตรวจ", en: "Scheduled", color: "bg-slate-500/10 text-slate-700 border-slate-300" },
  in_progress: { th: "กำลังตรวจสอบ", en: "In Progress", color: "bg-blue-500/10 text-blue-700 border-blue-300" },
  passed: { th: "ผ่านการทดสอบ", en: "Passed", color: "bg-emerald-500/10 text-emerald-700 border-emerald-300" },
  failed: { th: "ไม่ผ่านการทดสอบ", en: "Failed", color: "bg-rose-500/10 text-rose-700 border-rose-300" },
  conditional: { th: "ผ่านมีเงื่อนไข", en: "Conditional Pass", color: "bg-amber-500/10 text-amber-800 border-amber-300" },
  cancelled: { th: "ยกเลิก", en: "Cancelled", color: "bg-slate-500/10 text-slate-700 border-slate-300" },
};

export const QC_TYPES = ["incoming", "process", "final", "safety", "audit", "product"] as const;
export type QcType = (typeof QC_TYPES)[number];

export const QC_TYPE_LABELS: Record<QcType, { th: string; en: string }> = {
  incoming: { th: "ตรวจรับชิ้นส่วน", en: "Incoming Inspection" },
  process: { th: "ตรวจระหว่างขั้นตอน", en: "In-Process Check" },
  final: { th: "ตรวจรับรองส่งมอบ", en: "Final Inspection" },
  safety: { th: "ตรวจมาตรฐานความปลอดภัย", en: "Safety Audit" },
  audit: { th: "การตรวจสอบระบบ", en: "System Audit" },
  product: { th: "ตรวจสมรรถนะเครื่อง", en: "Performance Trial" },
};

export type QcInspection = {
  id: string;
  projectId: string;
  workOrderId?: string | null;
  inspectionNumber: string;
  title: string;
  type: QcType;
  status: QcStatus;
  scheduledDate: string;
  completedDate: string | null;
  inspectorName: string;
  overallScore: number | null; // 0-100%
  findings: string | null;
  correctiveActions: string | null;
  notes?: string | null;
};

export type TechnicianReport = {
  id: string;
  projectId: string;
  workOrderId?: string | null;
  scheduledJobId?: string | null;
  workSessionId?: string | null;
  jobStatusAtCheckout?: string | null;
  workType?: string | null;
  rawWorkType?: string | null;
  location?: string | null;
  reportNumber: string;
  technicianId?: string | null;
  technicianName: string;
  jobCode?: string | null;
  date: string;
  hoursWorked?: number;
  overtimeHours: number;
  workDescription: string;
  findings: string | null;
  recommendations: string | null;
  lateMinutes?: number | null;
  status: "draft" | "submitted" | "approved" | "invoiced";
  customerSignature?: string | null;
  customerName?: string | null;
  pdfUrl?: string | null;
  pdfFileName?: string | null;
  pdfFileSize?: string | null;
  photoUrls?: string[];
  reportKind?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export interface ParsedTechnicianReport {
  summary: string;
  issues: string | null;
  recommendations: string | null;
  lateMinutes: number | null;
}

export function stripRevisionNotes(raw?: string | null): string {
  const str = typeof raw === "string" ? raw : raw == null ? "" : String(raw);
  return str
    .replace(/\n*\[ขอแก้ไข\s*\/\s*Revision Required\][^\n]*/gi, "")
    .trim();
}

export function parseTechnicianReportDescription(raw?: string | null): ParsedTechnicianReport {
  const text = (typeof raw === "string" ? raw : raw == null ? "" : String(raw)).trim();
  if (!text) {
    return { summary: "", issues: null, recommendations: null, lateMinutes: null };
  }

  let working = stripRevisionNotes(text);

  // 1. ดึงข้อมูลส่งรายงานช้า (ถ้ามี)
  let lateMinutes: number | null = null;
  const lateMatch = working.match(
    /\[ส่งรายงานช้า\s*\/\s*Late Report:\s*\+(\d+)\s*min[^\]]*\]/i,
  );
  if (lateMatch) {
    lateMinutes = Number.parseInt(lateMatch[1], 10);
    working = working.replace(lateMatch[0], "").trim();
  }

  // 2. แยกหัวข้อ [ปัญหาที่พบ / Issues] และ [งานค้างต่อ / Recommendations]
  const issuesMarker = "[ปัญหาที่พบ / Issues]";
  const recMarker = "[งานค้างต่อ / Recommendations]";

  const idxIssues = working.indexOf(issuesMarker);
  const idxRec = working.indexOf(recMarker);

  const firstMarkerIdx = [idxIssues, idxRec]
    .filter((i) => i >= 0)
    .sort((a, b) => a - b)[0];

  const summary =
    firstMarkerIdx !== undefined
      ? working.slice(0, firstMarkerIdx).trim()
      : working;

  let issues: string | null = null;
  if (idxIssues >= 0) {
    const start = idxIssues + issuesMarker.length;
    const end = idxRec > idxIssues ? idxRec : working.length;
    const val = working.slice(start, end).trim();
    if (val) issues = val;
  }

  let recommendations: string | null = null;
  if (idxRec >= 0) {
    const start = idxRec + recMarker.length;
    const end = idxIssues > idxRec ? idxIssues : working.length;
    const val = working.slice(start, end).trim();
    if (val) recommendations = val;
  }

  return { summary, issues, recommendations, lateMinutes };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeTechnicianReport(raw: Record<string, any>): TechnicianReport {
  if (!raw || typeof raw !== "object") throw new Error("Technician reports API returned an invalid record.");
  const id = String(raw.id ?? "");
  if (!id) throw new Error("Technician reports API returned a record without an ID.");
  const workOrderId = raw.workOrderId || raw.work_order_id || raw.workorder_id || raw.woId || raw.wo_id || null;
  const scheduledJobId = raw.scheduledJobId || raw.scheduled_job_id || null;
  const workSessionId = raw.workSessionId || raw.work_session_id || null;
  const jobStatusAtCheckout =
    String(raw.jobStatusAtCheckout ?? raw.job_status_at_checkout ?? "").trim() || null;
  const rawWorkType = raw.workType || raw.work_type ? String(raw.workType || raw.work_type) : null;
  const workType = rawWorkType || "service";
  const location = raw.location ? String(raw.location) : null;
  const reportNumber = raw.reportNumber || raw.report_number || "";
  const technicianId = raw.technicianId || raw.technician_id || raw.userId || raw.user_id || raw.techId || raw.createdBy || raw.created_by || null;
  let technicianName =
    raw.technicianNickname ||
    raw.technician_nickname ||
    raw.technician?.nickname ||
    raw.technician?.nickName ||
    raw.technician?.nick_name ||
    raw.user?.nickname ||
    raw.user?.nickName ||
    raw.user?.nick_name ||
    raw.technicianName ||
    raw.technician_name ||
    raw.techName ||
    raw.userName ||
    raw.technician?.name ||
    raw.user?.name ||
    null;

  if (!technicianName) {
    technicianName = "ช่างเทคนิค";
  }

  const jobCode = raw.jobCode || raw.job_code || null;

  const fullDescription = raw.workDescription || raw.work_description || raw.description || "";
  const parsed = parseTechnicianReportDescription(fullDescription);
  const findings = raw.findings || raw.finding || raw.notes || raw.remarks || parsed.issues || null;
  const recommendations = raw.recommendations || raw.recommendation || parsed.recommendations || null;

  // Parse photos / storageKey
  // Note: `/storage/files/` matches backend `StorageController.getFile` (`@Get('files/{*path}')`).
  // Kept localized here so it is easy to adjust if the storage endpoint changes later.
  const toStorageUrl = (value: string): string => {
    const trimmed = value.trim();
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
  };

  let rawPhotos = raw.photos || raw.photoUrls || raw.photo_urls;
  if (typeof rawPhotos === "string" && rawPhotos.trim().startsWith("[")) {
    try {
      rawPhotos = JSON.parse(rawPhotos);
    } catch {
      rawPhotos = [];
    }
  } else if (rawPhotos && typeof rawPhotos === "object" && !Array.isArray(rawPhotos)) {
    const obj = rawPhotos as Record<string, unknown>;
    rawPhotos = obj.data ?? obj.items ?? [];
  }
  const photosList: string[] = [];
  const rawPdf =
    raw.pdfUrl ||
    raw.pdf_url ||
    raw.fileUrl ||
    raw.file_url ||
    raw.pdf ||
    raw.attachmentUrl ||
    null;
  let pdfUrl = rawPdf ? toStorageUrl(String(rawPdf)) : null;

  if (Array.isArray(rawPhotos)) {
    for (const p of rawPhotos) {
      const pStr =
        typeof p === "string"
          ? p
          : p && typeof p === "object"
            ? String(
                p.storageKey ||
                  p.storage_key ||
                  p.fileKey ||
                  p.file_key ||
                  p.key ||
                  p.url ||
                  p.path ||
                  p.filePath ||
                  p.file_path ||
                  "",
              )
            : "";
      if (pStr) {
        if (pStr.toLowerCase().endsWith(".pdf") || pStr.includes("application/pdf")) {
          pdfUrl = pdfUrl || toStorageUrl(pStr);
        } else {
          photosList.push(toStorageUrl(pStr));
        }
      }
    }
  }

  const pdfFileName = raw.pdfFileName || raw.pdf_file_name || (pdfUrl ? `technician_report_${String(jobCode || id.slice(0, 8))}.pdf` : null);
  const pdfFileSize = raw.pdfFileSize || raw.pdf_file_size || null;

  const hoursRaw = raw.hoursWorked ?? raw.hours_worked ?? raw.actualHours ?? raw.actual_hours;
  const hoursWorked = hoursRaw === null || hoursRaw === undefined || hoursRaw === "" ? undefined : Number(hoursRaw);

  return {
    id,
    projectId: raw.projectId || raw.project_id || "",
    workOrderId,
    scheduledJobId,
    workSessionId,
    jobStatusAtCheckout,
    workType,
    rawWorkType,
    location,
    reportNumber,
    technicianId,
    technicianName,
    jobCode,
    date: raw.date || raw.shift_date || toLocalDateKey(String(raw.createdAt || raw.created_at || "")),
    hoursWorked: hoursWorked !== undefined && Number.isFinite(hoursWorked) ? hoursWorked : undefined,
    overtimeHours: Number.isFinite(Number(raw.overtimeHours ?? raw.overtime_hours ?? 0))
      ? Number(raw.overtimeHours ?? raw.overtime_hours ?? 0)
      : 0,
    workDescription: fullDescription,
    findings,
    recommendations,
    lateMinutes: parsed.lateMinutes,
    status:
      raw.status === "approved" || raw.status === "passed"
        ? "approved"
        : raw.status === "draft" || raw.status === "rejected"
          ? "draft"
          : raw.status === "invoiced"
            ? "invoiced"
            : "submitted",
    customerSignature: raw.customerSignature || raw.customer_signature || null,
    customerName: raw.customerName || raw.customer_name || null,
    pdfUrl,
    pdfFileName,
    pdfFileSize,
    photoUrls: photosList,
    reportKind: raw.reportKind ?? raw.report_kind ? String(raw.reportKind ?? raw.report_kind) : null,
    createdAt: raw.createdAt || raw.created_at || "",
    updatedAt: raw.updatedAt || raw.updated_at || "",
  };
}

export function useProjectQcInspections(projectId: string | undefined) {
  return useQuery({
    queryKey: ["projects", projectId, "qc-inspections"],
    queryFn: async () => {
      if (!projectId) return [];
      try {
        const res = await apiClient.get<QcInspection[]>(`/projects/${projectId}/qc-inspections`);
        return Array.isArray(res) ? res : [];
      } catch (err) {
        if (!isEndpointNotMounted(err)) throw err;
        return [];
      }
    },
    enabled: !!projectId,
    refetchInterval: 60_000,
  });
}

export function useProjectTechnicianReports(
  projectId: string | undefined,
  workOrderId?: string,
  workOrderNumber?: string,
  options?: { enabled?: boolean; scheduledJobIds?: string[] },
) {
  const scheduledJobKey = options?.scheduledJobIds?.join(",") ?? "";
  return useQuery({
    queryKey: ["technician-reports", projectId, workOrderId, workOrderNumber, scheduledJobKey],
    queryFn: async () => {
      const reportsMap = new Map<string, TechnicianReport>();

      const extractArray = (res: unknown): Record<string, unknown>[] => {
        if (!res) return [];
        if (Array.isArray(res)) return res as Record<string, unknown>[];
        if (typeof res === "object" && res !== null) {
          const obj = res as Record<string, unknown>;
          if (Array.isArray(obj.data)) return obj.data as Record<string, unknown>[];
          if (Array.isArray(obj.items)) return obj.items as Record<string, unknown>[];
          if (Array.isArray(obj.reports)) return obj.reports as Record<string, unknown>[];
        }
        return [];
      };

      const paths = ["/technician-reports"];
      if (projectId) {
        paths.push(`/projects/${projectId}/technician-reports`);
      }

      const settled = await Promise.allSettled(paths.map((p) => apiClient.get<unknown>(p)));
      let anySuccess = false;
      let lastNon404Error: unknown = null;

      for (const result of settled) {
        if (result.status === "fulfilled") {
          anySuccess = true;
          for (const item of extractArray(result.value)) {
            if (!item || typeof item !== "object") continue;
            try {
              const norm = normalizeTechnicianReport(item);
              if (norm?.id) reportsMap.set(norm.id, norm);
            } catch {
              // Skip malformed report record instead of breaking the whole list
            }
          }
        } else if (!(result.reason instanceof ApiError && result.reason.statusCode === 404)) {
          lastNon404Error = result.reason;
        }
      }

      if (!anySuccess && lastNon404Error) {
        throw lastNon404Error;
      }

      const allReports = Array.from(reportsMap.values());
      if (workOrderId || workOrderNumber || (options?.scheduledJobIds && options.scheduledJobIds.length > 0)) {
        const cleanWoId = workOrderId ? String(workOrderId).toLowerCase().trim() : "";
        const cleanWoNum = workOrderNumber ? String(workOrderNumber).toLowerCase().trim() : "";
        const sjIdSet = new Set(
          (options?.scheduledJobIds ?? []).map((id) => String(id).toLowerCase().trim()).filter(Boolean),
        );

        return allReports.filter((r) => {
          if (!r) return false;
          const repWoId = r.workOrderId ? String(r.workOrderId).toLowerCase().trim() : "";
          const repSjId = r.scheduledJobId ? String(r.scheduledJobId).toLowerCase().trim() : "";
          const repNum = r.reportNumber ? String(r.reportNumber).toLowerCase().trim() : "";
          const jCode = r.jobCode ? String(r.jobCode).toLowerCase().trim() : "";

          if (cleanWoId && repWoId === cleanWoId) return true;
          if (sjIdSet.size > 0 && ((repSjId && sjIdSet.has(repSjId)) || (repWoId && sjIdSet.has(repWoId)))) {
            return true;
          }
          if (
            cleanWoNum &&
            (repWoId === cleanWoNum ||
              repNum === cleanWoNum ||
              jCode === cleanWoNum ||
              jCode.startsWith(`${cleanWoNum}-`))
          ) {
            return true;
          }
          return false;
        });
      }
      if (projectId) {
        return allReports.filter((r) => !r.projectId || r.projectId === projectId);
      }
      return allReports;
    },
    enabled: options?.enabled ?? true,
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
  });
}

export function useTechnicianReport(reportId: string | undefined) {
  return useQuery({
    queryKey: ["technician-reports", "detail", reportId],
    queryFn: async () => {
      if (!reportId) return null;
      const res = await apiClient.get<Record<string, unknown>>(`/technician-reports/${reportId}`);
      const record =
        res && typeof res === "object" && "data" in res && res.data && typeof res.data === "object"
          ? (res.data as Record<string, unknown>)
          : res;
      return normalizeTechnicianReport(record);
    },
    enabled: Boolean(reportId),
  });
}

export function useCreateQcInspection(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Partial<QcInspection>) => {
      const newRecord: QcInspection = {
        id: crypto.randomUUID(),
        projectId,
        inspectionNumber: payload.inspectionNumber || `QC-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 900) + 100)}`,
        title: payload.title || "ตรวจสอบคุณภาพงานซ่อม",
        type: payload.type || "final",
        status: payload.status || "passed",
        scheduledDate: payload.scheduledDate || toLocalDateKey(new Date().toISOString()),
        completedDate: payload.completedDate || toLocalDateKey(new Date().toISOString()),
        inspectorName: payload.inspectorName || "วิศวกร QC ประจำอู่",
        overallScore: payload.overallScore ?? 100,
        findings: payload.findings ?? null,
        correctiveActions: payload.correctiveActions ?? null,
        notes: payload.notes ?? null,
      };

      try {
        await apiClient.post(`/projects/${projectId}/qc-inspections`, newRecord);
      } catch (err) {
        if (isEndpointNotMounted(err)) {
          throw new Error("ระบบ Backend ยังไม่รองรับการบันทึก QC Inspection บนเซิร์ฟเวอร์");
        }
        throw err;
      }
      return newRecord;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects", projectId, "qc-inspections"] });
    },
  });
}

export function useCreateTechnicianReport(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Partial<TechnicianReport>) => {
      const created = await apiClient.post<Record<string, unknown>>("/technician-reports", {
        ...(payload.workOrderId ? { workOrderId: payload.workOrderId } : {}),
        ...(payload.workOrderId ? { workType: payload.workType || "service" } : payload.workType ? { workType: payload.workType } : {}),
        workDescription: payload.workDescription || "ปฏิบัติงานตามใบสั่งงาน",
        ...(payload.customerName ? { customerName: payload.customerName } : {}),
        status: "submitted",
      });
      return normalizeTechnicianReport(created);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["technician-reports"] });
      qc.invalidateQueries({ queryKey: ["projects", projectId, "technician-reports"] });
    },
  });
}

export type ReportWorkType = "repair" | "maintenance" | "installation" | "inspection" | "service" | "other";

export function deriveReportWorkType(workNature?: string | null, woType?: string | null): ReportWorkType {
  const candidates = [workNature, woType];
  for (const val of candidates) {
    const v = String(val ?? "").trim().toLowerCase();
    if (v === "repair" || v === "rebuild") return "repair";
    if (v === "maintenance" || v === "preventive") return "maintenance";
    if (v === "installation" || v === "new_installation") return "installation";
    if (v === "inspection") return "inspection";
    if (v === "service" || v === "corrective" || v === "additional_work") return "service";
  }
  return "service";
}

export function useReviewTechnicianReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      status,
      revisionNote,
      currentDescription,
      workType,
      projectId,
      workOrderId,
      location,
    }: {
      id: string;
      status: "approved" | "draft";
      revisionNote?: string;
      currentDescription?: string;
      workType?: ReportWorkType;
      projectId?: string;
      workOrderId?: string;
      location?: string;
    }) => {
      const trimmedNote = revisionNote?.trim();
      const payload: Record<string, unknown> = { status };
      if (workType) payload.workType = workType;
      if (projectId) payload.projectId = projectId;
      if (workOrderId) payload.workOrderId = workOrderId;
      if (location) payload.location = location;
      if (status === "draft" && trimmedNote) {
        const base = stripRevisionNotes(currentDescription);
        payload.workDescription = base
          ? `${base}\n\n[ขอแก้ไข / Revision Required] ${trimmedNote}`
          : `[ขอแก้ไข / Revision Required] ${trimmedNote}`;
      } else if (status === "approved" && currentDescription && /\[ขอแก้ไข\s*\/\s*Revision Required\]/i.test(currentDescription)) {
        const cleaned = stripRevisionNotes(currentDescription);
        if (cleaned) {
          payload.workDescription = cleaned;
        }
      }
      const updated = await apiClient.patch<Record<string, unknown>>(`/technician-reports/${id}`, payload);
      return normalizeTechnicianReport(updated);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["technician-reports"] });
    },
  });
}

export function useDeleteTechnicianReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete<void>(`/technician-reports/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["technician-reports"] });
    },
  });
}
