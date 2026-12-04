import { useState, useMemo } from "react";
import { toast } from "sonner";
import {
  Calculator,
  Clock,
  Fuel,
  Package,
  Receipt,
  RotateCcw,
  Save,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/Button.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { SegmentedControl } from "@/components/ui/SegmentedControl.tsx";
import {
  useUpdateProjectWorkOrder,
  type ProjectWorkOrder,
} from "@/api/project-work-orders.ts";
import { ApiError } from "@/api/client.ts";
import { useLanguage } from "@/contexts/language.tsx";
import {
  CIRRUS_LABOR_RATE_PRESETS,
  CIRRUS_MARINA_GAS_RATES,
  computeCirrusConsumables,
  computeCirrusTravelling,
  findMarinaGasRate,
} from "@/lib/cirrus-costing.ts";
import { cn } from "@/lib/utils.ts";

function toNonNeg(val: string): number {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function fmtMoney(n: number): string {
  return n.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function WorkOrderCostCalculator({
  projectId,
  workOrder,
  autoLaborHours,
  autoLaborSource,
  autoPartsCost,
  portName,
  crewCount = 1,
  workDays = 1,
  canEdit,
}: {
  projectId: string;
  workOrder: ProjectWorkOrder;
  autoLaborHours: number;
  autoLaborSource: "sessions" | "dispatches" | "none";
  autoPartsCost: number;
  portName?: string | null;
  crewCount?: number;
  workDays?: number;
  canEdit: boolean;
}) {
  const { lang } = useLanguage();
  const updateWorkOrder = useUpdateProjectWorkOrder(projectId, workOrder.id);

  const initialLaborHours =
    workOrder.laborHours !== undefined && workOrder.laborHours !== null
      ? String(workOrder.laborHours)
      : autoLaborHours > 0
        ? String(Number(autoLaborHours.toFixed(2)))
        : "0";

  const matchedMarina = findMarinaGasRate(portName);
  const defaultWorkDaysStr = String(Math.max(1, Math.ceil(workDays)));
  const defaultMarinaGasRateStr = String(matchedMarina?.gasPerDay ?? 0);

  const [laborHoursStr, setLaborHoursStr] = useState(initialLaborHours);
  const [laborRateStr, setLaborRateStr] = useState(
    workOrder.laborRate !== undefined && workOrder.laborRate !== null
      ? String(workOrder.laborRate)
      : "600",
  );

  const [gasMode, setGasMode] = useState<"unit" | "direct">(
    workOrder.gasMode ?? "unit",
  );
  const [gasQtyStr, setGasQtyStr] = useState(
    workOrder.gasQty !== undefined && workOrder.gasQty !== null
      ? String(workOrder.gasQty)
      : defaultWorkDaysStr,
  );
  const [gasUnitPriceStr, setGasUnitPriceStr] = useState(
    workOrder.gasUnitPrice !== undefined && workOrder.gasUnitPrice !== null
      ? String(workOrder.gasUnitPrice)
      : defaultMarinaGasRateStr,
  );
  const [gasDirectStr, setGasDirectStr] = useState(
    workOrder.gasAmount !== undefined && workOrder.gasAmount !== null
      ? String(workOrder.gasAmount)
      : "0",
  );

  const [partsExtraStr, setPartsExtraStr] = useState(
    workOrder.partsExtraCost !== undefined && workOrder.partsExtraCost !== null
      ? String(workOrder.partsExtraCost)
      : "0",
  );
  const [otherCostStr, setOtherCostStr] = useState(
    workOrder.otherCost !== undefined && workOrder.otherCost !== null
      ? String(workOrder.otherCost)
      : "0",
  );
  const [includeVat, setIncludeVat] = useState<boolean>(
    workOrder.includeVat ?? false,
  );
  const [selectedMarina, setSelectedMarina] = useState<string>(
    () => matchedMarina?.name ?? "",
  );

  const laborHours = toNonNeg(laborHoursStr);
  const laborRate = toNonNeg(laborRateStr);
  const laborTotal = laborHours * laborRate;

  const gasQty = toNonNeg(gasQtyStr);
  const gasUnitPrice = toNonNeg(gasUnitPriceStr);
  const gasDirect = toNonNeg(gasDirectStr);
  const gasTotal = gasMode === "unit" ? gasQty * gasUnitPrice : gasDirect;

  const effectiveDays = Math.max(
    1,
    Math.ceil(gasMode === "unit" && gasQty > 0 ? gasQty : workDays),
  );
  const effectiveCrew = Math.max(1, crewCount);
  const activeMarinaForTravel = selectedMarina || portName || "";
  const suggestedConsumables = computeCirrusConsumables(effectiveCrew, effectiveDays);
  const suggestedTravelling = computeCirrusTravelling(
    activeMarinaForTravel,
    effectiveCrew,
    laborRate,
    effectiveDays,
  );
  const suggestedOtherTotal = suggestedConsumables + suggestedTravelling;

  const partsExtra = toNonNeg(partsExtraStr);
  const partsTotal = Math.max(0, autoPartsCost) + partsExtra;
  const otherTotal = toNonNeg(otherCostStr);

  const subtotal = laborTotal + gasTotal + partsTotal + otherTotal;
  const vatAmount = includeVat ? subtotal * 0.07 : 0;
  const grandTotal = subtotal + vatAmount;

  const estimatedCost =
    workOrder.estimatedCost !== null && workOrder.estimatedCost !== undefined
      ? Number(workOrder.estimatedCost) || 0
      : 0;
  const variance = estimatedCost > 0 ? estimatedCost - grandTotal : 0;
  const variancePct =
    estimatedCost > 0 ? Math.round((variance / estimatedCost) * 100) : 0;

  const breakdownRows = useMemo(() => {
    const base = subtotal > 0 ? subtotal : 1;
    return [
      {
        id: "labor",
        label: lang === "th" ? "ค่าแรงช่าง (Labor)" : "Labor",
        amount: laborTotal,
        pct: subtotal > 0 ? Math.round((laborTotal / base) * 100) : 0,
        barColor: "bg-teal-400",
        dotColor: "bg-teal-400",
      },
      {
        id: "gas",
        label: lang === "th" ? "ค่าน้ำมัน / แก๊ส (Gas)" : "Gas / Fuel",
        amount: gasTotal,
        pct: subtotal > 0 ? Math.round((gasTotal / base) * 100) : 0,
        barColor: "bg-amber-400",
        dotColor: "bg-amber-400",
      },
      {
        id: "parts",
        label: lang === "th" ? "ค่าอะไหล่ (Parts)" : "Parts & Materials",
        amount: partsTotal,
        pct: subtotal > 0 ? Math.round((partsTotal / base) * 100) : 0,
        barColor: "bg-sky-400",
        dotColor: "bg-sky-400",
      },
      {
        id: "other",
        label: lang === "th" ? "ค่าใช้จ่ายอื่น (Other)" : "Other Expenses",
        amount: otherTotal,
        pct: subtotal > 0 ? Math.round((otherTotal / base) * 100) : 0,
        barColor: "bg-violet-400",
        dotColor: "bg-violet-400",
      },
    ];
  }, [lang, subtotal, laborTotal, gasTotal, partsTotal, otherTotal]);

  const handleSave = async () => {
    try {
      await updateWorkOrder.mutateAsync({
        laborHours: Number(laborHours.toFixed(2)),
        laborRate: Number(laborRate.toFixed(2)),
        gasMode,
        gasQty: Number(gasQty.toFixed(2)),
        gasUnitPrice: Number(gasUnitPrice.toFixed(2)),
        gasAmount: Number(gasTotal.toFixed(2)),
        partsExtraCost: Number(partsExtra.toFixed(2)),
        otherCost: Number(otherTotal.toFixed(2)),
        includeVat,
        actualHours: Number(laborHours.toFixed(2)),
        actualCost: Number(grandTotal.toFixed(2)),
      });
      toast.success(
        lang === "th"
          ? `บันทึกต้นทุนจริง ฿${fmtMoney(grandTotal)} ลงใบสั่งงานเรียบร้อย`
          : `Saved actual cost ฿${fmtMoney(grandTotal)} to work order`,
      );
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : lang === "th"
            ? "ไม่สามารถบันทึกข้อมูลต้นทุนได้"
            : "Failed to save cost breakdown",
      );
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* LEFT: Cost Inputs (Labor, Gas, Parts & Other) */}
      <div className="space-y-4 lg:col-span-7">
        {/* 1. Labor Card */}
        <div className="rounded-xl border border-line bg-surface p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line/70">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700 border border-teal-200">
                <Users className="h-4 w-4" />
              </span>
              <div>
                <h3 className="font-display text-[15px] font-semibold text-ink">
                  {lang === "th" ? "1. ค่าแรงช่าง (Labor Cost)" : "1. Labor Cost"}
                </h3>
                <p className="text-[11.5px] text-ink-muted">
                  {lang === "th"
                    ? "ชั่วโมงทำงาน × อัตราค่าแรงต่อชั่วโมง"
                    : "Working hours × hourly labor rate"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {autoLaborHours > 0 && (
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setLaborHoursStr(String(Number(autoLaborHours.toFixed(2))))}
                  className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50/70 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100/80 transition cursor-pointer disabled:opacity-50"
                  title={
                    lang === "th"
                      ? "ดึงชั่วโมงจากบันทึกเวลาจริง/ตารางกะงาน"
                      : "Fill hours from tracked work sessions or dispatches"
                  }
                >
                  <Clock className="h-3 w-3" />
                  <span>
                    {lang === "th"
                      ? `ใช้ชั่วโมงอัตโนมัติ (${autoLaborHours.toFixed(1)} ชม. · ${autoLaborSource === "sessions" ? "เช็กอินจริง" : "ตารางกะ"})`
                      : `Use Auto (${autoLaborHours.toFixed(1)}h · ${autoLaborSource})`}
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-ink-muted">
                {lang === "th" ? "ชั่วโมงทำงาน (ชม.)" : "Hours"}
              </label>
              <Input
                type="number"
                min="0"
                step="0.25"
                disabled={!canEdit}
                value={laborHoursStr}
                onChange={(e) => setLaborHoursStr(e.target.value)}
                className="font-mono"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-ink-muted">
                {lang === "th" ? "ค่าแรง/ชั่วโมง (฿)" : "Rate / hr (฿)"}
              </label>
              <Input
                type="number"
                min="0"
                step="10"
                disabled={!canEdit}
                value={laborRateStr}
                onChange={(e) => setLaborRateStr(e.target.value)}
                className="font-mono"
              />
            </div>

            <div className="flex flex-col justify-end rounded-lg border border-line bg-chrome/60 px-3 py-2">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-faint">
                {lang === "th" ? "รวมค่าแรง" : "Labor Subtotal"}
              </span>
              <span className="font-mono text-[16px] font-bold text-ink">
                ฿{fmtMoney(laborTotal)}
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-ink-faint mr-1">
              {lang === "th" ? "เรทมาตรฐาน Cirrus:" : "Cirrus Rates:"}
            </span>
            {CIRRUS_LABOR_RATE_PRESETS.map((preset) => {
              const active = laborRate === preset.rate;
              return (
                <button
                  key={preset.rate}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setLaborRateStr(String(preset.rate))}
                  className={cn(
                    "cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition disabled:opacity-50",
                    active
                      ? "border-teal-600 bg-teal-600 text-white"
                      : "border-line bg-canvas text-ink-muted hover:border-teal-300 hover:text-ink",
                  )}
                >
                  {lang === "th" ? preset.labelTh : preset.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Gas / Fuel Card */}
        <div className="rounded-xl border border-line bg-surface p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line/70">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 border border-amber-200">
                <Fuel className="h-4 w-4" />
              </span>
              <div>
                <h3 className="font-display text-[15px] font-semibold text-ink">
                  {lang === "th" ? "2. ค่าน้ำมัน / แก๊ส (Gas & Fuel)" : "2. Gas & Fuel Cost"}
                </h3>
                <p className="text-[11.5px] text-ink-muted">
                  {lang === "th"
                    ? "คิดค่าน้ำมันตามท่าเรือ × จำนวนวัน (สูตร Quotation) หรือกรอกยอดตรง"
                    : "Calculate by Marina rate × work days (Quotation formula) or enter direct amount"}
                </p>
              </div>
            </div>

            <SegmentedControl
              size="sm"
              ariaLabel={lang === "th" ? "วิธีคิดค่าน้ำมัน" : "Gas calculation mode"}
              value={gasMode}
              onChange={(val) => {
                if (canEdit) setGasMode(val);
              }}
              options={[
                { value: "unit", label: lang === "th" ? "ตามท่าเรือ × วัน" : "Marina × Days" },
                { value: "direct", label: lang === "th" ? "กรอกยอดตรง" : "Direct ฿" },
              ]}
            />
          </div>

          {gasMode === "unit" ? (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-[11.5px] font-semibold text-ink-muted shrink-0">
                  {lang === "th" ? "ท่าเรือ (Marina):" : "Marina:"}
                </label>
                <select
                  disabled={!canEdit}
                  value={selectedMarina}
                  onChange={(e) => {
                    const nextMarina = e.target.value;
                    setSelectedMarina(nextMarina);
                    const rate = findMarinaGasRate(nextMarina);
                    if (rate) {
                      setGasUnitPriceStr(String(rate.gasPerDay));
                    }
                  }}
                  className="h-8 flex-1 min-w-[200px] rounded-md border border-line bg-surface px-2.5 text-[12.5px] text-ink outline-none focus:border-accent disabled:opacity-50"
                >
                  <option value="">
                    {lang === "th" ? "— เลือกท่าเรือตาม Quotation —" : "— Select Marina —"}
                  </option>
                  {CIRRUS_MARINA_GAS_RATES.map((m) => (
                    <option key={m.name} value={m.name}>
                      {m.name} (฿{m.gasPerDay.toLocaleString()}/{lang === "th" ? "วัน" : "day"})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11.5px] font-semibold text-ink-muted">
                    {lang === "th" ? "จำนวนวันทำงาน (วัน)" : "Work Days"}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    disabled={!canEdit}
                    value={gasQtyStr}
                    onChange={(e) => setGasQtyStr(e.target.value)}
                    className="font-mono"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] font-semibold text-ink-muted">
                    {lang === "th" ? "ค่าน้ำมัน/วัน (฿)" : "Gas Rate / Day (฿)"}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    step="50"
                    disabled={!canEdit}
                    value={gasUnitPriceStr}
                    onChange={(e) => setGasUnitPriceStr(e.target.value)}
                    className="font-mono"
                  />
                </div>

                <div className="flex flex-col justify-end rounded-lg border border-line bg-chrome/60 px-3 py-2">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-faint">
                    {lang === "th" ? "รวมค่าน้ำมัน" : "Gas Subtotal"}
                  </span>
                  <span className="font-mono text-[16px] font-bold text-ink">
                    ฿{fmtMoney(gasTotal)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-ink-muted">
                  {lang === "th" ? "ยอดค่าน้ำมัน/แก๊สตามบิล (฿)" : "Direct Gas Amount (฿)"}
                </label>
                <Input
                  type="number"
                  min="0"
                  step="10"
                  disabled={!canEdit}
                  value={gasDirectStr}
                  onChange={(e) => setGasDirectStr(e.target.value)}
                  className="font-mono"
                />
              </div>

              <div className="flex flex-col justify-end rounded-lg border border-line bg-chrome/60 px-3 py-2">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-faint">
                  {lang === "th" ? "รวมค่า Gas" : "Gas Subtotal"}
                </span>
                <span className="font-mono text-[16px] font-bold text-ink">
                  ฿{fmtMoney(gasTotal)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* 3. Parts & Other Expenses Card */}
        <div className="rounded-xl border border-line bg-surface p-5 shadow-2xs">
          <div className="flex items-center gap-2.5 pb-3 border-b border-line/70">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700 border border-sky-200">
              <Package className="h-4 w-4" />
            </span>
            <div>
              <h3 className="font-display text-[15px] font-semibold text-ink">
                {lang === "th" ? "3. ค่าอะไหล่ & ค่าใช้จ่ายอื่น (Parts & Other)" : "3. Parts & Other Expenses"}
              </h3>
              <p className="text-[11.5px] text-ink-muted">
                {lang === "th"
                  ? "ดึงยอดอะไหล่จากใบงานอัตโนมัติ + ค่าวัสดุสิ้นเปลือง/ค่าเดินทางอื่นๆ"
                  : "Auto-pulled parts cost + additional consumables or subcontractor fees"}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="flex flex-col justify-end rounded-lg border border-line bg-chrome/60 px-3 py-2">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-faint">
                {lang === "th" ? "อะไหล่ในใบงาน (Auto)" : "Tracked Parts (Auto)"}
              </span>
              <span className="font-mono text-[15px] font-bold text-ink">
                ฿{fmtMoney(autoPartsCost)}
              </span>
            </div>

            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-ink-muted">
                {lang === "th" ? "ค่าอะไหล่/วัสดุเพิ่มเติม (฿)" : "Extra Parts Cost (฿)"}
              </label>
              <Input
                type="number"
                min="0"
                step="10"
                disabled={!canEdit}
                value={partsExtraStr}
                onChange={(e) => setPartsExtraStr(e.target.value)}
                className="font-mono"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-ink-muted">
                {lang === "th" ? "ค่าใช้จ่ายอื่นๆ (฿)" : "Other Expenses (฿)"}
              </label>
              <Input
                type="number"
                min="0"
                step="10"
                disabled={!canEdit}
                value={otherCostStr}
                onChange={(e) => setOtherCostStr(e.target.value)}
                className="font-mono"
              />
            </div>
          </div>

          {canEdit && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200/70 bg-sky-50/40 px-3 py-2 text-[11.5px]">
              <div className="text-ink-muted">
                <span className="font-semibold text-sky-900">
                  {lang === "th" ? "สูตรประเมิน Cirrus:" : "Cirrus Formula:"}
                </span>{" "}
                {lang === "th"
                  ? `วัสดุสิ้นเปลือง ฿${suggestedConsumables.toLocaleString()} (฿300×${effectiveCrew}คน×${effectiveDays}วัน) + ค่าเดินทาง ฿${suggestedTravelling.toLocaleString()}`
                  : `Consumables ฿${suggestedConsumables.toLocaleString()} (฿300×${effectiveCrew}×${effectiveDays}d) + Travel ฿${suggestedTravelling.toLocaleString()}`}
              </div>
              <button
                type="button"
                onClick={() => setOtherCostStr(String(suggestedOtherTotal))}
                className="cursor-pointer shrink-0 rounded-md border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-900 hover:bg-sky-100/70 transition"
              >
                {lang === "th"
                  ? `ใส่ยอดแนะนำ ฿${suggestedOtherTotal.toLocaleString()}`
                  : `Fill Suggested ฿${suggestedOtherTotal.toLocaleString()}`}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* RIGHT: Deep Navy Summary Card */}
      <div className="lg:col-span-5">
        <div className="sticky top-6 overflow-hidden rounded-xl border border-[#1a3154] bg-gradient-to-b from-[#0B1F3A] to-[#0f294d] p-5 text-white shadow-[0_12px_32px_rgba(11,31,58,0.18)]">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
                <Calculator className="h-4 w-4 text-[#2DD4BF]" />
              </span>
              <div>
                <h3 className="font-display text-[15px] font-semibold">
                  {lang === "th" ? "สรุปต้นทุนใบสั่งงาน" : "Work Order Cost Summary"}
                </h3>
                <p className="font-mono text-[11px] text-white/60">#{workOrder.number}</p>
              </div>
            </div>

            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setLaborHoursStr(initialLaborHours);
                  setLaborRateStr(
                    workOrder.laborRate !== undefined && workOrder.laborRate !== null
                      ? String(workOrder.laborRate)
                      : "600",
                  );
                  setSelectedMarina(matchedMarina?.name ?? "");
                  setGasMode(workOrder.gasMode ?? "unit");
                  setGasQtyStr(
                    workOrder.gasQty !== undefined && workOrder.gasQty !== null
                      ? String(workOrder.gasQty)
                      : defaultWorkDaysStr,
                  );
                  setGasUnitPriceStr(
                    workOrder.gasUnitPrice !== undefined && workOrder.gasUnitPrice !== null
                      ? String(workOrder.gasUnitPrice)
                      : defaultMarinaGasRateStr,
                  );
                  setGasDirectStr(
                    workOrder.gasAmount !== undefined && workOrder.gasAmount !== null
                      ? String(workOrder.gasAmount)
                      : "0",
                  );
                  setPartsExtraStr(
                    workOrder.partsExtraCost !== undefined && workOrder.partsExtraCost !== null
                      ? String(workOrder.partsExtraCost)
                      : "0",
                  );
                  setOtherCostStr(
                    workOrder.otherCost !== undefined && workOrder.otherCost !== null
                      ? String(workOrder.otherCost)
                      : "0",
                  );
                  setIncludeVat(workOrder.includeVat ?? false);
                }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-white/70 hover:bg-white/10 hover:text-white transition cursor-pointer"
                title={lang === "th" ? "รีเซ็ตเป็นค่าที่บันทึกไว้ล่าสุด" : "Reset to last saved"}
              >
                <RotateCcw className="h-3 w-3" />
                <span>{lang === "th" ? "รีเซ็ต" : "Reset"}</span>
              </button>
            )}
          </div>

          {/* Breakdown Bars */}
          <div className="mt-4 space-y-3">
            {breakdownRows.map((row) => (
              <div key={row.id} className="space-y-1">
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="flex items-center gap-2 text-white/80">
                    <span className={cn("h-2 w-2 rounded-full", row.dotColor)} />
                    <span>{row.label}</span>
                  </span>
                  <span className="font-mono font-semibold text-white">
                    ฿{fmtMoney(row.amount)}
                    <span className="ml-1.5 text-[10.5px] font-normal text-white/50">
                      ({row.pct}%)
                    </span>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={cn("h-full rounded-full transition-all duration-300", row.barColor)}
                    style={{ width: `${Math.min(100, row.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Subtotal + VAT 7% + Grand Total */}
          <div className="mt-5 space-y-2.5 border-t border-white/10 pt-4 text-[13px]">
            <div className="flex items-center justify-between text-white/75">
              <span>{lang === "th" ? "รวมต้นทุนก่อน VAT" : "Subtotal (Excl. VAT)"}</span>
              <span className="font-mono font-semibold text-white">฿{fmtMoney(subtotal)}</span>
            </div>

            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-white/80 cursor-pointer select-none">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={includeVat}
                  onChange={(e) => setIncludeVat(e.target.checked)}
                  className="h-4 w-4 rounded border-white/30 bg-white/10 accent-[#2DD4BF] cursor-pointer"
                />
                <span className="inline-flex items-center gap-1">
                  <Receipt className="h-3.5 w-3.5 text-[#2DD4BF]" />
                  <span>{lang === "th" ? "บวกภาษีมูลค่าเพิ่ม (VAT 7%)" : "Include VAT 7%"}</span>
                </span>
              </label>
              <span className="font-mono text-white/80">฿{fmtMoney(vatAmount)}</span>
            </div>

            <div className="flex items-baseline justify-between rounded-lg bg-white/10 px-3.5 py-3 ring-1 ring-white/15">
              <span className="text-[13px] font-semibold text-white/90">
                {lang === "th" ? "ยอดต้นทุนสุทธิ (Grand Total)" : "Grand Total"}
              </span>
              <span className="font-mono text-2xl font-bold text-[#2DD4BF]">
                ฿{fmtMoney(grandTotal)}
              </span>
            </div>
          </div>

          {/* Estimate Comparison */}
          {estimatedCost > 0 && (
            <div className="mt-4 rounded-lg border border-white/10 bg-white/5 p-3 text-[12px]">
              <div className="flex items-center justify-between text-white/70">
                <span>{lang === "th" ? "งบประมาณประเมิน (Est. Cost)" : "Estimated Cost"}</span>
                <span className="font-mono font-semibold text-white">
                  ฿{fmtMoney(estimatedCost)}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between">
                <span className="text-white/70">
                  {variance >= 0
                    ? lang === "th"
                      ? "คงเหลือในงบ"
                      : "Remaining Under Estimate"
                    : lang === "th"
                      ? "เกินงบประเมิน"
                      : "Over Estimate"}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 font-mono font-bold",
                    variance >= 0 ? "text-emerald-300" : "text-rose-300",
                  )}
                >
                  {variance >= 0 ? (
                    <TrendingDown className="h-3.5 w-3.5" />
                  ) : (
                    <TrendingUp className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {variance >= 0 ? "+" : "-"}฿{fmtMoney(Math.abs(variance))} ({Math.abs(variancePct)}%)
                  </span>
                </span>
              </div>
            </div>
          )}

          {/* Save Button */}
          {canEdit && (
            <Button
              type="button"
              variant="primary"
              onClick={handleSave}
              disabled={updateWorkOrder.isPending}
              className="mt-4 w-full justify-center gap-2 bg-[#2DD4BF] text-[#0B1F3A] hover:bg-[#5eead4] font-semibold"
            >
              <Save className="h-4 w-4" />
              <span>
                {updateWorkOrder.isPending
                  ? lang === "th"
                    ? "กำลังบันทึก…"
                    : "Saving…"
                  : lang === "th"
                    ? "บันทึกยอดต้นทุนจริงลงใบสั่งงาน"
                    : "Save Actual Cost to Work Order"}
              </span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
