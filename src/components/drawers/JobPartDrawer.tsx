import { useEffect, useState, useMemo, useRef } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  Search,
  ChevronDown,
  Package,
  X,
  CheckCircle2,
  Sparkles,
  Info,
} from "lucide-react";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { Input, Textarea } from "@/components/ui/Input.tsx";
import { Field } from "@/components/ui/Field.tsx";
import { FormAlert } from "@/components/ui/FormAlert.tsx";
import { Select, SelectOption } from "@/components/ui/Select.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import {
  useCreateJobPart,
  JOB_PART_STATUSES,
  JOB_PART_STATUS_LABELS,
  JOB_PART_UNITS,
  JOB_PART_SOURCES,
  WAREHOUSE_CATALOG_ITEMS,
  type WarehouseCatalogItem,
} from "@/api/job-parts.ts";
import { cn } from "@/lib/utils.ts";

const schema = z.object({
  partName: z.string().trim().min(1, "Part name is required"),
  partNo: z.string().optional(),
  unit: z.string().min(1, "Unit is required"),
  source: z.string().optional(),
  status: z.enum(JOB_PART_STATUSES),
  quantityRequested: z.preprocess((v) => Number(v) || 0, z.number().min(0.01, "Qty must be > 0")),
  quantityUsed: z.preprocess((v) => (v === "" ? 0 : Number(v)), z.number().min(0)),
  unitCost: z.preprocess((v) => Number(v) || 0, z.number().min(0, "Cost cannot be negative")),
  unitSellPrice: z.preprocess((v) => (v === "" ? 0 : Number(v)), z.number().min(0)),
  notes: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const DEFAULTS: FormValues = {
  partName: "",
  partNo: "",
  unit: "ชิ้น",
  source: "คลังสินค้าหลัก",
  status: "requested",
  quantityRequested: 1,
  quantityUsed: 0,
  unitCost: 0,
  unitSellPrice: 0,
  notes: "",
};

export function JobPartDrawer({
  open,
  onOpenChange,
  projectId,
  workOrderId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  workOrderId?: string;
}) {
  const { lang, t } = useLanguage();
  const createPart = useCreateJobPart(projectId);
  const [formError, setFormError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [selectedCatalogItem, setSelectedCatalogItem] = useState<WarehouseCatalogItem | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const qtyInputRef = useRef<HTMLInputElement | null>(null);

  const { register, handleSubmit, reset, setValue, watch, control, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULTS,
  });

  const watchQty = watch("quantityRequested");
  const watchUnitCost = watch("unitCost");
  const watchUnit = watch("unit");
  const watchPartName = watch("partName");

  const totalCalculatedCost = useMemo(() => {
    const q = Number(watchQty) || 0;
    const c = Number(watchUnitCost) || 0;
    return q * c;
  }, [watchQty, watchUnitCost]);

  // Filter catalog items in real-time by search query
  const filteredCatalogItems = useMemo(() => {
    if (!searchQuery.trim()) return WAREHOUSE_CATALOG_ITEMS;
    const q = searchQuery.toLowerCase().trim();
    return WAREHOUSE_CATALOG_ITEMS.filter((item) =>
      item.partNameTh.toLowerCase().includes(q) ||
      item.partNameEn.toLowerCase().includes(q) ||
      item.partNo.toLowerCase().includes(q) ||
      item.categoryTh.toLowerCase().includes(q) ||
      item.categoryEn.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  // Click outside listener to close dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (open) {
      setFormError(null);
      reset(DEFAULTS);
      setSearchQuery("");
      setSelectedCatalogItem(null);
      setIsDropdownOpen(false);
    }
  }, [open, reset]);

  // Handle selecting an item from the warehouse catalog
  const handleSelectCatalogItem = (item: WarehouseCatalogItem) => {
    setSelectedCatalogItem(item);
    const chosenName = lang === "th" ? item.partNameTh : item.partNameEn;
    setSearchQuery(chosenName);
    setValue("partName", chosenName, { shouldDirty: true, shouldValidate: true });
    setValue("partNo", item.partNo, { shouldDirty: true });
    setValue("unit", item.unit, { shouldDirty: true });
    setValue("source", item.source, { shouldDirty: true });
    setValue("unitCost", item.unitCost, { shouldDirty: true });
    setValue("unitSellPrice", item.unitSellPrice, { shouldDirty: true });
    setIsDropdownOpen(false);

    toast.success(
      lang === "th"
        ? `เลือก: ${item.partNameTh} — ดึงข้อมูลราคาและคลังอัตโนมัติแล้ว`
        : `Selected: ${item.partNameEn} — auto-filled warehouse details`
    );

    // Auto-focus the quantity input for smooth UX
    setTimeout(() => {
      if (qtyInputRef.current) {
        qtyInputRef.current.focus();
        qtyInputRef.current.select();
      }
    }, 100);
  };

  const handleCustomPartInput = (val: string) => {
    setSearchQuery(val);
    setValue("partName", val, { shouldDirty: true, shouldValidate: true });
    if (selectedCatalogItem && val !== (lang === "th" ? selectedCatalogItem.partNameTh : selectedCatalogItem.partNameEn)) {
      setSelectedCatalogItem(null);
    }
  };

  const onSubmit = async (values: FormValues) => {
    setFormError(null);
    try {
      await createPart.mutateAsync({
        projectId,
        workOrderId: workOrderId ?? undefined,
        ...values,
      });
      toast.success(lang === "th" ? `ขอเบิกอะไหล่ "${values.partName}" เรียบร้อย` : "Job part saved");
      onOpenChange(false);
    } catch {
      toast.error(lang === "th" ? "ไม่สามารถบันทึกรายการอะไหล่ได้" : "Failed to save job part");
    }
  };

  const { ref: qtyFieldRef, ...qtyRest } = register("quantityRequested");

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={lang === "th" ? "📦 ขอเบิกพัสดุและอะไหล่จากคลัง" : t.drawers.newJobPart}
      subtitle={
        lang === "th"
          ? "เลือกรายการจากแคตตาล็อกคลังสินค้า หรือพิมพ์ค้นหาเพื่อเติมข้อมูลอัตโนมัติ"
          : "Search or pick from warehouse catalog to auto-fill details"
      }
      width="580px"
      dirty={formState.isDirty}
      footer={({ requestClose }) => (
        <div className="flex w-full items-center justify-between">
          <div className="text-[12px] text-ink-muted">
            <span>{lang === "th" ? "มูลค่ารวม:" : "Total Cost:"} </span>
            <strong className="text-accent font-mono text-[14px]">
              ฿{totalCalculatedCost.toLocaleString()}
            </strong>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={requestClose} disabled={createPart.isPending}>
              {t.common.cancel}
            </Button>
            <Button
              variant="primary"
              onClick={handleSubmit(onSubmit)}
              disabled={createPart.isPending}
              className="bg-accent text-white hover:bg-accent/90"
            >
              {createPart.isPending ? t.common.saving : (lang === "th" ? "ยืนยันขอเบิก" : t.common.save)}
            </Button>
          </div>
        </div>
      )}
    >
      <form className="space-y-4 py-1" onSubmit={handleSubmit(onSubmit)}>
        <FormAlert message={formError} />

        {/* ============================================================== */}
        {/* SEARCHABLE DROPDOWN COMBOBOX: WAREHOUSE CATALOG                 */}
        {/* ============================================================== */}
        <div ref={dropdownRef} className="relative space-y-1.5">
          <label className="block font-label text-[13px] font-medium tracking-[0.01em] text-ink">
            {lang === "th" ? "ค้นหา / เลือกรายการอะไหล่ในคลังสินค้า" : "Search or Select from Warehouse Catalog"}
            <span className="text-danger"> *</span>
          </label>

          <div className="relative">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-ink-faint">
              <Search className="h-4 w-4" />
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                handleCustomPartInput(e.target.value);
                setIsDropdownOpen(true);
              }}
              onFocus={() => setIsDropdownOpen(true)}
              placeholder={
                lang === "th"
                  ? "พิมพ์ชื่ออะไหล่, รหัส Part No. หรือคลิกเพื่อดูรายการในคลัง..."
                  : "Type part name, Part No. or click to browse catalog..."
              }
              className={cn(
                "w-full h-10 rounded-(--radius-md) border border-line-strong bg-surface pl-9 pr-16 text-sm text-ink outline-none transition",
                "focus:border-accent focus:ring-2 focus:ring-accent/20",
                selectedCatalogItem && "border-emerald-500/60 bg-emerald-500/5 font-medium"
              )}
            />

            <div className="absolute inset-y-0 right-0 flex items-center pr-2 gap-1">
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedCatalogItem(null);
                    setValue("partName", "");
                    setValue("partNo", "");
                    setValue("unitCost", 0);
                    setValue("unitSellPrice", 0);
                  }}
                  className="rounded p-1 text-ink-faint hover:text-ink cursor-pointer"
                  title="Clear"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsDropdownOpen((prev) => !prev)}
                className="rounded p-1 text-ink-muted hover:text-ink hover:bg-chrome cursor-pointer"
                title="Toggle dropdown"
              >
                <ChevronDown className={cn("h-4 w-4 transition-transform", isDropdownOpen && "rotate-180")} />
              </button>
            </div>
          </div>

          {/* Floating Dropdown Menu */}
          {isDropdownOpen && (
            <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-72 overflow-y-auto rounded-(--radius-md) border border-line bg-surface p-1 shadow-xl animate-in fade-in zoom-in-95 duration-150">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold text-ink-muted uppercase tracking-wider border-b border-line/60 flex items-center justify-between">
                <span>{lang === "th" ? "รายการอะไหล่ในคลังสินค้าพร้อมจ่าย" : "Available Warehouse Inventory"}</span>
                <span className="text-[10px] font-mono text-accent">
                  {filteredCatalogItems.length} {lang === "th" ? "รายการ" : "items"}
                </span>
              </div>

              {filteredCatalogItems.length > 0 ? (
                <div className="py-1 divide-y divide-line/40">
                  {filteredCatalogItems.map((item) => {
                    const isSelected = selectedCatalogItem?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectCatalogItem(item)}
                        className={cn(
                          "w-full text-left p-2.5 rounded transition cursor-pointer flex flex-col gap-1",
                          isSelected
                            ? "bg-accent-tint/60 text-accent"
                            : "hover:bg-chrome text-ink"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[13px] leading-tight">
                            {lang === "th" ? item.partNameTh : item.partNameEn}
                          </span>
                          <span className="shrink-0 font-mono text-[12px] font-bold text-accent">
                            ฿{item.unitCost.toLocaleString()}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-ink-muted flex-wrap">
                          <span className="font-mono bg-chrome px-1.5 py-0.5 rounded border border-line text-ink-faint">
                            #{item.partNo}
                          </span>
                          <span>•</span>
                          <span>{lang === "th" ? item.categoryTh : item.categoryEn}</span>
                          <span>•</span>
                          <span className="text-emerald-600 font-medium">
                            {lang === "th" ? `มีในคลัง ${item.inStock} ${item.unit}` : `${item.inStock} ${item.unit} in stock`}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 text-center text-[12px] text-ink-muted">
                  <p>{lang === "th" ? `ไม่พบ "${searchQuery}" ในแคตตาล็อกคลังสินค้า` : `No item matching "${searchQuery}"`}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setValue("partName", searchQuery, { shouldDirty: true, shouldValidate: true });
                      setIsDropdownOpen(false);
                      toast.info(lang === "th" ? "ใช้อะไหล่สั่งทำพิเศษ/จัดซื้อด่วน" : "Using custom item");
                    }}
                    className="mt-2 text-accent font-semibold hover:underline cursor-pointer"
                  >
                    + {lang === "th" ? `ใช้อะไหล่นี้เป็นรายการจัดซื้อด่วน/สั่งพิเศษ` : `Use "${searchQuery}" as custom part`}
                  </button>
                </div>
              )}
            </div>
          )}

          {formState.errors.partName && (
            <p className="text-xs font-medium text-danger">{formState.errors.partName.message}</p>
          )}
        </div>

        {/* Selected Catalog Item Badge Banner */}
        {selectedCatalogItem && (
          <div className="rounded-(--radius-md) border border-emerald-500/30 bg-emerald-500/10 p-3 text-[12px] space-y-1 animate-in fade-in duration-200">
            <div className="flex items-center justify-between text-emerald-800 dark:text-emerald-200 font-semibold">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>{lang === "th" ? "ดึงข้อมูลจากคลังสินค้าอัตโนมัติแล้ว ✓" : "Loaded from Warehouse Catalog ✓"}</span>
              </span>
              <span className="font-mono text-[11px] bg-emerald-500/20 px-2 py-0.5 rounded text-emerald-700 dark:text-emerald-300">
                {lang === "th" ? `สต็อกคงเหลือ: ${selectedCatalogItem.inStock} ${selectedCatalogItem.unit}` : `In Stock: ${selectedCatalogItem.inStock}`}
              </span>
            </div>
            <p className="text-emerald-700 dark:text-emerald-300 text-[11.5px] leading-relaxed">
              {lang === "th"
                ? `รหัส ${selectedCatalogItem.partNo} · คลัง: ${selectedCatalogItem.source} · ต้นทุน ฿${selectedCatalogItem.unitCost.toLocaleString()} / ${selectedCatalogItem.unit} (ระบุจำนวนเบิกด้านล่างได้ทันที)`
                : `Part #${selectedCatalogItem.partNo} · Unit Cost ฿${selectedCatalogItem.unitCost.toLocaleString()}`}
            </p>
          </div>
        )}

        {/* Quantity Requested & Calculated Live Cost */}
        <div className="rounded-(--radius-md) border border-accent/20 bg-accent-tint/20 p-3.5 space-y-3">
          <div className="grid grid-cols-2 gap-3 items-end">
            <Field label={lang === "th" ? "จำนวนที่ต้องการขอเบิก *" : "Quantity Requested *"} required error={formState.errors.quantityRequested?.message}>
              <div className="relative">
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  className="w-full h-10 rounded-(--radius-md) border border-accent bg-surface px-3 text-base font-bold text-ink outline-none transition focus:ring-2 focus:ring-accent"
                  ref={(e) => {
                    qtyFieldRef(e);
                    qtyInputRef.current = e;
                  }}
                  {...qtyRest}
                />
                <span className="absolute right-3 top-2.5 font-medium text-[12px] text-ink-muted">
                  {watchUnit || "ชิ้น"}
                </span>
              </div>
            </Field>

            <Field label={lang === "th" ? "จำนวนที่ใช้งานจริง" : "Actual Quantity Used"}>
              <Input
                type="number"
                step="0.5"
                min="0"
                placeholder="0"
                className="h-10 text-sm font-semibold"
                {...register("quantityUsed")}
              />
            </Field>
          </div>

          <div className="flex items-center justify-between border-t border-accent/20 pt-2 text-[12px]">
            <span className="text-ink-muted">
              {lang === "th" ? "คำนวณมูลค่าเบิกรวม (จำนวน × ราคา):" : "Calculated Requisition Cost:"}
            </span>
            <span className="font-mono text-[14px] font-bold text-accent">
              ฿{totalCalculatedCost.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Auto-filled details (View & Edit if customized) */}
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-2 gap-3">
            <Field label={t.drawers.partNo}>
              <Input placeholder="เช่น SEAL-SKF-450" {...register("partNo")} />
            </Field>

            <Field label={t.drawers.unit} required error={formState.errors.unit?.message}>
              <Controller
                control={control}
                name="unit"
                render={({ field }) => (
                  <Select value={field.value ?? "ชิ้น"} onValueChange={field.onChange}>
                    {JOB_PART_UNITS.map((u) => (
                      <SelectOption key={u.value} value={u.value}>
                        {u[lang]}
                      </SelectOption>
                    ))}
                  </Select>
                )}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label={lang === "th" ? "ราคาต้นทุน / หน่วย (฿)" : "Unit Cost (฿)"} required error={formState.errors.unitCost?.message}>
              <Input type="number" step="10" {...register("unitCost")} />
            </Field>

            <Field label={lang === "th" ? "ราคาคิดลูกค้า / หน่วย (฿)" : "Customer Sell Price (฿)"}>
              <Input type="number" step="10" {...register("unitSellPrice")} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label={t.drawers.source}>
              <Controller
                control={control}
                name="source"
                render={({ field }) => (
                  <Select value={field.value ?? "คลังสินค้าหลัก"} onValueChange={field.onChange}>
                    {JOB_PART_SOURCES.map((s) => (
                      <SelectOption key={s.value} value={s.value}>
                        {s[lang]}
                      </SelectOption>
                    ))}
                  </Select>
                )}
              />
            </Field>

            <Field label={t.common.status}>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    {JOB_PART_STATUSES.map((st) => (
                      <SelectOption key={st} value={st}>
                        {lang === "th" ? JOB_PART_STATUS_LABELS[st].th : st}
                      </SelectOption>
                    ))}
                  </Select>
                )}
              />
            </Field>
          </div>

          <Field label={t.common.notes}>
            <Textarea
              rows={2}
              placeholder={lang === "th" ? "ระบุตำแหน่งที่ติดตั้งบนเรือ หรือเหตุผลการเปลี่ยน เช่น เปลี่ยนตามวาระ Overhaul" : "Installation position or notes"}
              {...register("notes")}
            />
          </Field>
        </div>
      </form>
    </Drawer>
  );
}
