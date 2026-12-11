import { useEffect, useRef, useState } from "react";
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
import { Check } from "lucide-react";
import { StatusTag, PriorityTag } from "@/components/ui/Tag.tsx";
import { applyServerFieldErrors } from "@/lib/form-errors.ts";
import {
  useCreateVesselProject,
  useUpdateVesselProject,
  PROJECT_STATUSES,
  PROJECT_PRIORITIES,
  type VesselProject,
} from "@/api/vessel-projects.ts";
import { useClients } from "@/api/clients.ts";
import { ApiError } from "@/api/client.ts";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { CIRRUS_MARINA_GAS_RATES } from "@/lib/cirrus-costing.ts";
import { PERMISSIONS } from "@/lib/permissions.ts";

const NO_CLIENT = "__none__";

const baseSchema = z.object({
  name: z.string().trim().min(1, "Project name is required (กรุณาระบุชื่อโครงการ)"),
  ownerName: z.string().optional(),
  description: z.string().optional(),
  status: z.enum(PROJECT_STATUSES),
  priority: z.enum(PROJECT_PRIORITIES),
  color: z.string().min(1, "Color is required"),
  berthArrivalDate: z.string().min(1, "กรุณาระบุวันเรือเข้าเทียบท่า (Arrival date is required)"),
  berthDepartureDate: z.string().min(1, "กรุณาระบุวันเรือออกจากท่า (Departure date is required)"),
  portName: z.string().optional(),
  clientId: z.string().optional(),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
  budget: z.preprocess(
    (v) => (v === "" || v === undefined ? undefined : Number(v)),
    z
      .number({ invalid_type_error: "Budget must be a valid number" })
      .finite("Budget must be a valid number")
      .min(0, "Budget cannot be negative")
      .optional(),
  ),
});

const schema = baseSchema
  .refine(
    (data) => {
      if (data.berthArrivalDate && data.berthDepartureDate) {
        return data.berthArrivalDate <= data.berthDepartureDate;
      }
      return true;
    },
    {
      message: "วันเรือออกจากท่าต้องเป็นวันเดียวกับหรือหลังวันเข้าเทียบท่า",
      path: ["berthDepartureDate"],
    },
  )
  .refine(
    (data) => {
      if (data.startDate && data.dueDate) {
        return data.startDate <= data.dueDate;
      }
      return true;
    },
    {
      message: "วันส่งมอบงานต้องเป็นวันเดียวกับหรือหลังวันเริ่มงาน",
      path: ["dueDate"],
    },
  )
  .refine(
    (data) => {
      if (data.startDate && data.berthArrivalDate) {
        return data.startDate >= data.berthArrivalDate;
      }
      return true;
    },
    {
      message: "วันเริ่มโครงการต้องไม่ก่อนวันเรือเข้าเทียบท่า",
      path: ["startDate"],
    },
  )
  .refine(
    (data) => {
      if (data.startDate && data.berthDepartureDate) {
        return data.startDate <= data.berthDepartureDate;
      }
      return true;
    },
    {
      message: "วันเริ่มโครงการต้องไม่เกินวันเรือออกจากท่า",
      path: ["startDate"],
    },
  )
  .refine(
    (data) => {
      if (data.dueDate && data.berthArrivalDate) {
        return data.dueDate >= data.berthArrivalDate;
      }
      return true;
    },
    {
      message: "วันส่งมอบต้องไม่ก่อนวันเรือเข้าเทียบท่า",
      path: ["dueDate"],
    },
  )
  .refine(
    (data) => {
      if (data.dueDate && data.berthDepartureDate) {
        return data.dueDate <= data.berthDepartureDate;
      }
      return true;
    },
    {
      message: "วันส่งมอบโครงการต้องไม่เกินวันเรือออกจากท่า",
      path: ["dueDate"],
    },
  );
type FormValues = z.infer<typeof schema>;

const DEFAULT_PROJECT_COLOR = "#0f766e";

const DEFAULTS: FormValues = {
  name: "",
  ownerName: "",
  description: "",
  status: "planning",
  priority: "medium",
  color: DEFAULT_PROJECT_COLOR,
  berthArrivalDate: "",
  berthDepartureDate: "",
  portName: "",
  clientId: NO_CLIENT,
  startDate: "",
  dueDate: "",
  budget: undefined,
};

export function ProjectDrawer({
  open,
  onOpenChange,
  vesselId,
  project,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vesselId: string;
  project?: VesselProject | null;
}) {
  const { lang, t } = useLanguage();
  const { hasPermission } = useCurrentUser();
  const canReadClients = hasPermission(PERMISSIONS.CRM_READ);
  const { data: clients } = useClients({ enabled: canReadClients });
  const createProject = useCreateVesselProject(vesselId);
  const updateProject = useUpdateVesselProject(vesselId, project?.id ?? "");
  const isEditing = !!project;
  const initializedKeyRef = useRef<string | null>(null);

  const [formError, setFormError] = useState<string | null>(null);

  const { register, handleSubmit, reset, control, setError, watch, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULTS,
  });

  const watchBerthArrival = watch("berthArrivalDate");
  const watchBerthDeparture = watch("berthDepartureDate");
  const watchStartDate = watch("startDate");

  useEffect(() => {
    if (!open) {
      initializedKeyRef.current = null;
      return;
    }
    const key = project?.id ?? "__new__";
    if (initializedKeyRef.current === key) return;
    initializedKeyRef.current = key;
    setFormError(null);
    reset(
      project
        ? {
            name: project.name,
            ownerName: project.ownerName ?? "",
            description: project.description ?? "",
            status: project.status,
            priority: project.priority,
            color: project.color || DEFAULT_PROJECT_COLOR,
            berthArrivalDate: project.berthArrivalDate ? project.berthArrivalDate.slice(0, 10) : "",
            berthDepartureDate: project.berthDepartureDate ? project.berthDepartureDate.slice(0, 10) : "",
            portName: project.portName ?? "",
            clientId: project.clientId ?? NO_CLIENT,
            startDate: project.startDate ? project.startDate.slice(0, 10) : "",
            dueDate: project.dueDate ? project.dueDate.slice(0, 10) : "",
            budget: project.budget != null && project.budget !== "" ? Number(project.budget) : undefined,
          }
        : DEFAULTS,
    );
  }, [open, project, reset]);

  const isPending = createProject.isPending || updateProject.isPending;

  const onInvalid = (errors: FieldErrors<FormValues>) => {
    const errorList = Object.values(errors)
      .map((err) => err?.message)
      .filter(Boolean);
    const firstMsg =
      errorList[0] || (lang === "th" ? "กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน" : "Please check required fields");
    toast.error(String(firstMsg));
    setFormError(errorList.map((m) => String(m)).join("; "));
  };

  const onSubmit = async (values: FormValues) => {
    if (isPending) return;
    const payload = {
      ...values,
      clientId:
        !canReadClients && isEditing
          ? project?.clientId ?? null
          : values.clientId === NO_CLIENT || !values.clientId
            ? isEditing
              ? null
              : undefined
            : values.clientId,
      budget: isEditing ? (values.budget ?? null) : values.budget,
      berthArrivalDate: values.berthArrivalDate || undefined,
      berthDepartureDate: values.berthDepartureDate || undefined,
      startDate: values.startDate || values.berthArrivalDate || undefined,
      dueDate: values.dueDate || values.berthDepartureDate || undefined,
    };
    setFormError(null);
    try {
      if (isEditing) {
        await updateProject.mutateAsync(payload);
        toast.success(lang === "th" ? "บันทึกการแก้ไขโครงการสำเร็จ" : "Project updated successfully");
      } else {
        await createProject.mutateAsync({
          ...payload,
          clientId: payload.clientId ?? undefined,
          budget: payload.budget ?? undefined,
        });
        toast.success(lang === "th" ? "สร้างโครงการซ่อมเรือใหม่สำเร็จ" : "Project created successfully");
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
          ? (lang === "th" ? `แก้ไขโครงการ: ${project?.name || ""}` : `Edit Project: ${project?.name || ""}`)
          : (lang === "th" ? "สร้างโครงการซ่อมเรือใหม่" : "New Project")
      }
      subtitle={
        isEditing
          ? (lang === "th" ? "ปรับปรุงข้อมูลโครงการ กำหนดการเทียบท่า และงบประมาณ" : "Update project timeline, berthing schedule, and budget allocations.")
          : (lang === "th" ? "ระบุชื่อโครงการ กำหนดการเข้าเทียบท่า และงบประมาณ" : "Create a new maintenance visit for this vessel.")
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
            className="gap-2 text-[13px] font-semibold h-9 px-5 shadow-xs"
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
                    ? "สร้างโครงการ"
                    : t.common.new}
            </span>
          </Button>
        </div>
      )}
    >
      <form noValidate className="space-y-4" onSubmit={handleSubmit(onSubmit, onInvalid)}>
        <FormAlert message={formError} />

        {/* Section 1: Project & Client */}
        <div className="space-y-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            {lang === "th" ? "ข้อมูลโครงการและลูกค้า" : "Project & Client"}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-7">
              <Field
                label={lang === "th" ? "ชื่อโครงการ (Project Name)" : "Project Name"}
                required
                error={formState.errors.name?.message}
              >
                <Input
                  autoFocus
                  {...register("name")}
                  placeholder={lang === "th" ? "เช่น งานซ่อมบำรุงประจำปี MV Ocean Star" : "e.g. Annual Overhaul Visit MV Ocean Star"}
                  className="font-medium text-[13.5px]"
                />
              </Field>
            </div>

            <div className="sm:col-span-5">
              <Field
                label={lang === "th" ? "ลูกค้า (Client Account)" : "Client Account"}
                error={formState.errors.clientId?.message}
              >
                <Controller
                  control={control}
                  name="clientId"
                  render={({ field }) => (
                    <Select
                      value={field.value ?? NO_CLIENT}
                      onValueChange={field.onChange}
                      disabled={!canReadClients}
                      placeholder={
                        !canReadClients
                          ? lang === "th"
                            ? "ไม่มีสิทธิ์ดูรายชื่อลูกค้า (คงค่าเดิม)"
                            : "No CRM permission (preserved)"
                          : "Select client..."
                      }
                    >
                      <SelectOption value={NO_CLIENT}>
                        {!canReadClients && isEditing && project?.clientId
                          ? lang === "th"
                            ? "คงข้อมูลลูกค้าเดิม"
                            : "Preserve existing client"
                          : lang === "th"
                            ? "กรุณาเลือกลูกค้า"
                            : "Select client..."}
                      </SelectOption>
                      {(clients ?? []).map((c) => (
                        <SelectOption key={c.id} value={c.id}>
                          {c.name}
                        </SelectOption>
                      ))}
                    </Select>
                  )}
                />
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field label={lang === "th" ? "เจ้าของเรือ (Owner / Operator)" : "Vessel Owner / Operator"}>
              <Input {...register("ownerName")} placeholder="e.g. Siam Maritime Lines" />
            </Field>

            <Field label={lang === "th" ? "ท่าเรือ / อู่เรือ (Port / Berth)" : "Port / Berth Location"}>
              <Input
                list="cirrus-marina-options"
                placeholder="e.g. Ao Po Grand Marina"
                {...register("portName")}
              />
              <datalist id="cirrus-marina-options">
                {CIRRUS_MARINA_GAS_RATES.map((m) => (
                  <option key={m.name} value={m.name} />
                ))}
              </datalist>
            </Field>
          </div>

          <Field label={lang === "th" ? "รายละเอียดโครงการ (Description)" : "Project Description"}>
            <Textarea
              rows={2}
              placeholder={lang === "th" ? "ระบุขอบเขตงานหรือรายละเอียดเบื้องต้นของโครงการ..." : "Enter summary of repair scope..."}
              {...register("description")}
            />
          </Field>
        </div>

        {/* Section 2: Status & Berthing */}
        <div className="border-t border-line/70 pt-4 space-y-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            {lang === "th" ? "สถานะและกำหนดการเทียบท่า" : "Status & Berthing"}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label={lang === "th" ? "สถานะ" : "Status"}>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    {PROJECT_STATUSES.map((s) => (
                      <SelectOption key={s} value={s}>
                        <StatusTag value={s} />
                      </SelectOption>
                    ))}
                  </Select>
                )}
              />
            </Field>

            <Field label={lang === "th" ? "ความสำคัญ" : "Priority"}>
              <Controller
                control={control}
                name="priority"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    {PROJECT_PRIORITIES.map((p) => (
                      <SelectOption key={p} value={p}>
                        <PriorityTag value={p} />
                      </SelectOption>
                    ))}
                  </Select>
                )}
              />
            </Field>

            <Field
              label={lang === "th" ? "วันเข้าเทียบท่า" : "Berth Arrival"}
              required
              error={formState.errors.berthArrivalDate?.message}
            >
              <Input type="date" {...register("berthArrivalDate")} />
            </Field>

            <Field
              label={lang === "th" ? "วันออกจากท่า" : "Berth Departure"}
              required
              error={formState.errors.berthDepartureDate?.message}
            >
              <Input type="date" min={watchBerthArrival || undefined} {...register("berthDepartureDate")} />
            </Field>
          </div>
        </div>

        {/* Section 3: Timeline & Budget */}
        <div className="border-t border-line/70 pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              {lang === "th" ? "กำหนดการโครงการและงบประมาณ" : "Timeline & Budget"}
            </span>
            {(watchBerthArrival || watchBerthDeparture) && (
              <span className="font-mono text-[11px] text-ink-muted">
                {lang === "th" ? "เทียบท่า: " : "Berth: "}
                <strong className="text-ink">{watchBerthArrival || "—"} → {watchBerthDeparture || "—"}</strong>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label={lang === "th" ? "วันเริ่มโครงการ" : "Start Date"} error={formState.errors.startDate?.message}>
              <Input
                type="date"
                min={watchBerthArrival || undefined}
                max={watchBerthDeparture || undefined}
                {...register("startDate")}
              />
            </Field>

            <Field label={lang === "th" ? "วันส่งมอบ" : "Due Date"} error={formState.errors.dueDate?.message}>
              <Input
                type="date"
                min={watchStartDate || watchBerthArrival || undefined}
                max={watchBerthDeparture || undefined}
                {...register("dueDate")}
              />
            </Field>

            <Field label={lang === "th" ? "งบประมาณ (฿)" : "Total Project Budget"} error={formState.errors.budget?.message}>
              <Input type="number" min={0} step="1000" placeholder="e.g. 500000" {...register("budget")} />
            </Field>
          </div>
        </div>
      </form>
    </Drawer>
  );
}
