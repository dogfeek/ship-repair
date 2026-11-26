import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X, Copy, Check, Share2, Package, ArrowRight, CheckCircle2, RefreshCw, Send, ShieldAlert, FileText } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/language.tsx";
import { type JobPart } from "@/api/job-parts.ts";
import { cn } from "@/lib/utils.ts";

export function WarehouseIntegrationModal({
  open,
  onOpenChange,
  workOrderNumber,
  workOrderTitle,
  vesselName,
  jobParts,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workOrderNumber?: string;
  workOrderTitle?: string;
  vesselName?: string;
  jobParts: JobPart[];
}) {
  const { lang } = useLanguage();
  const [activeTab, setActiveTab] = useState<"payload" | "checklist" | "simulate">("payload");
  const [copied, setCopied] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simulatedResponse, setSimulatedResponse] = useState<string | null>(null);

  const requisitionNo = `REQ-WO${(workOrderNumber || "0001").slice(-4)}-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}`;

  const payload = {
    requisitionNumber: requisitionNo,
    systemSource: "Ship Repair Operations Management System",
    vessel: {
      name: vesselName || "MV Ocean Star",
      berthLocation: "Drydock Berth 2 (อู่แห้ง 2)",
    },
    workOrder: {
      number: workOrderNumber || "000015",
      title: workOrderTitle || "Engine & Equipment Repair",
    },
    requestedAt: new Date().toISOString(),
    priority: "high",
    itemsCount: jobParts.length,
    items: jobParts.map((p, idx) => ({
      itemNo: idx + 1,
      partNo: p.partNo || "N/A",
      partName: p.partName,
      quantityRequested: p.quantityRequested || p.quantityPlanned || 1,
      unit: p.unit,
      sourceWarehouse: p.source,
      estimatedUnitCost: p.unitCost,
      status: p.status,
    })),
  };

  const payloadString = JSON.stringify(payload, null, 2);

  const handleCopy = () => {
    navigator.clipboard.writeText(payloadString);
    setCopied(true);
    toast.success(lang === "th" ? "คัดลอกโครงสร้าง JSON สำหรับส่งให้เพื่อนแล้ว" : "Copied JSON payload for warehouse");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSimulate = () => {
    setIsSimulating(true);
    setSimulatedResponse(null);
    setTimeout(() => {
      setIsSimulating(false);
      setSimulatedResponse(
        JSON.stringify(
          {
            status: "success",
            warehouseAcknowledgment: {
              requisitionNumber: requisitionNo,
              warehouseBatchId: `WH-PICK-${Date.now().toString().slice(-6)}`,
              status: "reserved",
              stockAllocated: true,
              estimatedReadyTime: "2026-11-26T14:30:00.000Z",
              stagingBay: "Bay-A4 (คลังสินค้าหลักอู่เรือ)",
              message: "คลังสินค้าได้รับรายการขอเบิกแล้ว กำลังดำเนินการจัดเตรียมพัสดุเพื่อส่งมอบให้อู่แห้ง",
            },
          },
          null,
          2,
        ),
      );
      toast.success(lang === "th" ? "จำลองการส่งข้อมูลไปคลังสินค้าสำเร็จ (200 OK)" : "Simulation successful: 200 OK");
    }, 1200);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-1.5rem)] sm:w-full sm:max-w-3xl -translate-x-1/2 -translate-y-1/2 max-h-[90vh] overflow-y-auto rounded-(--radius-lg) border border-line bg-surface p-4 sm:p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200 outline-none">
          <div className="flex items-center justify-between border-b border-line pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-accent-tint text-accent">
                <Share2 className="h-4 w-4" />
              </div>
              <div>
                <DialogPrimitive.Title className="text-base font-bold text-ink">
                  {lang === "th" ? "แผนผังการเชื่อมโยงกับระบบคลังสินค้า (Warehouse Integration)" : "Warehouse System Integration"}
                </DialogPrimitive.Title>
                <p className="text-[11px] text-ink-muted">
                  {lang === "th"
                    ? `ใบขอเบิกพัสดุ: ${requisitionNo} · เชื่อมต่อกับระบบจัดการคลังสินค้าของเพื่อน`
                    : `Requisition: ${requisitionNo} · Sync specification with warehouse system`}
                </p>
              </div>
            </div>
            <DialogPrimitive.Close className="rounded-md p-1.5 text-ink-muted hover:bg-chrome hover:text-ink cursor-pointer">
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>

          {/* Navigation Tabs */}
          <div className="mt-4 flex items-center gap-2 border-b border-line pb-2">
            <button
              type="button"
              onClick={() => setActiveTab("payload")}
              className={cn(
                "rounded-md px-3 py-1.5 text-[12px] font-semibold transition cursor-pointer",
                activeTab === "payload"
                  ? "bg-accent text-white"
                  : "bg-surface text-ink-muted hover:bg-chrome hover:text-ink",
              )}
            >
              {lang === "th" ? "1. โครงสร้าง JSON ใบเบิกพัสดุ" : "1. Requisition JSON Payload"}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("checklist")}
              className={cn(
                "rounded-md px-3 py-1.5 text-[12px] font-semibold transition cursor-pointer",
                activeTab === "checklist"
                  ? "bg-accent text-white"
                  : "bg-surface text-ink-muted hover:bg-chrome hover:text-ink",
              )}
            >
              {lang === "th" ? "2. สิ่งที่เพื่อนต้องทำในระบบคลัง (Checklist)" : "2. Integration Checklist"}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("simulate")}
              className={cn(
                "rounded-md px-3 py-1.5 text-[12px] font-semibold transition cursor-pointer",
                activeTab === "simulate"
                  ? "bg-accent text-white"
                  : "bg-surface text-ink-muted hover:bg-chrome hover:text-ink",
              )}
            >
              {lang === "th" ? "3. ทดสอบส่งข้อมูลจำลอง (Live Simulation)" : "3. Simulation & Test"}
            </button>
          </div>

          <div className="mt-4">
            {/* Tab 1: Payload JSON */}
            {activeTab === "payload" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-[12px] text-ink-muted">
                    {lang === "th"
                      ? `รายการพัสดุที่ขอเบิกสำหรับใบสั่งงาน #${workOrderNumber} (ทั้งหมด ${jobParts.length} รายการ)`
                      : `Parts payload for work order #${workOrderNumber} (${jobParts.length} items)`}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-md border border-accent bg-accent-tint/60 px-3 py-1 text-[12px] font-semibold text-accent hover:bg-accent hover:text-white transition cursor-pointer"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{lang === "th" ? "คัดลอก JSON ส่งให้เพื่อน" : "Copy JSON for Friend"}</span>
                  </button>
                </div>
                <pre className="max-h-[360px] overflow-x-auto rounded-(--radius-md) bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-emerald-400">
                  {payloadString}
                </pre>
              </div>
            )}

            {/* Tab 2: Checklist for Friend */}
            {activeTab === "checklist" && (
              <div className="space-y-4 text-[12px]">
                <div className="rounded-md border border-accent/40 bg-accent-tint/30 p-3 text-ink leading-relaxed">
                  <span className="font-semibold text-accent block mb-1">
                    {lang === "th" ? "คำแนะนำสำหรับนำไปคุยกับเพื่อนที่ทำระบบคลังสินค้า:" : "Guidelines for the Warehouse Developer:"}
                  </span>
                  <p className="text-[11px] text-ink-muted">
                    {lang === "th"
                      ? "ระบบนี้เตรียมข้อมูลทุกอย่างไว้พร้อมส่งแล้ว เพื่อนของคุณต้องทำฝั่งคลังเพียง 3 จุดหลักด้านล่าง เพื่อให้ข้อมูลไหลเชื่อมกันได้อย่างสมบูรณ์"
                      : "This system is ready to transmit requisitions. Your warehouse partner needs to support these 3 integration endpoints."}
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="rounded-md border border-line bg-chrome/40 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-2 font-semibold text-ink">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[11px] text-white">1</span>
                      <span>{lang === "th" ? "Endpoint รับคำขอเบิกพัสดุ (POST /api/warehouse/requisitions)" : "Requisition Ingestion API"}</span>
                    </div>
                    <p className="text-[11px] text-ink-muted pl-7 leading-relaxed">
                      {lang === "th"
                        ? "ระบบคลังของเพื่อนต้องมี API รับข้อมูลก้อน JSON ใบขอเบิกจากระบบนี้ เมื่อกดปุ่ม 'ส่งคำขอไปเว็บเบิกอะไหล่' คลังจะบันทึกและทำการกันสต็อก (Reserve Stock) ให้อัตโนมัติ"
                        : "Warehouse endpoint to receive the requisition JSON payload and reserve warehouse inventory."}
                    </p>
                  </div>

                  <div className="rounded-md border border-line bg-chrome/40 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-2 font-semibold text-ink">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[11px] text-white">2</span>
                      <span>{lang === "th" ? "Webhook ส่งสถานะกลับมายังระบบนี้ (Callback / Webhook)" : "Status Update Callback Webhook"}</span>
                    </div>
                    <p className="text-[11px] text-ink-muted pl-7 leading-relaxed">
                      {lang === "th"
                        ? "เมื่อคลังดำเนินการจัดของเสร็จแล้ว ให้คลังยิง Webhook กลับมาแจ้งสถานะ เช่น 'issued' (จ่ายของแล้ว) หรือ 'delivered' (ส่งมอบถึงเรือแล้ว) เพื่อให้หน้าระบบนี้เปลี่ยนสถานะอัตโนมัติโดยไม่ต้องคีย์มือ"
                        : "When warehouse dispenses parts, it fires a callback to advance status to 'issued' or 'delivered' automatically."}
                    </p>
                  </div>

                  <div className="rounded-md border border-line bg-chrome/40 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-2 font-semibold text-ink">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[11px] text-white">3</span>
                      <span>{lang === "th" ? "การจับคู่รหัสอะไหล่ (Master Part No. Mapping)" : "Part Catalog Number Mapping"}</span>
                    </div>
                    <p className="text-[11px] text-ink-muted pl-7 leading-relaxed">
                      {lang === "th"
                        ? "ทั้งสองระบบต้องใช้รหัส Part No. เดียวกัน (เช่น SEAL-SKF-450, FLT-CAT-1R0716) เพื่อให้ระบบคลังสามารถหยิบของได้ถูกต้องแม่นยำ ไม่ผิดสเปก"
                        : "Both systems should standardize on unified Part Numbers (e.g. SEAL-SKF-450) to prevent picking errors."}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Live Simulation */}
            {activeTab === "simulate" && (
              <div className="space-y-4">
                <div className="rounded-md border border-line bg-chrome/40 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-[13px] text-ink block">
                        {lang === "th" ? "ทดสอบยิงข้อมูลใบเบิกไปยังระบบคลัง (Dry-run Simulation)" : "Dry-run Requisition Simulation"}
                      </span>
                      <span className="text-[11px] text-ink-muted">
                        {lang === "th" ? `จำลองการส่งใบเบิก ${requisitionNo} ไปยังเซิร์ฟเวอร์คลังสินค้า` : `Sends test payload for ${requisitionNo} to warehouse mock`}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={isSimulating}
                      onClick={handleSimulate}
                      className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-accent/90 disabled:opacity-50 cursor-pointer"
                    >
                      {isSimulating ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      <span>{isSimulating ? (lang === "th" ? "กำลังส่ง…" : "Sending…") : (lang === "th" ? "ทดสอบส่งเดี๋ยวนี้" : "Test Send Now")}</span>
                    </button>
                  </div>

                  {simulatedResponse && (
                    <div className="mt-4 space-y-2 animate-in fade-in duration-200">
                      <div className="flex items-center gap-2 text-emerald-600 font-semibold text-[12px]">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{lang === "th" ? "การตอบรับจากคลังสินค้า (HTTP 200 OK):" : "Warehouse Response (HTTP 200 OK):"}</span>
                      </div>
                      <pre className="overflow-x-auto rounded bg-slate-950 p-3 font-mono text-[11px] text-sky-400">
                        {simulatedResponse}
                      </pre>
                    </div>
                  )}
                </div>
              </div>
            )}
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
