import { useEffect, useState, useMemo } from "react";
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
import {
  User,
  Wrench,
  Calendar,
  Clock,
  DollarSign,
  FileText,
  Layers,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Ship,
  Check,
} from "lucide-react";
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
  title: z.string().trim().min(1, "Title is required (กรุณากรอกชื่องานซ่อม)"),
  description: z.string().optional(),
  workTypeId: z.string().refine((val) => val && val !== NO_TYPE, {
    message: "กรุณาเลือกประเภทงานซ่อม (Work Type is required)",
  }),
  jobSystem: z.string().refine((val) => val && val !== NO_SYSTEM, {
    message: "กรุณาเลือกระบบเรือที่เกี่ยวข้อง (Job System is required)",
  }),
  workNature: z.string().optional(),
  priority: z.enum(WORK_ORDER_PRIORITIES),
  status: z.enum(WORK_ORDER_STATUSES),
  scheduleStart: z.string().min(1, "กรุณาระบุวันเริ่มต้นตามแผน (Start date is required)"),
  scheduleEnd: z.string().min(1, "กรุณาระบุวันสิ้นสุดตามแผน (End date is required)"),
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
    message: "วันสิ้นสุดต้องอยู่หลังจากหรือตรงกับวันเริ่มต้น (End date must be on or after start date)",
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

const toDateInputString = (val?: string | null): string => {
  if (!val) return "";
  if (val.includes("T")) return val.split("T")[0];
  return val.slice(0, 10);
};

const getTodayString = () => new Date().toISOString().slice(0, 10);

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
    const today = getTodayString();
    const start = toDateInputString(workOrder?.scheduleStart) || today;
    const end = toDateInputString(workOrder?.scheduleEnd) || start;
    const defaultWorkTypeId = workTypes && workTypes.length > 0 ? workTypes[0].id : NO_TYPE;

    reset(
      workOrder
        ? {
            title: workOrder.title ?? "",
            description: workOrder.description ?? "",
            workTypeId: workOrder.workTypeId || defaultWorkTypeId,
            jobSystem: (workOrder.jobSystem as string) || "others",
            workNature: (workOrder.workNature as string) ?? NO_NATURE,
            priority: workOrder.priority || "medium",
            status: workOrder.status || "open",
            scheduleStart: start,
            scheduleEnd: end,
            estimatedHours: workOrder.estimatedHours ? Number(workOrder.estimatedHours) : undefined,
            estimatedCost: workOrder.estimatedCost ? Number(workOrder.estimatedCost) : undefined,
            billable: workOrder.billable ?? true,
            notes: workOrder.notes ?? "",
            technicianIds: workOrder.technicians ? workOrder.technicians.map((tech) => tech.id) : [],
          }
        : {
            ...DEFAULTS,
            workTypeId: defaultWorkTypeId,
            scheduleStart: today,
            scheduleEnd: today,
          },
    );
  }, [open, workOrder, workTypes, reset]);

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
    const payload = {
      ...values,
      assignedTo: values.technicianIds?.[0] || null,
      workTypeId: values.workTypeId === NO_TYPE ? undefined : values.workTypeId,
      jobSystem: values.jobSystem === NO_SYSTEM || !values.jobSystem ? undefined : (values.jobSystem as JobSystem),
      workNature: values.workNature === NO_NATURE || !values.workNature ? undefined : (values.workNature as WorkNature),
    };
    setFormError(null);
    try {
      if (isEditing && workOrder) {
        await updateWorkOrder.mutateAsync({ ...payload, id: workOrder.id });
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
          ? (lang === "th" ? `✏️ แก้ไขข้อมูลใบสั่งงาน: ${workOrder!.number}` : `✏️ Edit Work Order: ${workOrder!.number}`)
          : (lang === "th" ? "➕ สร้างใบสั่งงานซ่อมเรือใหม่" : t.drawers.newWorkOrder)
      }
      subtitle={
        isEditing
          ? (lang === "th" ? "ปรับแต่งรายละเอียดงาน มอบหมายระบบเรือ และกำหนดการทำงาน (หน้าจอขนาดกว้าง)" : "Update technical scope, vessel systems, schedule, and cost allocations.")
          : (lang === "th" ? "ระบุชื่องาน ระบบเรือที่ต้องซ่อม และกะเวลาปฏิบัติงาน" : "A work order number will be generated automatically upon creation.")
      }
      width="960px"
      dirty={formState.isDirty}
      footer={({ requestClose }) => (
        <div className="flex w-full items-center justify-between">
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-ink-muted">
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            <span>{lang === "th" ? "กด Esc เพื่อยกเลิก หรือ Enter เพื่อบันทึก" : "Press Esc to dismiss or Enter to save"}</span>
          </div>
          <div className="flex items-center gap-2.5 ml-auto">
            <Button variant="ghost" onClick={requestClose} disabled={isPending} className="text-[13px] h-9.5 px-4">
              {t.common.cancel}
            </Button>
            <Button
              variant="primary"
              onClick={handleSubmit(onSubmit, onInvalid)}
              disabled={isPending}
              className="gap-2 bg-accent text-white hover:bg-accent/90 text-[13px] font-semibold h-9.5 px-5 shadow-sm"
            >
              <Check className="h-4 w-4" />
              <span>{isPending ? t.common.saving : isEditing ? (lang === "th" ? "บันทึกการแก้ไข" : "Save Changes") : (lang === "th" ? "สร้างใบสั่งงาน" : t.common.new)}</span>
            </Button>
          </div>
        </div>
      )}
    >
      <form className="space-y-6" onSubmit={handleSubmit(onSubmit, onInvalid)}>
        <FormAlert message={formError} />

        {/* Top Summary Banner (When Editing) */}
        {isEditing && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-(--radius-lg) border border-accent/30 bg-accent-tint/15 p-3.5 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-(--radius-md) bg-accent/20 text-accent font-mono font-bold text-[14px] shrink-0 border border-accent/30">
                <Ship className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-bold text-[16px] text-ink">{workOrder?.number}</span>
                  <span className="rounded bg-accent/20 px-2 py-0.5 text-[10px] font-bold text-accent uppercase tracking-wider">
                    {workOrder?.jobSystem ? (JOB_SYSTEM_LABELS[workOrder.jobSystem as JobSystem]?.[lang] || workOrder.jobSystem) : "General"}
                  </span>
                  {workOrder?.workNature && (
                    <span className="rounded bg-chrome px-2 py-0.5 text-[10px] font-medium text-ink-muted border border-line">
                      {WORK_NATURE_LABELS[workOrder.workNature as WorkNature]?.[lang] || workOrder.workNature}
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-ink-muted mt-0.5">
                  {lang === "th" ? "โครงการซ่อมเรือ · จัดการรายละเอียดและสถานะงาน" : "Vessel Repair Project · Task lifecycle management"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px]">
              <span className="rounded-full bg-surface px-3 py-1 font-semibold text-ink border border-line shadow-2xs">
                {lang === "th" ? "สถานะ:" : "Status:"}{" "}
                <strong className="text-accent ml-1 uppercase">{workOrder?.status}</strong>
              </span>
              <span className="rounded-full bg-surface px-3 py-1 font-semibold text-ink border border-line shadow-2xs">
                {lang === "th" ? "ความสำคัญ:" : "Priority:"}{" "}
                <strong className="text-amber-600 ml-1 uppercase">{workOrder?.priority}</strong>
              </span>
            </div>
          </div>
        )}

        {/* Spacious 2-Column Responsive Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* ============================================================== */}
          {/* LEFT COLUMN: Scope, Description, Systems & Technicians (7 cols)*/}
          {/* ============================================================== */}
          <div className="lg:col-span-7 space-y-5">
            {/* Section 1: Core Scope Card */}
            <div className="rounded-(--radius-lg) border border-line bg-surface p-4.5 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 border-b border-line pb-2.5">
                <FileText className="h-4 w-4 text-accent" />
                <h4 className="font-semibold text-[13.5px] text-ink uppercase tracking-wide">
                  {lang === "th" ? "1. ขอบเขตงาน & รายละเอียดทางเทคนิค" : "1. Technical Scope & Description"}
                </h4>
              </div>

              <Field
                label={t.projectDetail.orders.orderTitle}
                required
                error={formState.errors.title?.message}
                hint={lang === "th" ? "ระบุชื่องานซ่อมหรือชิ้นส่วนที่ต้องดำเนินการให้ชัดเจน" : "Provide a clear, actionable task name."}
              >
                <Input
                  autoFocus
                  placeholder={lang === "th" ? "เช่น ถอดประกอบและเปลี่ยนชุดซีลเพลาใบจักร..." : "e.g. Overhaul Propeller Shaft Seal Kit..."}
                  className="font-medium text-[14px]"
                  {...register("title")}
                />
              </Field>

              <Field
                label={lang === "th" ? "รายละเอียดขั้นตอนการซ่อม (Description)" : "Detailed Work Instructions"}
                hint={lang === "th" ? "ข้อกำหนดทางเทคนิค พิกัดยอมรับ หรือขั้นตอนการทำงาน" : "Standard operating procedures, clearance limits, or specifications."}
              >
                <Textarea
                  rows={3}
                  placeholder={lang === "th" ? "ระบุรายละเอียดงาน เครื่องมือพิเศษ หรือสเปกโรงงานที่ต้องปฏิบัติตาม..." : "Enter technical requirements or safety notes..."}
                  className="text-[13px] leading-relaxed"
                  {...register("description")}
                />
              </Field>
            </div>

            {/* Section 2: Vessel Systems & Classification Card */}
            <div className="rounded-(--radius-lg) border border-line bg-surface p-4.5 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 border-b border-line pb-2.5">
                <Layers className="h-4 w-4 text-accent" />
                <h4 className="font-semibold text-[13.5px] text-ink uppercase tracking-wide">
                  {lang === "th" ? "2. ระบบเรือและลักษณะงาน" : "2. Vessel Systems & Classification"}
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field
                  label={t.drawers.jobSystem}
                  required
                  error={formState.errors.jobSystem?.message}
                  hint={lang === "th" ? "ระบบหรืออุปกรณ์บนเรือ (จำเป็น)" : "Target onboard system (Required)"}
                >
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

                <Field label={t.drawers.workNature} hint={lang === "th" ? "รูปแบบการปฏิบัติงาน" : "Nature of execution"}>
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
              </div>

              <Field
                label={t.drawers.workType}
                required
                error={formState.errors.workTypeId?.message}
                hint={lang === "th" ? "หมวดหมู่ช่างผู้ชำนาญการ (จำเป็น)" : "Trade or discipline (Required)"}
              >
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

            {/* Section 3: Assigned Crew Card */}
            <div className="rounded-(--radius-lg) border border-line bg-surface p-4.5 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between border-b border-line pb-2.5">
                <span className="flex items-center gap-2 font-semibold text-[13.5px] text-ink uppercase tracking-wide">
                  <Wrench className="h-4 w-4 text-accent" />
                  <span>{lang === "th" ? "3. ช่างผู้รับผิดชอบงาน" : "3. Assigned Crew"}</span>
                </span>
                <span className="text-[11px] text-accent font-semibold bg-accent-tint/40 px-2 py-0.5 rounded-full">
                  {lang === "th" ? "จัดการผ่านหน้าจัดเวลาช่าง" : "Managed via Dispatch"}
                </span>
              </div>

              {workOrder?.technicians && workOrder.technicians.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {workOrder.technicians.map((tech) => (
                    <div
                      key={tech.id}
                      className="flex items-center gap-2.5 rounded-(--radius-md) border border-line/80 bg-chrome/50 p-2.5 shadow-2xs"
                    >
                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-accent/15 text-accent shrink-0">
                        <User className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-[13px] text-ink truncate">{tech.name}</div>
                        <div className="text-[11px] text-ink-muted">ช่างเทคนิคงานซ่อมเรือ</div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded border border-dashed border-line bg-surface-subtle/30 p-3 text-center text-[12px] text-ink-muted">
                  <p>{lang === "th" ? "ยังไม่ได้จ่ายงานช่างสำหรับใบสั่งงานนี้" : "No technicians assigned yet."}</p>
                  <p className="text-[11px] text-ink-faint mt-0.5">
                    {lang === "th" ? "คุณสามารถกดปุ่ม 'กระจายงานให้ช่าง' ในหน้าใบสั่งงานเพื่อจัดเวลากะได้ทันที" : "You can dispatch technicians from the work order details page."}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* ============================================================== */}
          {/* RIGHT COLUMN: Schedule, Status, Budget & Notes (5 cols)        */}
          {/* ============================================================== */}
          <div className="lg:col-span-5 space-y-5">
            {/* Section 4: Status & Priority Card */}
            <div className="rounded-(--radius-lg) border border-line bg-surface p-4.5 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 border-b border-line pb-2.5">
                <Clock className="h-4 w-4 text-accent" />
                <h4 className="font-semibold text-[13.5px] text-ink uppercase tracking-wide">
                  {lang === "th" ? "4. สถานะ & ความสำคัญ" : "4. Status & Priority"}
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
              </div>
            </div>

            {/* Section 5: Schedule Timeline Card */}
            <div className="rounded-(--radius-lg) border border-line bg-surface p-4.5 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between border-b border-line pb-2.5">
                <span className="flex items-center gap-2 font-semibold text-[13.5px] text-ink uppercase tracking-wide">
                  <Calendar className="h-4 w-4 text-accent" />
                  <span>{lang === "th" ? "5. กำหนดการปฏิบัติงาน" : "5. Schedule Timeline"}</span>
                </span>
                {durationDays !== null && (
                  <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-600 border border-emerald-500/20">
                    {lang === "th" ? `รวม ${durationDays} วัน` : `${durationDays} Days`}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field label={t.drawers.scheduleStart} required error={formState.errors.scheduleStart?.message}>
                  <Input type="date" {...register("scheduleStart")} />
                </Field>

                <Field label={t.drawers.scheduleEnd} required error={formState.errors.scheduleEnd?.message}>
                  <Input type="date" {...register("scheduleEnd")} />
                </Field>
              </div>
            </div>

            {/* Section 6: Labor & Budget Card */}
            <div className="rounded-(--radius-lg) border border-line bg-surface p-4.5 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 border-b border-line pb-2.5">
                <DollarSign className="h-4 w-4 text-accent" />
                <h4 className="font-semibold text-[13.5px] text-ink uppercase tracking-wide">
                  {lang === "th" ? "6. ชั่วโมงทำงาน & ต้นทุน" : "6. Labor Hours & Cost"}
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                    placeholder="e.g. 15000"
                    {...register("estimatedCost")}
                  />
                </Field>
              </div>

              {/* Billable Card Toggle */}
              <Controller
                control={control}
                name="billable"
                render={({ field }) => (
                  <label
                    className={cn(
                      "flex items-center gap-3 rounded-(--radius-md) border p-3 cursor-pointer transition-all",
                      field.value
                        ? "border-accent/50 bg-accent-tint/15 shadow-2xs"
                        : "border-line bg-chrome/40 hover:bg-chrome/70",
                    )}
                  >
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    <div>
                      <div className="text-[13px] font-semibold text-ink">
                        {lang === "th" ? "คิดค่าบริการกับลูกค้า (Billable Work Order)" : t.drawers.billable}
                      </div>
                      <div className="text-[11px] text-ink-muted">
                        {lang === "th" ? "ออกใบแจ้งหนี้รวมในค่าใช้จ่ายโครงการเรือ" : "Include in customer invoice billing"}
                      </div>
                    </div>
                  </label>
                )}
              />
            </div>

            {/* Section 7: Internal Notes Card */}
            <div className="rounded-(--radius-lg) border border-line bg-surface p-4.5 space-y-3 shadow-2xs">
              <div className="flex items-center gap-2 border-b border-line pb-2.5">
                <AlertCircle className="h-4 w-4 text-accent" />
                <h4 className="font-semibold text-[13.5px] text-ink uppercase tracking-wide">
                  {lang === "th" ? "7. บันทึกและหมายเหตุภายใน" : "7. Internal Notes"}
                </h4>
              </div>

              <Field label={t.common.notes} hint={lang === "th" ? "ข้อความช่วยจำสำหรับทีมวิศวกรและอู่เรือ" : "Internal remarks for yard crew"}>
                <Textarea rows={2} placeholder={lang === "th" ? "ระบุหมายเหตุ เช่น ต้องรอดรายด็อกแห้ง..." : "Any internal yard remarks..."} {...register("notes")} />
              </Field>
            </div>
          </div>
        </div>
      </form>
    </Drawer>
  );
}
