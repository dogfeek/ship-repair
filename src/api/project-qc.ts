// Maps to operations.qc_inspections and operations.technician_reports in database schema
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "./client.ts";

export const QC_STATUSES = ["scheduled", "in_progress", "passed", "failed", "conditional", "cancelled"] as const;
export type QcStatus = (typeof QC_STATUSES)[number];

export const QC_STATUS_LABELS: Record<QcStatus, { th: string; en: string; color: string }> = {
  scheduled: { th: "นัดหมายตรวจ", en: "Scheduled", color: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-300" },
  in_progress: { th: "กำลังตรวจสอบ", en: "In Progress", color: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-300" },
  passed: { th: "ผ่านการทดสอบ", en: "Passed", color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-300" },
  failed: { th: "ไม่ผ่านการทดสอบ", en: "Failed", color: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-300" },
  conditional: { th: "ผ่านมีเงื่อนไข", en: "Conditional Pass", color: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-300" },
  cancelled: { th: "ยกเลิก", en: "Cancelled", color: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-300" },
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
  reportNumber: string;
  technicianName: string;
  date: string;
  hoursWorked: number;
  overtimeHours: number;
  workDescription: string;
  findings: string | null;
  recommendations: string | null;
  status: "draft" | "submitted" | "approved";
  workOrderId?: string | null;
  customerSignature?: string | null;
  customerName?: string | null;
};

const QC_STORAGE_KEY = "ems_project_qc_store";
const TECH_REPORTS_KEY = "ems_project_tech_reports_store";

function getLocalQc(projectId: string): QcInspection[] {
  try {
    const raw = localStorage.getItem(QC_STORAGE_KEY);
    const store = raw ? JSON.parse(raw) : {};
    if (store[projectId] && Array.isArray(store[projectId])) {
      // Filter out any legacy simulated mock items
      return store[projectId].filter((q: QcInspection) => !q.id.startsWith("qc-00"));
    }
  } catch {
    // ignore
  }
  return [];
}

function getLocalTechReports(projectId: string): TechnicianReport[] {
  try {
    const raw = localStorage.getItem(TECH_REPORTS_KEY);
    const store = raw ? JSON.parse(raw) : {};
    if (store[projectId] && Array.isArray(store[projectId])) {
      // Filter out any legacy simulated mock items
      return store[projectId].filter((r: TechnicianReport) => !r.id.startsWith("tr-00"));
    }
  } catch {
    // ignore
  }
  return [];
}

export function useProjectQcInspections(projectId: string | undefined) {
  return useQuery({
    queryKey: ["projects", projectId, "qc-inspections"],
    queryFn: async () => {
      if (!projectId) return [];
      try {
        const res = await apiClient.get<QcInspection[]>(`/projects/${projectId}/qc-inspections`);
        if (Array.isArray(res) && res.length > 0) return res;
      } catch {
        // Fallback
      }
      return getLocalQc(projectId);
    },
    enabled: !!projectId,
  });
}

export function useProjectTechnicianReports(projectId: string | undefined) {
  return useQuery({
    queryKey: ["projects", projectId, "technician-reports"],
    queryFn: async () => {
      if (!projectId) return [];
      try {
        const res = await apiClient.get<TechnicianReport[]>(`/projects/${projectId}/technician-reports`);
        if (Array.isArray(res) && res.length > 0) return res;
      } catch {
        // Fallback
      }
      return getLocalTechReports(projectId);
    },
    enabled: !!projectId,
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
        scheduledDate: payload.scheduledDate || new Date().toISOString().split("T")[0],
        completedDate: payload.completedDate || new Date().toISOString().split("T")[0],
        inspectorName: payload.inspectorName || "วิศวกร QC ประจำอู่",
        overallScore: payload.overallScore ?? 100,
        findings: payload.findings ?? null,
        correctiveActions: payload.correctiveActions ?? null,
        notes: payload.notes ?? null,
      };

      try {
        await apiClient.post(`/projects/${projectId}/qc-inspections`, newRecord);
      } catch {
        // save to local store
        const raw = localStorage.getItem(QC_STORAGE_KEY);
        const store = raw ? JSON.parse(raw) : {};
        if (!store[projectId]) store[projectId] = [];
        store[projectId].unshift(newRecord);
        localStorage.setItem(QC_STORAGE_KEY, JSON.stringify(store));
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
      const newRecord: TechnicianReport = {
        id: crypto.randomUUID(),
        projectId,
        reportNumber: payload.reportNumber || `TR-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 900) + 100)}`,
        technicianName: payload.technicianName || "ช่างเทคนิค",
        date: payload.date || new Date().toISOString().split("T")[0],
        hoursWorked: payload.hoursWorked || 8,
        overtimeHours: payload.overtimeHours || 0,
        workDescription: payload.workDescription || "ปฏิบัติงานตามใบสั่งงาน",
        findings: payload.findings || null,
        recommendations: payload.recommendations || null,
        status: payload.status || "submitted",
        workOrderId: payload.workOrderId || null,
        customerSignature: payload.customerSignature || null,
        customerName: payload.customerName || null,
      };

      try {
        await apiClient.post(`/projects/${projectId}/technician-reports`, newRecord);
      } catch {
        const raw = localStorage.getItem(TECH_REPORTS_KEY);
        const store = raw ? JSON.parse(raw) : {};
        if (!store[projectId]) store[projectId] = [];
        store[projectId].unshift(newRecord);
        localStorage.setItem(TECH_REPORTS_KEY, JSON.stringify(store));
      }
      return newRecord;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects", projectId, "technician-reports"] });
    },
  });
}
