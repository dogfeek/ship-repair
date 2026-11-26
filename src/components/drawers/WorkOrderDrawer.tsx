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
import { Checkbox } from "@/components/ui/Checkbox.tsx";
import { User, Wrench } from "lucide-react";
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
  progress: z.preprocess(
    (v) => (v === "" || v === undefined ? 0 : Number(v)),
    z.number().min(0, "Min 0%").max(100, "Max 100%").optional(),
  ),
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
  progress: 0,
  estimatedHours: undefined,
  estimatedCost: undefined,
  billable: false,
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

  const { register, handleSubmit, reset, control, setError, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULTS,
  });

  useEffect(() => {
    if (!open) return;
    setFormError(null);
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
            progress: workOrder.progress ?? 0,
            estimatedHours: workOrder.estimatedHours ? Number(workOrder.estimatedHours) : undefined,
            estimatedCost: workOrder.estimatedCost ? Number(workOrder.estimatedCost) : undefined,
            billable: workOrder.billable,
            notes: workOrder.notes ?? "",
            technicianIds: workOrder.technicians.map((t) => t.id),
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
        toast.success("Work order updated");
      } else {
        await createWorkOrder.mutateAsync(payload);
        toast.success("Work order created");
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
      title={isEditing ? workOrder!.number : t.drawers.newWorkOrder}
      subtitle={isEditing ? "The number is assigned by the system." : "A number will be assigned automatically."}
      width="460px"
      dirty={formState.isDirty}
      footer={({ requestClose }) => (
        <>
          <Button variant="ghost" onClick={requestClose} disabled={isPending}>
            {t.common.cancel}
          </Button>
          <Button variant="primary" onClick={handleSubmit(onSubmit)} disabled={isPending}>
            {isPending ? t.common.saving : isEditing ? t.common.save : t.common.new}
          </Button>
        </>
      )}
    >
      <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
        <FormAlert message={formError} />
        <Field label={t.projectDetail.orders.orderTitle} required error={formState.errors.title?.message}>
          <Input autoFocus {...register("title")} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t.drawers.workType}>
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

          <Field label={t.drawers.jobSystem}>
            <Controller
              control={control}
              name="jobSystem"
              render={({ field }) => (
                <Select value={field.value ?? NO_SYSTEM} onValueChange={field.onChange} placeholder={t.drawers.selectJobSystem}>
                  <SelectOption value={NO_SYSTEM}>{t.drawers.selectJobSystem}</SelectOption>
                  {JOB_SYSTEMS.map((sys) => (
                    <SelectOption key={sys} value={sys}>
                      {JOB_SYSTEM_LABELS[sys][lang]}
                    </SelectOption>
                  ))}
                </Select>
              )}
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t.drawers.workNature}>
            <Controller
              control={control}
              name="workNature"
              render={({ field }) => (
                <Select value={field.value ?? NO_NATURE} onValueChange={field.onChange} placeholder={t.drawers.selectWorkNature}>
                  <SelectOption value={NO_NATURE}>{t.drawers.selectWorkNature}</SelectOption>
                  {WORK_NATURES.map((wn) => (
                    <SelectOption key={wn} value={wn}>
                      {WORK_NATURE_LABELS[wn][lang]}
                    </SelectOption>
                  ))}
                </Select>
              )}
            />
          </Field>

          <Field label={t.drawers.progressPercent}>
            <Input
              type="number"
              min="0"
              max="100"
              placeholder="0 - 100"
              {...register("progress")}
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t.common.priority}>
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
          <Field label={t.common.status}>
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
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t.drawers.estHours}>
            <Input
              type="number"
              step="0.5"
              placeholder="e.g. 12"
              {...register("estimatedHours")}
            />
          </Field>
          <Field label={t.drawers.estCost}>
            <Input
              type="number"
              step="100"
              placeholder="e.g. 5000"
              {...register("estimatedCost")}
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t.drawers.scheduleStart} required error={formState.errors.scheduleStart?.message}>
            <Input type="date" {...register("scheduleStart")} />
          </Field>
          <Field label={t.drawers.scheduleEnd} required error={formState.errors.scheduleEnd?.message}>
            <Input type="date" {...register("scheduleEnd")} />
          </Field>
        </div>

        <Controller
          control={control}
          name="billable"
          render={({ field }) => (
            <label className="flex items-center gap-2.5 text-sm font-medium text-ink">
              <Checkbox checked={field.value} onCheckedChange={field.onChange} />
              {t.drawers.billable}
            </label>
          )}
        />

        <Field label={t.common.notes}>
          <Textarea rows={2} {...register("notes")} />
        </Field>

        {isEditing ? (
          <div className="rounded-(--radius-sm) border border-line bg-surface-subtle/50 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-muted uppercase tracking-wider">
                <Wrench className="h-3.5 w-3.5 text-accent" />
                {t.drawers.technicians}
              </span>
              <span className="text-[11px] text-accent font-medium">
                {lang === "th" ? "จัดการผ่านหน้าจัดเวลาช่าง (Dispatch)" : "Manage via Dispatch"}
              </span>
            </div>
            {workOrder?.technicians && workOrder.technicians.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {workOrder.technicians.map((tech) => (
                  <span
                    key={tech.id}
                    className="inline-flex items-center gap-1.5 rounded-(--radius-sm) bg-surface px-2.5 py-1 text-xs font-medium text-ink border border-line shadow-2xs"
                  >
                    <User className="h-3.5 w-3.5 text-accent shrink-0" />
                    <span>{tech.name}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-ink-faint italic">
                {lang === "th" ? "ยังไม่ได้จ่ายงานช่างสำหรับใบสั่งงานนี้" : "No technicians assigned yet"}
              </p>
            )}
          </div>
        ) : (
          <div className="rounded-(--radius-sm) border border-dashed border-line bg-surface-subtle/30 p-2.5 text-xs text-ink-faint flex items-center gap-2">
            <Wrench className="h-3.5 w-3.5 text-accent/70 shrink-0" />
            <span>
              {lang === "th"
                ? "มอบหมายช่าง ปรับเวลาทำงาน และระบุ Job Code ได้ในขั้นตอน 'จัดเวลาช่าง' หลังสร้างใบสั่งงาน"
                : "Assign technicians, shifts and Job Codes via Dispatch after creating the work order"}
            </span>
          </div>
        )}
      </form>
    </Drawer>
  );
}
