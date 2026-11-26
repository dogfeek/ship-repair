import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X, Copy, Smartphone, Check, Code, ShieldCheck, Database } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/language.tsx";

export function TechnicianApiModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { lang } = useLanguage();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(lang === "th" ? "คัดลอกตัวอย่างข้อมูลแล้ว" : "Copied JSON payload");
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const getJobSpec = `{
  "jobCode": "JC-261126-00015-PT01",
  "technicianId": "tech-04",
  "technicianName": "ประเสริฐ ช่างกล (Prasert Mechanical)",
  "vesselName": "MV Ocean Star",
  "workOrderNumber": "000015",
  "workOrderTitle": "Overhaul Water Maker & High Pressure Pump",
  "assignedDate": "2026-11-26",
  "shift": {
    "startTime": "08:00",
    "endTime": "17:00",
    "hours": 8
  },
  "workLocation": "ห้องเครื่องยนต์ใหญ่ (Main Engine Room)",
  "instructions": "ถอดประกอบ ตรวจวัดระยะเคลียแรนซ์ และเปลี่ยนชุดซีลตามมาตรฐานความปลอดภัยทางเรือ"
}`;

  const checkInSpec = `{
  "jobCode": "JC-261126-00015-PT01",
  "checkInTime": "2026-11-26T08:02:15.000Z",
  "status": "in_progress",
  "gpsLocation": {
    "lat": 13.12345,
    "lng": 100.92345,
    "yardDock": "Drydock Berth 2"
  }
}`;

  const reportSpec = `{
  "jobCode": "JC-261126-00015-PT01",
  "completedAt": "2026-11-26T16:45:00.000Z",
  "findings": "ถอดเปลี่ยนชุดซีลเพลาเรียบร้อย ทดสอบแรงดัน 25 Bar ไม่พบรอยรั่วซึม อุปกรณ์พร้อมใช้งาน",
  "photoUrls": [
    "https://storage.marineyard.com/qc/seals-before.jpg",
    "https://storage.marineyard.com/qc/seals-after.jpg"
  ],
  "qcStatus": "passed",
  "actualHoursWorked": 8.0
}`;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-1.5rem)] sm:w-full sm:max-w-2xl -translate-x-1/2 -translate-y-1/2 max-h-[90vh] overflow-y-auto rounded-(--radius-lg) border border-line bg-surface p-4 sm:p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200 outline-none">
          <div className="flex items-center justify-between border-b border-line pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-accent-tint text-accent">
                <Smartphone className="h-4 w-4" />
              </div>
              <div>
                <DialogPrimitive.Title className="text-base font-bold text-ink">
                  {lang === "th" ? "ข้อกำหนดการเชื่อมต่อระบบ Technician App (API Contract)" : "Technician Mobile App API Contract"}
                </DialogPrimitive.Title>
                <p className="text-[11px] text-ink-muted">
                  {lang === "th" ? "สเปกสำหรับให้ช่างเลือก Job Code เช็คอินเวลาเข้างาน และส่งรีพอร์ตกลับมายังระบบนี้" : "API endpoints for mobile technician check-in and field inspection report submission"}
                </p>
              </div>
            </div>
            <DialogPrimitive.Close className="rounded-md p-1.5 text-ink-muted hover:bg-chrome hover:text-ink cursor-pointer">
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>

          <div className="mt-5 space-y-6">
            {/* Overview Banner */}
            <div className="rounded-md border border-accent/40 bg-accent-tint/30 p-3.5 text-[12px] leading-relaxed text-ink space-y-1.5">
              <span className="font-semibold text-accent flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5" />
                {lang === "th" ? "ลำดับการทำงาน (Workflow) ระหว่าง 2 ระบบ:" : "Workflow Between Systems:"}
              </span>
              <ul className="text-[11px] text-ink-muted list-disc list-inside space-y-1 leading-relaxed">
                <li>
                  <strong>{lang === "th" ? "1) ฝั่งระบบอู่เรือนี้:" : "1) Ship Repair System:"}</strong>{" "}
                  {lang === "th"
                    ? "เมื่อจ่ายงาน ระบบจะสร้าง Job Code และส่ง (Push) ข้อมูลงานนี้ไปยังระบบช่างทันที"
                    : "When dispatching, this system generates the Job Code and pushes the dispatch payload to the technician system."}
                </li>
                <li>
                  <strong>{lang === "th" ? "2) ฝั่งระบบของช่าง (ระบบนู้น):" : "2) Technician System:"}</strong>{" "}
                  {lang === "th"
                    ? "ช่างเปิดระบบขึ้นมา จะเห็นรายการงาน และ 'กดเลือก Job Code ของตัวเอง' เพื่อ Login เข้าทำงานโดยอัตโนมัติ"
                    : "Technician opens their app, sees their assigned jobs, and selects their Job Code to automatically log in."}
                </li>
                <li>
                  <strong>{lang === "th" ? "3) เช็คเวลา & ส่งรีพอร์ตกลับ:" : "3) Check-in & Report Return:"}</strong>{" "}
                  {lang === "th"
                    ? "ช่างเช็คอินเวลาเริ่มงาน (08:00 น.) และเมื่อทำงานเสร็จก็ส่งรีพอร์ตผลการตรวจสอบกลับมายังระบบนี้ทันที"
                    : "Technician checks in attendance and submits completion reports & photos back to this portal."}
                </li>
              </ul>
            </div>

            {/* Endpoint 1 */}
            <div className="space-y-2 rounded-md border border-line bg-chrome/40 p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    GET
                  </span>
                  <span className="font-mono text-[12px] font-semibold text-ink">
                    /api/technician-jobs/{`{jobCode}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard(getJobSpec, "get")}
                  className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-1 text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                >
                  {copiedKey === "get" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedKey === "get" ? "Copied" : "Copy JSON"}</span>
                </button>
              </div>
              <p className="text-[11px] text-ink-muted">
                {lang === "th" ? "ดึงข้อมูลเรือ ใบสั่งงาน กะเวลา และคำสั่งงานเมื่อช่างเลือก Job Code" : "Returns work order, vessel, scheduled shift, and task instructions for technician"}
              </p>
              <pre className="overflow-x-auto rounded bg-slate-950 p-3 font-mono text-[11px] text-emerald-400">
                {getJobSpec}
              </pre>
            </div>

            {/* Endpoint 2 */}
            <div className="space-y-2 rounded-md border border-line bg-chrome/40 p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-blue-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-700 dark:text-blue-300">
                    POST
                  </span>
                  <span className="font-mono text-[12px] font-semibold text-ink">
                    /api/technician-jobs/{`{jobCode}`}/check-in
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard(checkInSpec, "checkin")}
                  className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-1 text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                >
                  {copiedKey === "checkin" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedKey === "checkin" ? "Copied" : "Copy JSON"}</span>
                </button>
              </div>
              <p className="text-[11px] text-ink-muted">
                {lang === "th" ? "ช่างกดเช็คอินเวลาเข้างานจริง (เปลี่ยนสถานะงานเป็น In Progress อัตโนมัติ)" : "Records technician check-in time and advances status to in_progress"}
              </p>
              <pre className="overflow-x-auto rounded bg-slate-950 p-3 font-mono text-[11px] text-sky-400">
                {checkInSpec}
              </pre>
            </div>

            {/* Endpoint 3 */}
            <div className="space-y-2 rounded-md border border-line bg-chrome/40 p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-blue-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-700 dark:text-blue-300">
                    POST
                  </span>
                  <span className="font-mono text-[12px] font-semibold text-ink">
                    /api/technician-jobs/{`{jobCode}`}/report
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard(reportSpec, "report")}
                  className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-1 text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                >
                  {copiedKey === "report" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedKey === "report" ? "Copied" : "Copy JSON"}</span>
                </button>
              </div>
              <p className="text-[11px] text-ink-muted">
                {lang === "th" ? "ช่างส่งผลการซ่อม รูปภาพก่อน-หลัง และผลการตรวจสอบ QC กลับเข้ามาในระบบ" : "Receives field report findings, photos, and QC results from technician"}
              </p>
              <pre className="overflow-x-auto rounded bg-slate-950 p-3 font-mono text-[11px] text-amber-300">
                {reportSpec}
              </pre>
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded-(--radius-md) border border-line bg-chrome px-4 py-1.5 text-sm font-semibold text-ink hover:bg-chrome/80 cursor-pointer"
            >
              {lang === "th" ? "ปิดหน้าต่าง" : "Close"}
            </button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
