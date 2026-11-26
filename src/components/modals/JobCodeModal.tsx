import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X, Copy, QrCode, Check, Clock, User, Ship, MapPin, Calendar, Smartphone } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/language.tsx";
import { type TechnicianDispatch, DISPATCH_ROLE_LABELS, type DispatchRole } from "@/api/technician-dispatches.ts";

export function JobCodeModal({
  open,
  onOpenChange,
  dispatch,
  vesselName,
  workOrderNumber,
  workOrderTitle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dispatch: TechnicianDispatch | null;
  vesselName?: string;
  workOrderNumber?: string;
  workOrderTitle?: string;
}) {
  const { lang } = useLanguage();
  const [copied, setCopied] = useState(false);

  if (!dispatch) return null;

  const jobCode = dispatch.jobCode || `JC-${dispatch.date.replace(/-/g, "").slice(2)}-${(workOrderNumber || "0001").slice(-4)}-01`;
  const roleKey = dispatch.role as DispatchRole;
  const roleLabel = DISPATCH_ROLE_LABELS[roleKey] ? DISPATCH_ROLE_LABELS[roleKey][lang] : dispatch.role;

  const handleCopy = () => {
    navigator.clipboard.writeText(jobCode);
    setCopied(true);
    toast.success(lang === "th" ? `คัดลอก Job Code: ${jobCode} เรียบร้อย` : `Copied Job Code: ${jobCode}`);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-full max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-(--radius-lg) border border-line bg-surface p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200 outline-none">
          <div className="flex items-center justify-between border-b border-line pb-3.5">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-accent-tint text-accent">
                <QrCode className="h-4 w-4" />
              </div>
              <div>
                <DialogPrimitive.Title className="text-base font-bold text-ink">
                  {lang === "th" ? "รหัส Job Code และบัตรงานช่าง" : "Technician Job Code & Pass"}
                </DialogPrimitive.Title>
                <p className="text-[11px] text-ink-muted">
                  {lang === "th" ? "ใช้สำหรับช่างนำไปเช็คอินลงเวลาและส่งรีพอร์ตผ่าน Mobile Web" : "Used for mobile check-in and field report transmission"}
                </p>
              </div>
            </div>
            <DialogPrimitive.Close className="rounded-md p-1.5 text-ink-muted hover:bg-chrome hover:text-ink cursor-pointer">
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>

          <div className="mt-5 space-y-4">
            {/* Big Job Code Display */}
            <div className="rounded-(--radius-md) border-2 border-dashed border-accent/60 bg-accent-tint/30 p-4 text-center">
              <span className="text-[11px] font-semibold text-accent uppercase tracking-wider block">
                {lang === "th" ? "รหัสงานช่างประจำกะ (TECHNICIAN JOB CODE)" : "ASSIGNED SHIFT JOB CODE"}
              </span>
              <div className="mt-1.5 flex items-center justify-center gap-3">
                <span className="font-mono text-2xl font-black text-ink tracking-widest sm:text-3xl">
                  {jobCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex h-8 w-8 items-center justify-center rounded-md bg-accent text-white shadow-xs hover:bg-accent/90 cursor-pointer"
                  title={lang === "th" ? "คลิกเพื่อคัดลอกรหัส" : "Click to copy code"}
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
              <span className="mt-1 block text-[11px] text-ink-muted">
                {lang === "th" ? "กดปุ่มคัดลอก หรือสแกน QR Code ด้านล่างเพื่อส่งต่อให้ช่าง" : "Copy code or scan QR code below on mobile"}
              </span>
            </div>

            {/* Simulated Visual QR Code */}
            <div className="flex flex-col items-center justify-center rounded-(--radius-md) border border-line bg-chrome/50 p-4">
              <div className="relative rounded-md border-2 border-line bg-white p-3 shadow-inner">
                {/* SVG Visual QR Mockup */}
                <svg className="h-32 w-32" viewBox="0 0 100 100" fill="currentColor">
                  {/* Outer corner boxes */}
                  <rect x="5" y="5" width="26" height="26" fill="#1e293b" />
                  <rect x="9" y="9" width="18" height="18" fill="#ffffff" />
                  <rect x="13" y="13" width="10" height="10" fill="#0d9488" />

                  <rect x="69" y="5" width="26" height="26" fill="#1e293b" />
                  <rect x="73" y="9" width="18" height="18" fill="#ffffff" />
                  <rect x="77" y="13" width="10" height="10" fill="#0d9488" />

                  <rect x="5" y="69" width="26" height="26" fill="#1e293b" />
                  <rect x="9" y="73" width="18" height="18" fill="#ffffff" />
                  <rect x="13" y="77" width="10" height="10" fill="#0d9488" />

                  {/* Matrix Dots Pattern */}
                  <rect x="36" y="8" width="5" height="5" fill="#1e293b" />
                  <rect x="46" y="8" width="5" height="5" fill="#1e293b" />
                  <rect x="56" y="8" width="5" height="5" fill="#1e293b" />
                  <rect x="36" y="18" width="8" height="5" fill="#1e293b" />
                  <rect x="52" y="18" width="6" height="5" fill="#1e293b" />
                  <rect x="36" y="28" width="5" height="8" fill="#1e293b" />
                  <rect x="48" y="28" width="10" height="5" fill="#1e293b" />

                  <rect x="8" y="38" width="8" height="5" fill="#1e293b" />
                  <rect x="22" y="38" width="5" height="8" fill="#1e293b" />
                  <rect x="34" y="38" width="12" height="6" fill="#0d9488" />
                  <rect x="52" y="38" width="6" height="6" fill="#1e293b" />
                  <rect x="68" y="38" width="10" height="5" fill="#1e293b" />
                  <rect x="84" y="38" width="8" height="5" fill="#1e293b" />

                  <rect x="8" y="52" width="6" height="8" fill="#1e293b" />
                  <rect x="20" y="52" width="8" height="5" fill="#1e293b" />
                  <rect x="34" y="48" width="8" height="10" fill="#1e293b" />
                  <rect x="48" y="50" width="14" height="6" fill="#0d9488" />
                  <rect x="68" y="48" width="6" height="10" fill="#1e293b" />
                  <rect x="80" y="52" width="12" height="6" fill="#1e293b" />

                  <rect x="36" y="68" width="6" height="8" fill="#1e293b" />
                  <rect x="48" y="68" width="10" height="6" fill="#1e293b" />
                  <rect x="64" y="68" width="8" height="8" fill="#1e293b" />
                  <rect x="78" y="68" width="6" height="8" fill="#1e293b" />

                  <rect x="36" y="82" width="10" height="6" fill="#1e293b" />
                  <rect x="52" y="80" width="8" height="8" fill="#1e293b" />
                  <rect x="66" y="82" width="12" height="6" fill="#0d9488" />
                  <rect x="84" y="80" width="8" height="8" fill="#1e293b" />
                </svg>
              </div>
              <span className="mt-2 text-[11px] font-mono text-ink-muted">
                Scan payload: {jobCode}
              </span>
            </div>

            {/* Dispatch Detail Grid */}
            <div className="grid grid-cols-2 gap-2 text-[12px] bg-surface rounded-md border border-line p-3">
              <div className="flex items-center gap-2 text-ink">
                <User className="h-3.5 w-3.5 text-accent shrink-0" />
                <span className="truncate font-semibold">{dispatch.technicianName}</span>
                <span className="text-[10px] text-ink-muted">({roleLabel})</span>
              </div>
              <div className="flex items-center gap-2 text-ink">
                <Ship className="h-3.5 w-3.5 text-accent shrink-0" />
                <span className="truncate font-medium">{vesselName || dispatch.vesselName || "เรือที่เข้าซ่อม"}</span>
              </div>
              <div className="flex items-center gap-2 text-ink">
                <Calendar className="h-3.5 w-3.5 text-accent shrink-0" />
                <span>{dispatch.date}</span>
              </div>
              <div className="flex items-center gap-2 text-ink">
                <Clock className="h-3.5 w-3.5 text-accent shrink-0" />
                <span className="font-mono font-medium">{dispatch.startTime} - {dispatch.endTime} น.</span>
              </div>
              {dispatch.location && (
                <div className="col-span-2 flex items-center gap-2 text-ink">
                  <MapPin className="h-3.5 w-3.5 text-accent shrink-0" />
                  <span className="truncate text-ink-muted">{dispatch.location}</span>
                </div>
              )}
            </div>

            {/* Mobile App Sync Instructions */}
            <div className="flex items-start gap-2.5 rounded-md border border-blue-500/30 bg-blue-500/10 p-3 text-[12px] text-blue-700 dark:text-blue-300">
              <Smartphone className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-semibold block">
                  {lang === "th" ? "การเชื่อมต่อกับระบบ Technician App:" : "Technician App Integration:"}
                </span>
                <p className="text-[11px] leading-relaxed">
                  {lang === "th"
                    ? "ช่างสามารถนำ Job Code นี้ไปกรอกในระบบ Mobile หรือสแกนเพื่อเช็คเวลาเข้างาน (Check-In) และส่งรายงานผลการตรวจสอบพร้อมภาพถ่ายกลับมายังระบบนี้ได้อัตโนมัติ"
                    : "Technicians can enter this Job Code or scan QR on their mobile device to check in attendance and stream inspection findings back to this portal."}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 flex justify-end">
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
