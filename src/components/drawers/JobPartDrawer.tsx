import { useEffect, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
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
  COMMON_JOB_PART_PRESETS,
} from "@/api/job-parts.ts";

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

  const { register, handleSubmit, reset, setValue, control, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULTS,
  });

  const applyPreset = (preset: (typeof COMMON_JOB_PART_PRESETS)[number]) => {
    setValue("partName", lang === "th" ? preset.partNameTh : preset.partNameEn, { shouldDirty: true });
    setValue("partNo", preset.partNo, { shouldDirty: true });
    setValue("unit", preset.unit, { shouldDirty: true });
    setValue("unitCost", preset.unitCost, { shouldDirty: true });
    setValue("unitSellPrice", Math.round(preset.unitCost * 1.25), { shouldDirty: true });
    setValue("source", preset.source, { shouldDirty: true });
  };

  useEffect(() => {
    if (open) {
      setFormError(null);
      reset(DEFAULTS);
    }
  }, [open, reset]);

  const onSubmit = async (values: FormValues) => {
    setFormError(null);
    try {
      await createPart.mutateAsync({
        projectId,
        workOrderId: workOrderId ?? undefined,
        ...values,
      });
      toast.success(lang === "th" ? "บันทึกรายการอะไหล่เรียบร้อย" : "Job part saved");
      onOpenChange(false);
    } catch {
      toast.error(lang === "th" ? "ไม่สามารถบันทึกรายการอะไหล่ได้" : "Failed to save job part");
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={t.drawers.newJobPart}
      subtitle={lang === "th" ? "บันทึกอะไหล่ที่ต้องการเบิกใช้งานสำหรับโครงการนี้" : "Record parts or materials requested for this project"}
      width="520px"
      dirty={formState.isDirty}
      footer={({ requestClose }) => (
        <>
          <Button variant="ghost" onClick={requestClose} disabled={createPart.isPending}>
            {t.common.cancel}
          </Button>
          <Button variant="primary" onClick={handleSubmit(onSubmit)} disabled={createPart.isPending}>
            {createPart.isPending ? t.common.saving : t.common.save}
          </Button>
        </>
      )}
    >
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
        <FormAlert message={formError} />

        {/* Quick Common Parts Presets */}
        <div className="space-y-1 rounded-(--radius-md) border border-accent/20 bg-accent-tint/30 p-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            <span>{lang === "th" ? "อะไหล่ยอดนิยมที่ใช้บ่อย (คลิกเลือกข้อมูลทันที):" : "Common Marine Parts (Click to auto-fill):"}</span>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {COMMON_JOB_PART_PRESETS.map((preset) => (
              <button
                key={preset.partNo}
                type="button"
                onClick={() => applyPreset(preset)}
                className="rounded border border-line bg-surface px-2 py-1 text-[11px] text-ink transition hover:border-accent hover:bg-accent-tint cursor-pointer"
              >
                + {lang === "th" ? preset.partNameTh.split(" (")[0] : preset.partNameEn}
              </button>
            ))}
          </div>
        </div>

        <Field label={t.drawers.partName} required error={formState.errors.partName?.message}>
          <Input placeholder={lang === "th" ? "เช่น กรองน้ำมันเครื่อง, โอริงซีลเพลา" : "e.g. Oil Filter, Shaft Seal"} autoFocus {...register("partName")} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t.drawers.partNo}>
            <Input placeholder="เช่น FLT-CAT-1R0716" {...register("partNo")} />
          </Field>

          {/* Unit as Dropdown */}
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
          <Field label={t.drawers.qtyReq} required error={formState.errors.quantityRequested?.message}>
            <Input type="number" step="0.5" {...register("quantityRequested")} />
          </Field>
          <Field label={t.drawers.qtyUsed}>
            <Input type="number" step="0.5" {...register("quantityUsed")} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t.drawers.unitCost} required error={formState.errors.unitCost?.message}>
            <Input type="number" step="50" {...register("unitCost")} />
          </Field>
          <Field label={t.drawers.unitSell}>
            <Input type="number" step="50" {...register("unitSellPrice")} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {/* Source as Dropdown */}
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
          <Textarea rows={2} placeholder={lang === "th" ? "เช่น ตำแหน่งที่ติดตั้ง หรือสาเหตุการเปลี่ยน" : "Notes or installation position"} {...register("notes")} />
        </Field>
      </form>
    </Drawer>
  );
}
