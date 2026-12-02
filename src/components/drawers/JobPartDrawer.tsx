import { useEffect, useState, useMemo, useRef } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  Search,
  ChevronDown,
  X,
  CheckCircle2,
  AlertTriangle,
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
  useInventoryStockCatalog,
  useJobPartWarehouses,
  JOB_PART_STATUSES,
  JOB_PART_UNITS,
  JOB_PART_SOURCES,
  type LiveCatalogItem,
} from "@/api/job-parts.ts";
import { cn } from "@/lib/utils.ts";

const schema = z.object({
  partName: z.string().trim().min(1, "Part name is required"),
  partNo: z.string().optional(),
  unit: z.string().min(1, "Unit is required"),
  source: z.enum(["planned", "additional"]),
  status: z.enum(JOB_PART_STATUSES),
  quantityRequested: z.preprocess((v) => Number(v) || 0, z.number().min(0.01, "Qty must be > 0")),
  unitCost: z.preprocess((v) => Number(v) || 0, z.number().min(0, "Cost cannot be negative")),
  unitSellPrice: z.preprocess((v) => (v === "" ? 0 : Number(v)), z.number().min(0)),
  notes: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;
const EMPTY_CATALOG_ITEMS: LiveCatalogItem[] = [];

const DEFAULTS: FormValues = {
  partName: "",
  partNo: "",
  unit: "ชิ้น",
  source: "additional",
  status: "requested",
  quantityRequested: 1,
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
  const {
    data: catalogData,
    isLoading: isCatalogLoading,
    isError: isCatalogError,
    refetch: refetchCatalog,
  } = useInventoryStockCatalog();
  const catalogItems = isCatalogError ? EMPTY_CATALOG_ITEMS : catalogData ?? EMPTY_CATALOG_ITEMS;
  const { data: warehouses = [] } = useJobPartWarehouses();
  const [formError, setFormError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [selectedCatalogItem, setSelectedCatalogItem] = useState<LiveCatalogItem | null>(null);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>("");
  const dropdownRef = useRef<HTMLDivElement>(null);
  const qtyInputRef = useRef<HTMLInputElement | null>(null);
  const isInitializedRef = useRef(false);

  const { register, handleSubmit, reset, setValue, watch, control, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULTS,
  });

  const watchQty = watch("quantityRequested");
  const watchUnitCost = watch("unitCost");
  const watchUnitSellPrice = watch("unitSellPrice");
  const watchUnit = watch("unit");
  const watchPartNo = watch("partNo");

  const activeCatalogItem = useMemo(() => {
    if (isCatalogError) return null;
    if (selectedCatalogItem) return selectedCatalogItem;
    if (!watchPartNo) return null;
    return catalogItems.find((item) => item.partNo === watchPartNo) ?? null;
  }, [isCatalogError, selectedCatalogItem, watchPartNo, catalogItems]);

  const unitOptions = useMemo(() => {
    const base: { value: string; th: string; en: string }[] = [...JOB_PART_UNITS];
    const extraUnits = [selectedCatalogItem?.unit, watchUnit].filter(
      (u): u is string => Boolean(u && !base.some((b) => b.value === u)),
    );
    for (const u of Array.from(new Set(extraUnits))) {
      base.push({ value: u, th: u, en: u });
    }
    return base;
  }, [selectedCatalogItem?.unit, watchUnit]);

  const maxAvailableStock = activeCatalogItem ? Math.max(0, activeCatalogItem.available) : null;
  const isOutOfStock = maxAvailableStock !== null && maxAvailableStock <= 0;
  const isOverStock = maxAvailableStock !== null && Number(watchQty) > maxAvailableStock;

  const totalCalculatedCost = useMemo(() => {
    const q = Number(watchQty) || 0;
    const c = Number(watchUnitCost) || 0;
    return q * c;
  }, [watchQty, watchUnitCost]);

  // Filter live DB catalog items in real-time by search query
  const filteredCatalogItems = useMemo(() => {
    if (!searchQuery.trim()) return catalogItems;
    const q = searchQuery.toLowerCase().trim();
    return catalogItems.filter(
      (item) =>
        item.partName.toLowerCase().includes(q) ||
        item.partNo.toLowerCase().includes(q),
    );
  }, [searchQuery, catalogItems]);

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
    if (!open) {
      isInitializedRef.current = false;
      return;
    }
    if (isInitializedRef.current) return;
    isInitializedRef.current = true;
    setFormError(null);
    reset(DEFAULTS);
    setSearchQuery("");
    setSelectedCatalogItem(null);
    setSelectedWarehouseId(warehouses[0]?.id ?? "");
    setIsDropdownOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reset]);

  useEffect(() => {
    if (open && !selectedWarehouseId && warehouses.length > 0) {
      setSelectedWarehouseId(warehouses[0].id);
    }
  }, [open, selectedWarehouseId, warehouses]);

  // Handle selecting an item from the live warehouse catalog
  const handleSelectCatalogItem = (item: LiveCatalogItem) => {
    const remaining = Math.max(0, item.available);
    setSelectedCatalogItem(item);
    setSearchQuery(item.partName);
    setValue("partName", item.partName, { shouldDirty: true, shouldValidate: true });
    setValue("partNo", item.partNo, { shouldDirty: true });
    setValue("unit", item.unit, { shouldDirty: true, shouldValidate: true });
    setValue("unitCost", item.unitCost, { shouldDirty: true, shouldValidate: true });
    setValue("unitSellPrice", item.unitSellPrice, { shouldDirty: true, shouldValidate: true });
    if (remaining > 0 && Number(watchQty) > remaining) {
      setValue("quantityRequested", Math.min(Number(watchQty) || 1, remaining), { shouldDirty: true });
    }
    setIsDropdownOpen(false);

    toast.success(
      lang === "th"
        ? `เลือก: ${item.partName} — ดึงยอดคงเหลือจาก DB (${remaining} ${item.unit})`
        : `Selected: ${item.partName} — ${remaining} ${item.unit} available in DB`,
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
    if (selectedCatalogItem && val !== selectedCatalogItem.partName) {
      setSelectedCatalogItem(null);
      setValue("partNo", "", { shouldDirty: true });
      setValue("unitCost", 0, { shouldDirty: true, shouldValidate: true });
      setValue("unitSellPrice", 0, { shouldDirty: true, shouldValidate: true });
    }
  };

  const onSubmit = async (values: FormValues) => {
    if (createPart.isPending) return;
    setFormError(null);
    if (isCatalogError && selectedCatalogItem) {
      setFormError(
        lang === "th"
          ? "ตรวจสอบสต็อกของรายการที่เลือกไม่ได้ กรุณาล้างรายการแล้วเพิ่มเป็นรายการสั่งพิเศษ หรือโหลดข้อมูลคลังใหม่"
          : "Stock for the selected catalog item could not be verified. Clear it to use a custom item, or reload the catalog.",
      );
      return;
    }
    if (maxAvailableStock !== null && values.quantityRequested > maxAvailableStock) {
      const msg =
        lang === "th"
          ? `ไม่สามารถขอเบิกเกินสต็อกในคลังได้ (คงเหลือ ${maxAvailableStock} ${values.unit})`
          : `Requested quantity exceeds available warehouse stock (${maxAvailableStock} ${values.unit} left)`;
      setFormError(msg);
      toast.error(msg);
      return;
    }
    try {
      const effectiveSellPrice =
        values.unitSellPrice > 0 ? values.unitSellPrice : values.unitCost > 0 ? values.unitCost : 0;
      await createPart.mutateAsync({
        projectId,
        workOrderId: workOrderId ?? undefined,
        itemId: activeCatalogItem?.id,
        warehouseId: selectedWarehouseId || undefined,
        ...values,
        unitSellPrice: effectiveSellPrice,
      });
      toast.success(lang === "th" ? `ขอเบิกอะไหล่ "${values.partName}" เรียบร้อย` : "Job part saved");
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      toast.error(msg || (lang === "th" ? "ไม่สามารถบันทึกรายการอะไหล่ได้" : "Failed to save job part"));
    }
  };

  const { ref: qtyFieldRef, ...qtyRest } = register("quantityRequested");

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={lang === "th" ? "ขอเบิกพัสดุและอะไหล่จากคลัง" : t.drawers.newJobPart}
      subtitle={
        lang === "th"
          ? "เลือกรายการจากคลังสินค้าเพื่อดึงยอดคงเหลือ หรือกรอกรายการสั่งซื้อใหม่"
          : "Search warehouse catalog to auto-fill stock & pricing, or enter a custom item"
      }
      width="600px"
      dirty={formState.isDirty}
      footer={({ requestClose }) => (
        <div className="flex w-full items-center justify-between">
          <div className="text-[12.5px] text-ink-muted">
            <span>{lang === "th" ? "มูลค่ารวม:" : "Total Cost:"} </span>
            <strong className="text-accent font-mono text-[14.5px]">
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
              disabled={createPart.isPending || isOverStock || isOutOfStock}
            >
              {createPart.isPending ? t.common.saving : (lang === "th" ? "ยืนยันขอเบิก" : t.common.save)}
            </Button>
          </div>
        </div>
      )}
    >
      <form className="space-y-4 py-1" onSubmit={handleSubmit(onSubmit)}>
        <FormAlert message={formError} />
        {isCatalogError && (
          <div role="alert" className="flex flex-col gap-2 rounded-(--radius-md) border border-amber-200 bg-amber-50 px-3.5 py-3 text-[12.5px] text-amber-950 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {lang === "th"
                ? "โหลดข้อมูลสินค้าและยอดคงเหลือจากคลังไม่สำเร็จ จึงยังยืนยันสต็อกไม่ได้"
                : "Could not load inventory items and balances, so stock cannot be verified."}
            </span>
            <Button type="button" size="sm" variant="secondary" onClick={() => void refetchCatalog()}>
              {lang === "th" ? "ลองอีกครั้ง" : "Try again"}
            </Button>
          </div>
        )}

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

              {isCatalogLoading ? (
                <div className="p-4 text-center text-[12px] text-ink-muted">
                  {lang === "th" ? "กำลังโหลดข้อมูลสต็อกจาก DB..." : "Loading live stock from DB..."}
                </div>
              ) : filteredCatalogItems.length > 0 ? (
                <div className="py-1 divide-y divide-line/40">
                  {filteredCatalogItems.map((item) => {
                    const isSelected = selectedCatalogItem?.id === item.id;
                    const remaining = Math.max(0, item.available);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectCatalogItem(item)}
                        className={cn(
                          "w-full text-left p-2.5 rounded transition cursor-pointer flex flex-col gap-1",
                          isSelected
                            ? "bg-teal-50 text-teal-900"
                            : "hover:bg-chrome text-ink"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[13px] leading-tight">{item.partName}</span>
                          <span className="shrink-0 font-mono text-[12px] font-bold text-teal-800">
                            ฿{item.unitCost.toLocaleString()}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-ink-muted flex-wrap">
                          {item.partNo && (
                            <span className="font-mono bg-chrome px-1.5 py-0.5 rounded border border-line text-ink-muted">
                              #{item.partNo}
                            </span>
                          )}
                          {item.brandName && (
                            <span className="bg-chrome px-1.5 py-0.5 rounded border border-line text-ink">
                              {item.brandName}
                            </span>
                          )}
                          {item.categoryName && (
                            <span className="text-ink-faint">{item.categoryName}</span>
                          )}
                          <span className={remaining > 0 ? "text-emerald-700 font-semibold" : "text-rose-700 font-semibold"}>
                            {remaining > 0
                              ? (lang === "th" ? `คงเหลือในคลัง ${remaining} ${item.unit}` : `${remaining} ${item.unit} available`)
                              : (lang === "th" ? "หมดสต็อก (0)" : "Out of stock (0)")}
                          </span>
                          {item.reserved > 0 && (
                            <span className="text-[10.5px] text-amber-700">
                              ({lang === "th" ? `จองแล้ว ${item.reserved}` : `${item.reserved} reserved`})
                            </span>
                          )}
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
          <div
            className={cn(
              "rounded-(--radius-md) border p-3 text-[12px] space-y-1 animate-in fade-in duration-200",
              isOutOfStock
                ? "border-rose-500/40 bg-rose-500/10"
                : "border-emerald-500/30 bg-emerald-500/10",
            )}
          >
            <div
              className={cn(
                "flex items-center justify-between font-semibold",
                isOutOfStock ? "text-rose-800 dark:text-rose-200" : "text-emerald-800 dark:text-emerald-200",
              )}
            >
              <span className="flex items-center gap-1.5">
                {isOutOfStock ? (
                  <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                )}
                <span>{lang === "th" ? "ดึงข้อมูลจากคลังสินค้าอัตโนมัติแล้ว ✓" : "Loaded from Warehouse Catalog ✓"}</span>
              </span>
              <span
                className={cn(
                  "font-mono text-[11px] px-2 py-0.5 rounded",
                  isOutOfStock
                    ? "bg-rose-500/20 text-rose-700"
                    : "bg-emerald-500/20 text-emerald-700",
                )}
              >
                {lang === "th"
                  ? `สต็อกคงเหลือ: ${maxAvailableStock ?? selectedCatalogItem.available} ${selectedCatalogItem.unit}`
                  : `Available: ${maxAvailableStock ?? selectedCatalogItem.available} ${selectedCatalogItem.unit}`}
              </span>
            </div>
            <p
              className={cn(
                "text-[11.5px] leading-relaxed",
                isOutOfStock ? "text-rose-700" : "text-emerald-700",
              )}
            >
              {lang === "th"
                ? `รหัส ${selectedCatalogItem.partNo || "—"}${selectedCatalogItem.partCode ? ` (${selectedCatalogItem.partCode})` : ""}${selectedCatalogItem.brandName ? ` · ยี่ห้อ ${selectedCatalogItem.brandName}` : ""}${selectedCatalogItem.categoryName ? ` · หมวด ${selectedCatalogItem.categoryName}` : ""} · ยอดรวมในคลัง ${selectedCatalogItem.balance} ${selectedCatalogItem.unit} · ราคา ฿${selectedCatalogItem.unitCost.toLocaleString()} / ${selectedCatalogItem.unit}${selectedCatalogItem.returnPolicy ? ` · นโยบายคืน: ${selectedCatalogItem.returnPolicy}` : ""}`
                : `Stock #${selectedCatalogItem.partNo || "—"}${selectedCatalogItem.partCode ? ` (${selectedCatalogItem.partCode})` : ""}${selectedCatalogItem.brandName ? ` · ${selectedCatalogItem.brandName}` : ""}${selectedCatalogItem.categoryName ? ` · ${selectedCatalogItem.categoryName}` : ""} · Total ${selectedCatalogItem.balance} ${selectedCatalogItem.unit} · Unit Price ฿${selectedCatalogItem.unitCost.toLocaleString()}${selectedCatalogItem.returnPolicy ? ` · Return: ${selectedCatalogItem.returnPolicy}` : ""}`}
            </p>
          </div>
        )}

        {warehouses.length > 0 && (
          <Field label={lang === "th" ? "คลังสินค้าที่เบิก (Warehouse)" : "Warehouse"}>
            <Select value={selectedWarehouseId} onValueChange={setSelectedWarehouseId}>
              {warehouses.map((w) => (
                <SelectOption key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </SelectOption>
              ))}
            </Select>
          </Field>
        )}

        {/* Row 1: Quantity + Unit + Part No */}
        <div className="border-t border-line/70 pt-4 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field
              label={lang === "th" ? "จำนวนที่ขอเบิก" : "Quantity Requested"}
              required
              error={formState.errors.quantityRequested?.message}
            >
              <div className="relative">
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max={maxAvailableStock !== null && maxAvailableStock > 0 ? maxAvailableStock : undefined}
                  className={cn(
                    "w-full h-10 rounded-lg border bg-surface px-3.5 pr-14 text-[14px] font-semibold text-ink outline-none transition-colors focus:ring-2",
                    isOverStock || isOutOfStock
                      ? "border-danger focus:ring-danger/30 text-danger"
                      : "border-line-strong focus:border-accent focus:ring-focus-ring/30",
                  )}
                  ref={(e) => {
                    qtyFieldRef(e);
                    qtyInputRef.current = e;
                  }}
                  {...qtyRest}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] font-medium text-ink-muted">
                  {JOB_PART_UNITS.find((u) => u.value === watchUnit)?.[lang] ?? (watchUnit || "Pcs")}
                </span>
              </div>
            </Field>

            <Field label={t.drawers.unit} required error={formState.errors.unit?.message}>
              <Controller
                control={control}
                name="unit"
                render={({ field }) => (
                  <Select
                    value={field.value ?? "ชิ้น"}
                    onValueChange={field.onChange}
                    disabled={Boolean(activeCatalogItem)}
                  >
                    {unitOptions.map((u) => (
                      <SelectOption key={u.value} value={u.value}>
                        {u[lang]}
                      </SelectOption>
                    ))}
                  </Select>
                )}
              />
            </Field>

            <Field label={t.drawers.partNo}>
              <Input
                placeholder={lang === "th" ? "เช่น SEAL-SKF-450" : "e.g. SEAL-SKF-450"}
                {...register("partNo")}
              />
            </Field>
          </div>

          {(isOverStock || isOutOfStock) && maxAvailableStock !== null && (
            <div className="flex items-center gap-2 rounded-lg border border-danger/30 bg-danger-tint px-3 py-2 text-[12px] font-medium text-danger">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {isOutOfStock
                  ? (lang === "th"
                      ? "สินค้าหมดสต็อกในคลัง ไม่สามารถขอเบิกเพิ่มได้"
                      : "This item is out of stock in the warehouse")
                  : (lang === "th"
                      ? `จำนวนที่ขอเกินสต็อกในคลัง (คงเหลือสูงสุด ${maxAvailableStock})`
                      : `Requested quantity exceeds available stock (max ${maxAvailableStock})`)}
              </span>
            </div>
          )}

          {/* Row 2: Unit Cost + Sell Price + Source */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label={lang === "th" ? "ต้นทุน / หน่วย (฿)" : "Unit Cost (฿)"} required error={formState.errors.unitCost?.message}>
              <Input type="number" min="0" step="10" {...register("unitCost")} />
            </Field>

            <Field label={lang === "th" ? "ราคาขาย / หน่วย (฿)" : "Sell Price (฿)"} error={formState.errors.unitSellPrice?.message}>
              <Input type="number" min="0" step="10" {...register("unitSellPrice")} />
            </Field>

            <Field label={lang === "th" ? "ประเภทการเบิก" : t.drawers.source}>
              <Controller
                control={control}
                name="source"
                render={({ field }) => (
                  <Select value={field.value ?? "additional"} onValueChange={field.onChange}>
                    {JOB_PART_SOURCES.map((s) => (
                      <SelectOption key={s.value} value={s.value}>
                        {s[lang]}
                      </SelectOption>
                    ))}
                  </Select>
                )}
              />
            </Field>
          </div>

          {Number(watchUnitSellPrice) > 0 && Number(watchUnitSellPrice) < Number(watchUnitCost) && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-300/70 bg-amber-50 px-3 py-2 text-[12px] font-medium text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                {lang === "th"
                  ? "หมายเหตุ: ราคาขายต่อหน่วยต่ำกว่าต้นทุนต่อหน่วย"
                  : "Heads up: Sell price per unit is lower than unit cost."}
              </span>
            </div>
          )}

          {/* Row 3: Notes */}
          <Field label={t.common.notes}>
            <Textarea
              rows={2}
              placeholder={lang === "th" ? "ระบุตำแหน่งที่ติดตั้งหรือหมายเหตุ..." : "Installation position or notes..."}
              {...register("notes")}
            />
          </Field>
        </div>
      </form>
    </Drawer>
  );
}
