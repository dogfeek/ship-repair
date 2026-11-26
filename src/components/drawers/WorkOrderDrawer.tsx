import { useEffect, useState, useMemo } from "react";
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
import { Checkbox } from "@/components/ui/Checkbox.tsx";
import { ChevronDown, Check, User, Wrench, Sparkles } from "lucide-react";
import { applyServerFieldErrors } from "@/lib/form-errors.ts";
import {
  useCreateProjectWorkOrder,
  useUpdateProjectWorkOrder,
  WORK_ORDER_PRIORITIES,
  WORK_ORDER_STATUSES,
  JOB_SYSTEMS,
  JOB_SYSTEM_LABELS,
  WORK_NATURES,
  WORK_NATURE_LABELS,
  type ProjectWorkOrder,
  type JobSystem,
  type WorkNature,
} from "@/api/project-work-orders.ts";
import { useWorkTypes } from "@/api/work-types.ts";
import { useLanguage } from "@/contexts/language.tsx";
import { ApiError } from "@/api/client.ts";
import { cn } from "@/lib/utils.ts";

const NO_TYPE = "__none__";
const NO_SYSTEM = "__none__";
const NO_NATURE = "__none__";

const baseSchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  description: z.string().optional(),
  workTypeId: z.string(),
  jobSystem: z.string().optional(),
  workNature: z.string().optional(),
  priority: z.enum(WORK_ORDER_PRIORITIES),
  status: z.enum(WORK_ORDER_STATUSES),
  scheduleStart: z.string().min(1, "Schedule start date is required"),
  scheduleEnd: z.string().min(1, "Schedule end date is required"),
  estimatedHours: z.preprocess(
    (v) => (v === "" || v === undefined ? undefined : Number(v)),
    z.number().min(0, "Hours cannot be negative").optional(),
  ),
  estimatedCost: z.preprocess(
    (v) => (v === "" || v === undefined ? undefined : Number(v)),
    z.number().min(0, "Cost cannot be negative").optional(),
  ),
  billable: z.boolean(),
  notes: z.string().optional(),
  technicianIds: z.array(z.string()),
});

const schema = baseSchema.refine(
  (data) => {
    if (data.scheduleStart && data.scheduleEnd) {
      return data.scheduleStart <= data.scheduleEnd;
    }
    return true;
  },
  {
    message: "Schedule end date must be on or after start date",
    path: ["scheduleEnd"],
  },
);
type FormValues = z.infer<typeof schema>;

const DEFAULTS: FormValues = {
  title: "",
  description: "",
  workTypeId: NO_TYPE,
  jobSystem: NO_SYSTEM,
  workNature: NO_NATURE,
  priority: "medium",
  status: "open",
  scheduleStart: "",
  scheduleEnd: "",
  estimatedHours: undefined,
  estimatedCost: undefined,
  billable: true,
  notes: "",
  technicianIds: [],
};

export function WorkOrderDrawer({
  open,
  onOpenChange,
  projectId,
  workOrder,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  workOrder?: ProjectWorkOrder | null;
}) {
  const { lang, t } = useLanguage();
  const { data: workTypes } = useWorkTypes();
  const createWorkOrder = useCreateProjectWorkOrder(projectId);
  const updateWorkOrder = useUpdateProjectWorkOrder(projectId, workOrder?.id ?? "");
  const isEditing = !!workOrder;

  const [formError, setFormError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const { register, handleSubmit, reset, control, setError, watch, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULTS,
  });

  const watchScheduleStart = watch("scheduleStart");
  const watchScheduleEnd = watch("scheduleEnd");

  const durationDays = useMemo(() => {
    if (!watchScheduleStart || !watchScheduleEnd) return null;
    const s = new Date(watchScheduleStart).getTime();
    const e = new Date(watchScheduleEnd).getTime();
    if (isNaN(s) || isNaN(e) || e < s) return null;
    return Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
  }, [watchScheduleStart, watchScheduleEnd]);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setShowAdvanced(false); // Reset to clean mode every time it opens
    reset(
      workOrder
        ? {
            title: workOrder.title,
            description: workOrder.description ?? "",
            workTypeId: workOrder.workTypeId ?? NO_TYPE,
            jobSystem: (workOrder.jobSystem as string) ?? NO_SYSTEM,
            workNature: (workOrder.workNature as string) ?? NO_NATURE,
            priority: workOrder.priority,
            status: workOrder.status,
            scheduleStart: workOrder.scheduleStart,
            scheduleEnd: workOrder.scheduleEnd,
            estimatedHours: workOrder.estimatedHours ? Number(workOrder.estimatedHours) : undefined,
            estimatedCost: workOrder.estimatedCost ? Number(workOrder.estimatedCost) : undefined,
            billable: workOrder.billable,
            notes: workOrder.notes ?? "",
            technicianIds: workOrder.technicians.map((tech) => tech.id),
          }
        : DEFAULTS,
    );
  }, [open, workOrder, reset]);

  const isPending = createWorkOrder.isPending || updateWorkOrder.isPending;

  const onSubmit = async (values: FormValues) => {
    const payload = {
      ...values,
      assignedTo: values.technicianIds?.[0] || null,
      workTypeId: values.workTypeId === NO_TYPE ? undefined : values.workTypeId,
      jobSystem: values.jobSystem === NO_SYSTEM || !values.jobSystem ? undefined : (values.jobSystem as JobSystem),
      workNature: values.workNature === NO_NATURE || !values.workNature ? undefined : (values.workNature as WorkNature),
    };
    setFormError(null);
    try {
      if (isEditing) {
        await updateWorkOrder.mutateAsync(payload);
        toast.success(lang === "th" ? "บันทึกการแก้ไขเรียบร้อยแล้ว" : "Work order updated");
      } else {
        await createWorkOrder.mutateAsync(payload);
        toast.success(lang === "th" ? "สร้างใบสั่งงานเรียบร้อยแล้ว" : "Work order created");
      }
      onOpenChange(false);
    } catch (err) {
      const serverMessages = applyServerFieldErrors(err, Object.keys(baseSchema.shape), setError);
      if (serverMessages) {
        setFormError(serverMessages.join("; "));
      } else {
        toast.error(err instanceof ApiError ? err.message : "Something went wrong");
      }
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={
        isEditing
          ? (lang === "th" ? `✏️ แก้ไขงาน: ${workOrder!.number}` : `✏️ Edit Work Order: ${workOrder!.number}`)
          : (lang === "th" ? "➕ สร้างใบสั่งงานใหม่" : t.drawers.newWorkOrder)
      }
      subtitle={
        isEditing
          ? (lang === "th" ? "แก้ไขเฉพาะส่วนที่ต้องการ แล้วกดบันทึกได้ทันที" : "Update the fields you need, then save.")
          : (lang === "th" ? "กรอกชื่องานและกำหนดวันทำงานเพื่อเปิดงาน" : "Enter title and schedule to start.")
      }
      width="680px"
      dirty={formState.isDirty}
      footer={({ requestClose }) => (
        <div className="flex w-full items-center justify-between">
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="flex items-center gap-1.5 text-[13px] font-medium text-accent hover:text-accent/80 transition-colors py-1 cursor-pointer select-none"
          >
            <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", showAdvanced && "rotate-180")} />
            <span>
              {showAdvanced
                ? (lang === "th" ? "ซ่อนข้อมูลเพิ่มเติม" : "Hide Details")
                : (lang === "th" ? "ข้อมูลเพิ่มเติม (ระบบเรือ, ต้นทุน, โน้ต)" : "More Options (System, Cost, Notes)")}
            </span>
          </button>

          <div className="flex items-center gap-2.5 ml-auto">
            <Button variant="ghost" onClick={requestClose} disabled={isPending} className="text-[13px] h-9.5 px-4">
              {t.common.cancel}
            </Button>
            <Button
              variant="primary"
              onClick={handleSubmit(onSubmit)}
              disabled={isPending}
              className="gap-2 bg-accent text-white hover:bg-accent/90 text-[13px] font-semibold h-9.5 px-5 shadow-sm"
            >
              <Check className="h-4 w-4" />
              <span>{isPending ? t.common.saving : isEditing ? (lang === "th" ? "บันทึก" : "Save") : (lang === "th" ? "สร้างงาน" : t.common.new)}</span>
            </Button>
          </div>
        </div>
      )}
    >
      <form className="space-y-4.5" onSubmit={handleSubmit(onSubmit)}>
        <FormAlert message={formError} />

        {/* ============================================================== */}
        {/* 1. ส่วนหลักที่ต้องใช้บ่อย (90% ของการแก้ไข)                     */}
        {/* ============================================================== */}

        {/* Field 1: ชื่องาน */}
        <Field label={lang === "th" ? "ชื่องานซ่อม (Title)" : t.projectDetail.orders.orderTitle} required error={formState.errors.title?.message}>
          <Input
            autoFocus
            placeholder={lang === "th" ? "เช่น ถอดประกอบและเปลี่ยนซีลเพลาใบจักร" : "e.g. Overhaul Propeller Shaft Seal"}
            className="text-[14px] font-medium h-10"
            {...register("title")}
          />
        </Field>

        {/* Field 2 & 3: สถานะ และ ระดับความสำคัญ (แถวเดียวจบ) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field label={lang === "th" ? "สถานะการทำงาน" : t.common.status}>
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  {WORK_ORDER_STATUSES.map((s) => (
                    <SelectOption key={s} value={s}>
                      {s.replace(/_/g, " ")}
                    </SelectOption>
                  ))}
                </Select>
              )}
            />
          </Field>

          <Field label={lang === "th" ? "ระดับความสำคัญ" : t.common.priority}>
            <Controller
              control={control}
              name="priority"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  {WORK_ORDER_PRIORITIES.map((p) => (
                    <SelectOption key={p} value={p}>
                      {p}
                    </SelectOption>
                  ))}
                </Select>
              )}
            />
          </Field>
        </div>

        {/* Field 4 & 5: วันที่เริ่ม และ วันเสร็จ (แถวเดียวจบ พร้อมบอกจำนวนวัน) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field label={lang === "th" ? "วันเริ่มงาน" : t.drawers.scheduleStart} required error={formState.errors.scheduleStart?.message}>
            <Input type="date" className="h-10 text-[13px]" {...register("scheduleStart")} />
          </Field>

          <Field
            label={
              durationDays !== null
                ? `${lang === "th" ? "วันเสร็จงาน" : t.drawers.scheduleEnd} (${lang === "th" ? `รวม ${durationDays} วัน` : `${durationDays} days`})`
                : (lang === "th" ? "วันเสร็จงาน" : t.drawers.scheduleEnd)
            }
            required
            error={formState.errors.scheduleEnd?.message}
          >
            <Input type="date" className="h-10 text-[13px]" {...register("scheduleEnd")} />
          </Field>
        </div>

        {/* ช่างผู้รับผิดชอบ (แสดงสั้นๆ แบบเรียบง่าย ไม่เกะกะ) */}
        {isEditing && workOrder?.technicians && workOrder.technicians.length > 0 && (
          <div className="flex items-center gap-2 pt-1 text-[12px] text-ink-muted">
            <User className="h-3.5 w-3.5 text-accent" />
            <span>{lang === "th" ? "ช่างผู้รับผิดชอบ:" : "Assigned:"}</span>
            <span className="font-semibold text-ink">
              {workOrder.technicians.map((t) => t.name).join(", ")}
            </span>
          </div>
        )}

        {/* ============================================================== */}
        {/* 2. ส่วนเพิ่มเติม (พับเก็บได้ - คนที่ต้องการแก้ลึกค่อยเปิด)     */}
        {/* ============================================================== */}
        {showAdvanced && (
          <div className="mt-4 pt-4 border-t border-line/80 space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
            {/* รายละเอียดเพิ่มเติม */}
            <Field label={lang === "th" ? "รายละเอียดคำสั่งงาน (Description)" : "Detailed Description"}>
              <Textarea
                rows={2}
                placeholder={lang === "th" ? "ระบุขั้นตอนทางเทคนิค หรือข้อควรระวังหน้างาน..." : "Technical requirements or safety instructions..."}
                className="text-[13px] leading-relaxed"
                {...register("description")}
              />
            </Field>

            {/* ระบบเรือ และ ลักษณะงาน */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label={lang === "th" ? "ระบบเรือ (Vessel System)" : t.drawers.jobSystem}>
                <Controller
                  control={control}
                  name="jobSystem"
                  render={({ field }) => (
                    <Select value={field.value ?? NO_SYSTEM} onValueChange={field.onChange} placeholder={t.drawers.selectJobSystem}>
                      <SelectOption value={NO_SYSTEM}>{lang === "th" ? "— ไม่ระบุ —" : "None"}</SelectOption>
                      {JOB_SYSTEMS.map((sys) => (
                        <SelectOption key={sys} value={sys}>
                          {JOB_SYSTEM_LABELS[sys][lang]}
                        </SelectOption>
                      ))}
                    </Select>
                  )}
                />
              </Field>

              <Field label={lang === "th" ? "ลักษณะงาน (Nature of Work)" : t.drawers.workNature}>
                <Controller
                  control={control}
                  name="workNature"
                  render={({ field }) => (
                    <Select value={field.value ?? NO_NATURE} onValueChange={field.onChange} placeholder={t.drawers.selectWorkNature}>
                      <SelectOption value={NO_NATURE}>{lang === "th" ? "— ไม่ระบุ —" : "None"}</SelectOption>
                      {WORK_NATURES.map((wn) => (
                        <SelectOption key={wn} value={wn}>
                          {WORK_NATURE_LABELS[wn][lang]}
                        </SelectOption>
                      ))}
                    </Select>
                  )}
                />
              </Field>
            </div>

            {/* ประเภทงานช่าง */}
            <Field label={lang === "th" ? "หมวดหมู่งานช่าง (Work Type)" : t.drawers.workType}>
              <Controller
                control={control}
                name="workTypeId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange} placeholder={t.common.none}>
                    <SelectOption value={NO_TYPE}>{lang === "th" ? "— ไม่ระบุ —" : "None"}</SelectOption>
                    {(workTypes ?? []).map((wt) => (
                      <SelectOption key={wt.id} value={wt.id}>
                        {wt.name}
                      </SelectOption>
                    ))}
                  </Select>
                )}
              />
            </Field>

            {/* ชั่วโมงงาน & งบประมาณ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label={lang === "th" ? "ชั่วโมงงานประเมิน (ชม.)" : t.drawers.estHours}>
                <Input
                  type="number"
                  step="0.5"
                  placeholder="เช่น 12"
                  className="h-10 text-[13px]"
                  {...register("estimatedHours")}
                />
              </Field>

              <Field label={lang === "th" ? "งบประมาณประเมิน (฿)" : t.drawers.estCost}>
                <Input
                  type="number"
                  step="100"
                  placeholder="เช่น 15000"
                  className="h-10 text-[13px]"
                  {...register("estimatedCost")}
                />
              </Field>
            </div>

            {/* Checkbox: คิดค่าบริการ */}
            <Controller
              control={control}
              name="billable"
              render={({ field }) => (
                <label className="flex items-center gap-2.5 text-[13px] font-medium text-ink cursor-pointer pt-1">
                  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  <span>{lang === "th" ? "คิดค่าบริการกับลูกค้า (Billable)" : t.drawers.billable}</span>
                </label>
              )}
            />

            {/* บันทึกเพิ่มเติม */}
            <Field label={lang === "th" ? "บันทึกช่วยจำ (Notes)" : t.common.notes}>
              <Textarea rows={2} placeholder={lang === "th" ? "บันทึกข้อความภายใน..." : "Internal remarks..."} {...register("notes")} />
            </Field>
          </div>
        )}
      </form>
    </Drawer>
  );
}
