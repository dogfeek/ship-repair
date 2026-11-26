import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X, Copy, Smartphone, Check, Database, KeyRound, Wrench } from "lucide-react";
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

  const teamMembersSpec = `// GET https://api.cirrusmarine.site/api/v1/ems/team-members
// Header: Authorization: Bearer <accessToken>
[
  {
    "id": "80882333-58a6-492c-8b04-e26d4e8ad3be",
    "name": "M (ช่างเครื่องกล)",
    "isActive": true,
    "isTechnician": true,
    "profile": {
      "employeeCode": "2609261",
      "roleTitle": { "th": "หัวหน้าช่างเครื่องกลเรือ", "en": "Lead Marine Mechanical" },
      "specialization": { "th": "ระบบขับเคลื่อนและเครื่องยนต์เรือ", "en": "Propulsion & Marine Engines" },
      "skills": ["Shaft Alignment", "Engine Overhaul", "Propeller Seal"],
      "phone": "+66 81 445 2819",
      "workingHours": "08:00 - 17:00"
    }
  },
  {
    "id": "6b08aadd-86ab-42f4-84af-c8c76f382b0f",
    "name": "Yu (ช่างไฮดรอลิก)",
    "isActive": true,
    "isTechnician": true,
    "profile": {
      "employeeCode": "2610101",
      "roleTitle": { "th": "ช่างระบบไฮดรอลิก & หางเสือ", "en": "Hydraulics & Steering Specialist" },
      "phone": "+66 89 223 8810",
      "workingHours": "08:00 - 17:00"
    }
  },
  {
    "id": "1becbc4e-3577-4c25-994d-65be2f6ad328",
    "name": "Bom V.2 (ช่างไฟฟ้า)",
    "isActive": true,
    "isTechnician": true,
    "profile": {
      "employeeCode": "26061601",
      "roleTitle": { "th": "ช่างไฟฟ้า & อิเล็กทรอนิกส์เรือ", "en": "Marine Electrical & Automation" },
      "phone": "+66 86 554 9912",
      "workingHours": "08:00 - 17:00"
    }
  }
]`;

  const workOrderSpec = `// GET https://api.cirrusmarine.site/api/v1/ems/projects/:projectId/work-orders
// ตัวอย่าง JSON ของงาน WO-000014:
{
  "id": "f51275bf-6bb6-4dfc-a496-c1e138a0c201",
  "number": "WO-000014",
  "title": "Overhaul Water Maker & High Pressure Pump",
  "description": "ถอดล้างชุดเมมเบรน เปลี่ยนซีลปั๊มแรงดันสูง 25 Bar และทดสอบระบบท่อส่งน้ำจืด",
  "type": "other",
  "jobSystem": "water_maker",
  "workNature": "rebuild",
  "priority": "high",
  "status": "in_progress",
  "scheduleStart": "2026-11-26",
  "scheduleEnd": "2026-11-28",
  "assignedTo": "80882333-58a6-492c-8b04-e26d4e8ad3be",
  "technicians": [
    {
      "id": "80882333-58a6-492c-8b04-e26d4e8ad3be",
      "name": "M (ช่างเครื่องกล)"
    }
  ],
  "progress": 35,
  "estimatedHours": "16.00",
  "actualHours": "8.00",
  "billable": true,
  "notes": "ต้องการตรวจเช็คแนวเพลาควบคู่ไปด้วย"
}`;

  const workAssignmentSpec = `// GET https://api.cirrusmarine.site/api/v1/ems/work-assignments
// ตัวอย่างข้อมูลการจ่ายงาน Job Code ให้ช่าง:
{
  "id": "disp-1764132456000",
  "jobCode": "JC-261126-0014-M01",
  "workOrderId": "f51275bf-6bb6-4dfc-a496-c1e138a0c201",
  "projectId": "a1234567-bcde-4f01-9234-56789abcdef0",
  "vesselName": "MV Ocean Star",
  "workOrderNumber": "WO-000014",
  "workOrderTitle": "Overhaul Water Maker & High Pressure Pump",
  "technicianId": "80882333-58a6-492c-8b04-e26d4e8ad3be",
  "technicianName": "M (ช่างเครื่องกล)",
  "date": "2026-11-26",
  "startTime": "08:00",
  "endTime": "17:00",
  "hours": 8,
  "slotType": "full_day",
  "role": "mechanical",
  "location": "main_engine_room",
  "taskDescription": "ถอดประกอบ ตรวจวัดระยะเคลียแรนซ์ และเปลี่ยนชุดซีลตามมาตรฐานความปลอดภัยทางเรือ",
  "status": "scheduled",
  "createdAt": "2026-11-26T08:00:00.000Z"
}`;

  const mobileFixSnippet = `// 💡 แก้ปัญหาในแอปช่าง: แปลง Assigned Technician & ปลดล็อก YOUR JOB
// 1. ดึง ID ช่างที่ได้รับมอบหมาย (รองรับทั้ง assignedTo และ technicians array):
const assignedTechId = workOrder.assignedTo || workOrder.technicians?.[0]?.id;

// 2. ดึงชื่อช่างแสดงในช่อง Assigned Technician (ไม่ให้ขึ้น UNASSIGNED):
const assignedTechName = workOrder.technicians?.[0]?.name 
  || teamMembersMap[assignedTechId]?.name 
  || (assignedTechId ? "Assigned" : "UNASSIGNED");

// 3. ปักหมุดงานเป็น "YOUR JOB" และปลดล็อกปุ่ม Check In ให้ช่างที่ล็อกอิน:
const isMyJob = (assignedTechId === currentUserId) 
  || workOrder.technicians?.some((t) => t.id === currentUserId)
  || myDispatches?.some((d) => d.workOrderId === workOrder.id);`;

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
                  {lang === "th" ? "การเชื่อมต่อระบบแอปช่าง (Technician App API Contract)" : "Technician Mobile App API Contract"}
                </DialogPrimitive.Title>
                <p className="text-[11px] text-ink-muted">
                  Base URL: <code className="font-mono text-accent">https://api.cirrusmarine.site/api/v1/ems</code>
                </p>
              </div>
            </div>
            <DialogPrimitive.Close className="rounded-md p-1.5 text-ink-muted hover:bg-chrome hover:text-ink cursor-pointer">
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>

          <div className="mt-5 space-y-6">
            {/* Quick Solution Card for Mobile App */}
            <div className="rounded-md border border-accent/40 bg-accent-tint/30 p-3.5 text-[12px] leading-relaxed text-ink space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-accent flex items-center gap-1.5">
                  <Wrench className="h-4 w-4" />
                  {lang === "th" ? "วิธีแก้ในแอปช่าง (แก้ UNASSIGNED & ปลดล็อก YOUR JOB):" : "Fix UNASSIGNED & Unlock YOUR JOB in Mobile App:"}
                </span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(mobileFixSnippet, "fix")}
                  className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-1 text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                >
                  {copiedKey === "fix" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedKey === "fix" ? "Copied" : "Copy Code"}</span>
                </button>
              </div>
              <p className="text-[11px] text-ink-muted leading-relaxed">
                {lang === "th"
                  ? "แอปฝั่งช่างสามารถอ่านได้ทั้ง `assignedTo` (UUID ช่าง) หรือ `technicians[0].name` ได้ทันที เมื่อ map ตัวแปรตามโค้ดนี้ งานจะถูกปักหมุดเป็น YOUR JOB และปุ่ม Check In จะปลดล็อกทันที"
                  : "Technician app can read either assignedTo or technicians[0].name. Mapping these fields unlocks YOUR JOB and the Check In button immediately."}
              </p>
              <pre className="overflow-x-auto rounded bg-slate-950 p-2.5 font-mono text-[11px] text-emerald-400">
                {mobileFixSnippet}
              </pre>
            </div>

            {/* 3.1 Team Members Endpoint */}
            <div className="space-y-2 rounded-md border border-line bg-chrome/40 p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    GET
                  </span>
                  <span className="font-mono text-[12px] font-semibold text-ink">
                    /team-members
                  </span>
                  <span className="text-[10px] text-ink-faint hidden sm:inline">(รายชื่อช่าง/พนักงานทั้งหมด)</span>
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard(teamMembersSpec, "team")}
                  className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-1 text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                >
                  {copiedKey === "team" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedKey === "team" ? "Copied" : "Copy JSON"}</span>
                </button>
              </div>
              <p className="text-[11px] text-ink-muted">
                {lang === "th"
                  ? "เส้นที่เว็บใช้ดึงรายชื่อช่าง คืนค่า UUID (id), ชื่อ (name) และข้อมูลโปรไฟล์/เบอร์โทร เพื่อนำไปแปลง assignedTo แสดงชื่อช่าง"
                  : "Endpoint used by web to fetch technician roster. Returns UUID, name, and profile details."}
              </p>
              <pre className="overflow-x-auto rounded bg-slate-950 p-3 font-mono text-[11px] text-sky-400">
                {teamMembersSpec}
              </pre>
            </div>

            {/* 3.2 Work Order Sample */}
            <div className="space-y-2 rounded-md border border-line bg-chrome/40 p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-blue-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-700 dark:text-blue-300">
                    GET
                  </span>
                  <span className="font-mono text-[12px] font-semibold text-ink">
                    /projects/:projectId/work-orders
                  </span>
                  <span className="text-[10px] text-ink-faint hidden sm:inline">(ตัวอย่างงาน WO-000014)</span>
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard(workOrderSpec, "wo")}
                  className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-1 text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                >
                  {copiedKey === "wo" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedKey === "wo" ? "Copied" : "Copy JSON"}</span>
                </button>
              </div>
              <p className="text-[11px] text-ink-muted">
                {lang === "th"
                  ? "โครงสร้าง JSON จริงของใบสั่งงาน มีฟิลด์ assignedTo (UUID), technicians ([{id, name}]), description และ priority ครบถ้วน"
                  : "Actual JSON shape of Work Order payload with assignedTo, technicians array, description, and priority."}
              </p>
              <pre className="overflow-x-auto rounded bg-slate-950 p-3 font-mono text-[11px] text-emerald-400">
                {workOrderSpec}
              </pre>
            </div>

            {/* 3.3 Work Assignments / Job Code */}
            <div className="space-y-2 rounded-md border border-line bg-chrome/40 p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-purple-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-purple-700 dark:text-purple-300">
                    GET
                  </span>
                  <span className="font-mono text-[12px] font-semibold text-ink">
                    /work-assignments
                  </span>
                  <span className="text-[10px] text-ink-faint hidden sm:inline">(ข้อมูล Job Code ช่าง)</span>
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard(workAssignmentSpec, "assign")}
                  className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-1 text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                >
                  {copiedKey === "assign" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedKey === "assign" ? "Copied" : "Copy JSON"}</span>
                </button>
              </div>
              <p className="text-[11px] text-ink-muted">
                {lang === "th"
                  ? "ข้อมูลกะงานและ Job Code (เช่น JC-261126-0014-M01) พร้อมเวลาเริ่ม-สิ้นสุด 08:00 - 17:00 น. และคำสั่งงานช่าง"
                  : "Dispatch assignment record with Job Code, shift hours (08:00 - 17:00), and task instructions."}
              </p>
              <pre className="overflow-x-auto rounded bg-slate-950 p-3 font-mono text-[11px] text-amber-300">
                {workAssignmentSpec}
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
