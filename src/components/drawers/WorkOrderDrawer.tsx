import { useEffect, useState, useMemo, useRef } from "react";
import { useForm, Controller, type FieldErrors } from "react-hook-form";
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
import { Check } from "lucide-react";
import { applyServerFieldErrors } from "@/lib/form-errors.ts";
import {
  useCreateProjectWorkOrder,
  useUpdateProjectWorkOrder,
  WORK_ORDER_PRIORITIES,
  WORK_ORDER_STATUSES,
  type ProjectWorkOrder,
} from "@/api/project-work-orders.ts";
import { useWorkTypes } from "@/api/work-types.ts";
import { StatusTag, PriorityTag } from "@/components/ui/Tag.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { ApiError } from "@/api/client.ts";
import { cn } from "@/lib/utils.ts";

const NO_TYPE = "__none__";

const baseSchema = z.object({
  title: z.string().trim().min(1, "Title is required (กรุณากรอกชื่องานซ่อม)"),
  description: z.string().optional(),
  workTypeId: z.string().refine((val) => val && val !== NO_TYPE, {
    message: "กรุณาเลือกประเภทงานซ่อม (Work Type is required)",
  }),
  priority: z.enum(WORK_ORDER_PRIORITIES),
  status: z.enum(WORK_ORDER_STATUSES),
  scheduleStart: z.string().min(1, "กรุณาระบุวันเริ่มต้นตามแผน (Start date is required)"),
  scheduleEnd: z.string().min(1, "กรุณาระบุวันสิ้นสุดตามแผน (End date is required)"),
  estimatedHours: z.preprocess(
    (v) => (v === "" || v === undefined ? undefined : Number(v)),
    z.number({ invalid_type_error: "Hours must be a valid number" }).finite("Hours must be a valid number").min(0, "Hours cannot be negative").optional(),
  ),
  estimatedCost: z.preprocess(
    (v) => (v === "" || v === undefined ? undefined : Number(v)),
    z.number({ invalid_type_error: "Cost must be a valid number" }).finite("Cost must be a valid number").min(0, "Cost cannot be negative").optional(),
  ),
  billable: z.boolean(),
  notes: z.string().optional(),
});

const schema = baseSchema.refine(
  (data) => {
    if (data.scheduleStart && data.scheduleEnd) {
      return data.scheduleStart <= data.scheduleEnd;
    }
    return true;
  },
  {
    message: "วันสิ้นสุดต้องอยู่หลังจากหรือตรงกับวันเริ่มต้น (End date must be on or after start date)",
    path: ["scheduleEnd"],
  },
);
type FormValues = z.infer<typeof schema>;

const DEFAULTS: FormValues = {
  title: "",
  description: "",
  workTypeId: NO_TYPE,
  priority: "medium",
  status: "open",
  scheduleStart: "",
  scheduleEnd: "",
  estimatedHours: undefined,
  estimatedCost: undefined,
  billable: true,
  notes: "",
};

const toDateInputString = (val?: string | null): string => {
  if (!val) return "";
  if (val.includes("T")) return val.split("T")[0];
  return val.slice(0, 10);
};

const getTodayString = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function WorkOrderDrawer({
  open,
  onOpenChange,
  projectId,
  workOrder,
  projectStartDate,
  projectEndDate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  workOrder?: ProjectWorkOrder | null;
  projectStartDate?: string | null;
  projectEndDate?: string | null;
}) {
  const minProjectDate = toDateInputString(projectStartDate);
  const maxProjectDate = toDateInputString(projectEndDate);
  const { lang, t } = useLanguage();
  const { data: workTypes } = useWorkTypes();
  const createWorkOrder = useCreateProjectWorkOrder(projectId);
  const updateWorkOrder = useUpdateProjectWorkOrder(projectId, workOrder?.id ?? "");
  const isEditing = !!workOrder;
  const initializedKeyRef = useRef<string | null>(null);

  const [formError, setFormError] = useState<string | null>(null);

  const { register, handleSubmit, reset, control, setError, setValue, watch, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULTS,
  });

  const watchScheduleStart = watch("scheduleStart");
  const watchScheduleEnd = watch("scheduleEnd");
  const watchWorkTypeId = watch("workTypeId");

  const durationDays = useMemo(() => {
    if (!watchScheduleStart || !watchScheduleEnd) return null;
    const s = new Date(watchScheduleStart).getTime();
    const e = new Date(watchScheduleEnd).getTime();
    if (isNaN(s) || isNaN(e) || e < s) return null;
    return Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
  }, [watchScheduleStart, watchScheduleEnd]);

  useEffect(() => {
    if (!open) {
      initializedKeyRef.current = null;
      return;
    }
    const key = workOrder?.id ?? "__new__";
    if (initializedKeyRef.current === key) return;
    initializedKeyRef.current = key;

    setFormError(null);
    const rawToday = getTodayString();
    let clampedToday = rawToday;
    if (minProjectDate && clampedToday < minProjectDate) clampedToday = minProjectDate;
    if (maxProjectDate && clampedToday > maxProjectDate) clampedToday = maxProjectDate;
    const start = toDateInputString(workOrder?.scheduleStart) || clampedToday;
    const end = toDateInputString(workOrder?.scheduleEnd) || start;
    const defaultWorkTypeId = workTypes && workTypes.length > 0 ? workTypes[0].id : NO_TYPE;

    reset(
      workOrder
        ? {
            title: workOrder.title ?? "",
            description: workOrder.description ?? "",
            workTypeId: workOrder.workTypeId || defaultWorkTypeId,
            priority: workOrder.priority || "medium",
            status: workOrder.status || "open",
            scheduleStart: start,
            scheduleEnd: end,
            estimatedHours:
              workOrder.estimatedHours !== null &&
              workOrder.estimatedHours !== undefined &&
              String(workOrder.estimatedHours) !== ""
                ? Number(workOrder.estimatedHours)
                : undefined,
            estimatedCost:
              workOrder.estimatedCost !== null &&
              workOrder.estimatedCost !== undefined &&
              String(workOrder.estimatedCost) !== ""
                ? Number(workOrder.estimatedCost)
                : undefined,
            billable: workOrder.billable ?? true,
            notes: workOrder.notes ?? "",
          }
        : {
            ...DEFAULTS,
            workTypeId: defaultWorkTypeId,
            scheduleStart: clampedToday,
            scheduleEnd: clampedToday,
          },
    );
  }, [open, workOrder, workTypes, minProjectDate, maxProjectDate, reset]);

  useEffect(() => {
    if (open && !isEditing && workTypes && workTypes.length > 0 && watchWorkTypeId === NO_TYPE) {
      setValue("workTypeId", workTypes[0].id);
    }
  }, [open, isEditing, workTypes, watchWorkTypeId, setValue]);

  const isPending = createWorkOrder.isPending || updateWorkOrder.isPending;

  const onInvalid = (errors: FieldErrors<FormValues>) => {
    const errorList = Object.entries(errors)
      .map(([field, err]) => err?.message)
      .filter(Boolean);
    const firstMsg = errorList[0] || (lang === "th" ? "กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน" : "Please check required fields");
    toast.error(String(firstMsg));
    setFormError(errorList.map((m) => String(m)).join("; "));
  };

  const onSubmit = async (values: FormValues) => {
    if (isPending) return;
    setFormError(null);
    if (minProjectDate && values.scheduleStart < minProjectDate) {
      const msg = lang === "th"
        ? `วันเริ่มงานต้องไม่ก่อนวันเริ่มโครงการ (${minProjectDate})`
        : `Start date cannot be earlier than project start (${minProjectDate})`;
      setError("scheduleStart", { message: msg });
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (maxProjectDate && values.scheduleStart > maxProjectDate) {
      const msg = lang === "th"
        ? `วันเริ่มงานต้องไม่เกินวันสิ้นสุดโครงการ (${maxProjectDate})`
        : `Start date cannot exceed project end (${maxProjectDate})`;
      setError("scheduleStart", { message: msg });
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (minProjectDate && values.scheduleEnd < minProjectDate) {
      const msg = lang === "th"
        ? `วันสิ้นสุดงานต้องไม่ก่อนวันเริ่มโครงการ (${minProjectDate})`
        : `End date cannot be earlier than project start (${minProjectDate})`;
      setError("scheduleEnd", { message: msg });
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (maxProjectDate && values.scheduleEnd > maxProjectDate) {
      const msg = lang === "th"
        ? `วันสิ้นสุดงานต้องไม่เกินระยะเวลาโครงการ (${maxProjectDate})`
        : `End date cannot exceed project end (${maxProjectDate})`;
      setError("scheduleEnd", { message: msg });
      setFormError(msg);
      toast.error(msg);
      return;
    }

    const payload = {
      ...values,
      workTypeId: values.workTypeId === NO_TYPE ? undefined : values.workTypeId,
    };
    setFormError(null);
    try {
      if (isEditing && workOrder) {
        await updateWorkOrder.mutateAsync({
          ...payload,
          id: workOrder.id,
          estimatedHours: values.estimatedHours ?? null,
          estimatedCost: values.estimatedCost ?? null,
        });
        toast.success(lang === "th" ? "บันทึกการแก้ไขใบสั่งงานสำเร็จ" : "Work order updated successfully");
      } else {
        await createWorkOrder.mutateAsync(payload);
        toast.success(lang === "th" ? "สร้างใบสั่งงานใหม่สำเร็จ" : "Work order created successfully");
      }
      onOpenChange(false);
    } catch (err) {
      const serverMessages = applyServerFieldErrors(err, Object.keys(baseSchema.shape), setError);
      if (serverMessages) {
        setFormError(serverMessages.join("; "));
      } else {
        toast.error(err instanceof ApiError ? err.message : (lang === "th" ? "เกิดข้อผิดพลาดในการบันทึกใบสั่งงาน" : "Failed to save work order"));
      }
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={
        isEditing
          ? (lang === "th" ? `แก้ไขใบสั่งงาน: ${workOrder!.number}` : `Edit Work Order: ${workOrder!.number}`)
          : (lang === "th" ? "สร้างใบสั่งงานใหม่" : t.drawers.newWorkOrder)
      }
      subtitle={
        isEditing
          ? (lang === "th" ? "แก้ไขขอบเขตงาน กำหนดการ และต้นทุน" : "Update scope, schedule, and cost.")
          : (lang === "th" ? "เลขที่ใบสั่งงานจะถูกสร้างอัตโนมัติ" : "Work order number is generated automatically.")
      }
      width="720px"
      dirty={formState.isDirty}
      footer={({ requestClose }) => (
        <div className="flex w-full items-center justify-end gap-2.5">
          <Button variant="ghost" onClick={requestClose} disabled={isPending} className="text-[13px] h-9 px-4">
            {t.common.cancel}
          </Button>
          <Button
            variant="primary"
            onClick={handleSubmit(onSubmit, onInvalid)}
            disabled={isPending}
            className="gap-2 bg-accent text-accent-ink hover:bg-accent-hover text-[13px] font-semibold h-9 px-5 shadow-xs"
          >
            <Check className="h-4 w-4" />
            <span>
              {isPending
                ? t.common.saving
                : isEditing
                  ? lang === "th"
                    ? "บันทึกการแก้ไข"
                    : "Save Changes"
                  : lang === "th"
                    ? "สร้างใบสั่งงาน"
                    : t.common.new}
            </span>
          </Button>
        </div>
      )}
    >
      <form noValidate className="space-y-4" onSubmit={handleSubmit(onSubmit, onInvalid)}>
        <FormAlert message={formError} />

        {/* Row 1: Title + Work Type */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
          <div className="sm:col-span-7">
            <Field label={t.projectDetail.orders.orderTitle} required error={formState.errors.title?.message}>
              <Input
                autoFocus
                placeholder={lang === "th" ? "เช่น ถอดประกอบและเปลี่ยนชุดซีลเพลาใบจักร..." : "e.g. Overhaul Propeller Shaft Seal Kit..."}
                className="font-medium text-[13.5px]"
                {...register("title")}
              />
            </Field>
          </div>

          <div className="sm:col-span-5">
            <Field label={t.drawers.workType} required error={formState.errors.workTypeId?.message}>
              <Controller
                control={control}
                name="workTypeId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange} placeholder={t.common.none}>
                    <SelectOption value={NO_TYPE}>{t.common.none}</SelectOption>
                    {(workTypes ?? []).map((wt) => (
                      <SelectOption key={wt.id} value={wt.id}>
                        {wt.name}
                      </SelectOption>
                    ))}
                  </Select>
                )}
              />
            </Field>
          </div>
        </div>

        {/* Row 2: Description */}
        <Field label={lang === "th" ? "รายละเอียดงาน (Description)" : "Description"}>
          <Textarea
            rows={2}
            placeholder={lang === "th" ? "ระบุขั้นตอนหรือข้อกำหนดทางเทคนิค..." : "Technical requirements or safety notes..."}
            className="text-[13px]"
            {...register("description")}
          />
        </Field>

        {/* Row 3: Status, Priority & Schedule Timeline */}
        <div className="border-t border-line/70 pt-4 space-y-3">
          {(minProjectDate || maxProjectDate || durationDays !== null) && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
              {(minProjectDate || maxProjectDate) ? (
                <span className="font-mono text-ink-muted">
                  {lang === "th" ? "ช่วงเวลาโครงการ: " : "Project Window: "}
                  <strong className="text-ink">{minProjectDate || "—"} → {maxProjectDate || "—"}</strong>
                </span>
              ) : (
                <span />
              )}
              {durationDays !== null && (
                <span className="rounded bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 border border-emerald-200">
                  {lang === "th" ? `รวม ${durationDays} วัน` : durationDays === 1 ? "1 Day" : `${durationDays} Days`}
                </span>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label={t.common.status}>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    {WORK_ORDER_STATUSES.map((s) => (
                      <SelectOption key={s} value={s}>
                        <StatusTag value={s} />
                      </SelectOption>
                    ))}
                  </Select>
                )}
              />
            </Field>

            <Field label={t.common.priority}>
              <Controller
                control={control}
                name="priority"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    {WORK_ORDER_PRIORITIES.map((p) => (
                      <SelectOption key={p} value={p}>
                        <PriorityTag value={p} />
                      </SelectOption>
                    ))}
                  </Select>
                )}
              />
            </Field>

            <Field label={t.drawers.scheduleStart} required error={formState.errors.scheduleStart?.message}>
              <Input
                type="date"
                min={minProjectDate || undefined}
                max={maxProjectDate || undefined}
                {...register("scheduleStart")}
              />
            </Field>

            <Field label={t.drawers.scheduleEnd} required error={formState.errors.scheduleEnd?.message}>
              <Input
                type="date"
                min={watchScheduleStart || minProjectDate || undefined}
                max={maxProjectDate || undefined}
                {...register("scheduleEnd")}
              />
            </Field>
          </div>
        </div>

        {/* Row 4: Hours, Cost & Billable */}
        <div className="border-t border-line/70 pt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <Field label={t.drawers.estHours} error={formState.errors.estimatedHours?.message}>
            <Input type="number" min={0} step="0.5" placeholder="e.g. 12" {...register("estimatedHours")} />
          </Field>

          <Field label={t.drawers.estCost} error={formState.errors.estimatedCost?.message}>
            <Input type="number" min={0} step="100" placeholder="e.g. 15000" {...register("estimatedCost")} />
          </Field>

          <Controller
            control={control}
            name="billable"
            render={({ field }) => (
              <label
                className={cn(
                  "flex h-9.5 items-center gap-2.5 rounded-(--radius-md) border px-3 cursor-pointer transition-colors",
                  field.value
                    ? "border-teal-300 bg-teal-50/70"
                    : "border-line bg-chrome/40 hover:bg-chrome/70",
                )}
              >
                <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                <span className="text-[12.5px] font-semibold text-ink truncate">
                  {lang === "th" ? "คิดค่าบริการ (Billable)" : "Billable"}
                </span>
              </label>
            )}
          />
        </div>

        {/* Row 5: Notes */}
        <Field label={t.common.notes}>
          <Input
            placeholder={lang === "th" ? "หมายเหตุเพิ่มเติม (ถ้ามี)..." : "Internal yard remarks (optional)..."}
            {...register("notes")}
          />
        </Field>
      </form>
    </Drawer>
  );
}
