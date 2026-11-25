import { useEffect, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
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
  unit: "ชิ้น (Pcs)",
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

  const { register, handleSubmit, reset, control, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULTS,
  });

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
      width="460px"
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

        <Field label={t.drawers.partName} required error={formState.errors.partName?.message}>
          <Input placeholder={lang === "th" ? "เช่น กรองน้ำมันเครื่อง, โอริงซีลเพลา" : "e.g. Oil Filter, Shaft Seal"} autoFocus {...register("partName")} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t.drawers.partNo}>
            <Input placeholder="เช่น FLT-VLV-471" {...register("partNo")} />
          </Field>
          <Field label={t.drawers.unit} required error={formState.errors.unit?.message}>
            <Input placeholder={lang === "th" ? "ชิ้น, ชุด, ลิตร, เมตร" : "Pcs, Set, Liters"} {...register("unit")} />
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
          <Field label={t.drawers.source}>
            <Controller
              control={control}
              name="source"
              render={({ field }) => (
                <Select value={field.value ?? "คลังสินค้าหลัก"} onValueChange={field.onChange}>
                  <SelectOption value="คลังสินค้าหลัก">{lang === "th" ? "คลังสินค้าหลัก" : "Main Warehouse"}</SelectOption>
                  <SelectOption value="จัดซื้อด่วน">{lang === "th" ? "จัดซื้อด่วน" : "Urgent Purchase"}</SelectOption>
                  <SelectOption value="ลูกค้าจัดหา">{lang === "th" ? "ลูกค้าจัดหา" : "Customer Supplied"}</SelectOption>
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
