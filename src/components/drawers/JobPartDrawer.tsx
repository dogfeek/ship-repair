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
import {
  useCreateJobPart,
  JOB_PART_STATUSES,
  JOB_PART_STATUS_LABELS,
  type JobPartStatus,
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
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
}) {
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
        ...values,
      });
      toast.success("บันทึกรายการอะไหล่เรียบร้อย");
      onOpenChange(false);
    } catch {
      toast.error("ไม่สามารถบันทึกรายการอะไหล่ได้");
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title="เพิ่มรายการอะไหล่ / อุปกรณ์"
      subtitle="บันทึกอะไหล่ที่ต้องการเบิกใช้งานสำหรับโครงการนี้"
      width="460px"
      dirty={formState.isDirty}
      footer={({ requestClose }) => (
        <>
          <Button variant="ghost" onClick={requestClose} disabled={createPart.isPending}>
            ยกเลิก
          </Button>
          <Button variant="primary" onClick={handleSubmit(onSubmit)} disabled={createPart.isPending}>
            {createPart.isPending ? "กำลังบันทึก…" : "บันทึกอะไหล่"}
          </Button>
        </>
      )}
    >
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
        <FormAlert message={formError} />

        <Field label="ชื่ออะไหล่ / วัสดุอุปกรณ์" required error={formState.errors.partName?.message}>
          <Input placeholder="เช่น กรองน้ำมันเครื่อง, โอริงซีลเพลา" autoFocus {...register("partName")} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="รหัสอะไหล่ (Part No.)">
            <Input placeholder="เช่น FLT-VLV-471" {...register("partNo")} />
          </Field>
          <Field label="หน่วยนับ (Unit)" required error={formState.errors.unit?.message}>
            <Input placeholder="ชิ้น, ชุด, ลิตร, เมตร" {...register("unit")} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="จำนวนที่ขอเบิก" required error={formState.errors.quantityRequested?.message}>
            <Input type="number" step="0.5" {...register("quantityRequested")} />
          </Field>
          <Field label="จำนวนใช้งานจริง">
            <Input type="number" step="0.5" {...register("quantityUsed")} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="ราคาต้นทุน / หน่วย (฿)" required error={formState.errors.unitCost?.message}>
            <Input type="number" step="50" {...register("unitCost")} />
          </Field>
          <Field label="ราคาขายลูกค้า / หน่วย (฿)">
            <Input type="number" step="50" {...register("unitSellPrice")} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="แหล่งที่มา">
            <Controller
              control={control}
              name="source"
              render={({ field }) => (
                <Select value={field.value ?? "คลังสินค้าหลัก"} onValueChange={field.onChange}>
                  <SelectOption value="คลังสินค้าหลัก">คลังสินค้าหลัก (Main Warehouse)</SelectOption>
                  <SelectOption value="จัดซื้อด่วน">จัดซื้อด่วน (Urgent Purchase)</SelectOption>
                  <SelectOption value="ลูกค้าจัดหา">ลูกค้าจัดหา (Customer Supplied)</SelectOption>
                </Select>
              )}
            />
          </Field>

          <Field label="สถานะ">
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  {JOB_PART_STATUSES.map((st) => (
                    <SelectOption key={st} value={st}>
                      {JOB_PART_STATUS_LABELS[st].th}
                    </SelectOption>
                  ))}
                </Select>
              )}
            />
          </Field>
        </div>

        <Field label="หมายเหตุ">
          <Textarea rows={2} placeholder="เช่น ตำแหน่งที่ติดตั้ง หรือสาเหตุการเปลี่ยน" {...register("notes")} />
        </Field>
      </form>
    </Drawer>
  );
}
