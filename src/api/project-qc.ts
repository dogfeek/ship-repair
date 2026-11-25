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
};

const QC_STORAGE_KEY = "ems_project_qc_store";
const TECH_REPORTS_KEY = "ems_project_tech_reports_store";

function getLocalQc(projectId: string): QcInspection[] {
  try {
    const raw = localStorage.getItem(QC_STORAGE_KEY);
    const store = raw ? JSON.parse(raw) : {};
    if (store[projectId]) return store[projectId];
  } catch {
    // ignore
  }
  return [
    {
      id: "qc-001",
      projectId,
      inspectionNumber: "QC-2026-081",
      title: "การทดสอบแรงดันระบบน้ำหล่อเย็นและท่อทางเดินน้ำมัน (Hydrostatic & Pressure Test)",
      type: "process",
      status: "passed",
      scheduledDate: "2026-10-15",
      completedDate: "2026-10-15",
      inspectorName: "วิศวกร QC เกียรติศักดิ์",
      overallScore: 98,
      findings: "ทนแรงดัน 6.5 บาร์ได้ต่อเนื่อง 30 นาที ไม่พบการรั่วซึมที่หน้าแปลนและข้อต่อ",
      correctiveActions: "ไม่มี (ผ่านเกณฑ์มาตรฐาน)",
    },
    {
      id: "qc-002",
      projectId,
      inspectionNumber: "QC-2026-082",
      title: "การตรวจสอบแนวศูนย์เพลาและการสั่นสะเทือนของใบจักร (Shaft Alignment & Vibration)",
      type: "final",
      status: "passed",
      scheduledDate: "2026-10-22",
      completedDate: "2026-10-22",
      inspectorName: "ชำนาญการเรือ สุชาติ",
      overallScore: 95,
      findings: "ค่าการเบี่ยงเบนแนวแกน (Runout) อยู่ที่ 0.03 มม. ต่ำกว่าพิกัดยอมรับ 0.05 มม.",
      correctiveActions: "ขันกวดน็อตฐานแท่นเครื่องด้วยประแจปอนด์ตามสเปกโรงงาน",
    },
    {
      id: "qc-003",
      projectId,
      inspectionNumber: "QC-2026-083",
      title: "การตรวจสอบระบบดับเพลิงและสัญญาณเตือนฉุกเฉิน (Safety & Fire Suppression Check)",
      type: "safety",
      status: "in_progress",
      scheduledDate: "2026-11-01",
      completedDate: null,
      inspectorName: "เจ้าหน้าที่ความปลอดภัย ปรีชา",
      overallScore: 85,
      findings: "เซนเซอร์ตรวจจับควันในห้องเครื่องโซน 2 ตอบสนองช้ากว่ากำหนดเล็กน้อย",
      correctiveActions: "ทำความสะอาดหัวเซนเซอร์และทดสอบซ้ำก่อนส่งมอบเรือ",
    },
  ];
}

function getLocalTechReports(projectId: string): TechnicianReport[] {
  try {
    const raw = localStorage.getItem(TECH_REPORTS_KEY);
    const store = raw ? JSON.parse(raw) : {};
    if (store[projectId]) return store[projectId];
  } catch {
    // ignore
  }
  return [
    {
      id: "tr-001",
      projectId,
      reportNumber: "TR-2026-104",
      technicianName: "สมชาย วงศ์สวัสดิ์ (ช่างเครื่องยนต์)",
      date: "2026-10-14",
      hoursWorked: 8.5,
      overtimeHours: 2,
      workDescription: "ถอดประกอบฝาสูบเครื่องกำเนิดไฟฟ้าเพื่อเปลี่ยนปะเก็นและทำความสะอาดเขม่าห้องเผาไหม้",
      findings: "พบเขม่าสะสมที่วาล์วไอเสียมากกว่าปกติ แต่ผิวหน้าสัมผัสวาล์วยังอยู่ในสภาพสมบูรณ์",
      recommendations: "แนะนำให้เปลี่ยนถ่ายไส้กรองอากาศและตั้งระยะตั้งวาล์วใหม่ทุกๆ 500 ชม. การทำงาน",
      status: "approved",
    },
    {
      id: "tr-002",
      projectId,
      reportNumber: "TR-2026-105",
      technicianName: "กมล การุณย์ (ช่างไฟฟ้ากำลัง)",
      date: "2026-10-18",
      hoursWorked: 7.0,
      overtimeHours: 0,
      workDescription: "ตรวจวัดฉนวนมอเตอร์ปั๊มสูบน้ำท้องเรือ (Megger Test) และขันกวดขั้วต่อในตู้ MDB",
      findings: "ค่าความเป็นฉนวนมอเตอร์ได้ 150 Megaohms (เกณฑ์ปลอดภัยเกิน 100 Megaohms)",
      recommendations: "พ่นสารเคลือบกันความชื้นเพิ่มเติมที่ขั้วต่อสายไฟ",
      status: "approved",
    },
  ];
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
