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
  Ship,
  Anchor,
  Calendar,
  DollarSign,
  FileText,
  Clock,
  Palette,
  Check,
  Building2,
  Sparkles,
} from "lucide-react";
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
import { useLanguage } from "@/contexts/language.tsx";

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
  clientId: z.string().refine((val) => val && val !== NO_CLIENT, {
    message: "กรุณาเลือกลูกค้า / บริษัทเจ้าของเรือ (Client is required)",
  }),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
  budget: z.preprocess(
    (v) => (v === "" || v === undefined ? undefined : Number(v)),
    z.number({ invalid_type_error: "Budget must be a valid number" }).min(0, "Budget cannot be negative").optional(),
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
  );
type FormValues = z.infer<typeof schema>;

const COLORS = ["#0f766e", "#1c8a56", "#b5690a", "#6240c6", "#0e7490", "#40e0d0"];

const DEFAULTS: FormValues = {
  name: "",
  ownerName: "",
  description: "",
  status: "planning",
  priority: "medium",
  color: COLORS[0],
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
  const { data: clients } = useClients();
  const createProject = useCreateVesselProject(vesselId);
  const updateProject = useUpdateVesselProject(vesselId, project?.id ?? "");
  const isEditing = !!project;

  const [formError, setFormError] = useState<string | null>(null);

  const { register, handleSubmit, reset, control, setError, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULTS,
  });

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    reset(
      project
        ? {
            name: project.name,
            ownerName: project.ownerName ?? "",
            description: project.description ?? "",
            status: project.status,
            priority: project.priority,
            color: project.color,
            berthArrivalDate: project.berthArrivalDate ?? "",
            berthDepartureDate: project.berthDepartureDate ?? "",
            portName: project.portName ?? "",
            clientId: project.clientId ?? NO_CLIENT,
            startDate: project.startDate ?? "",
            dueDate: project.dueDate ?? "",
            budget: project.budget ? Number(project.budget) : undefined,
          }
        : DEFAULTS,
    );
  }, [open, project, reset]);

  const isPending = createProject.isPending || updateProject.isPending;

  const onSubmit = async (values: FormValues) => {
    const payload = {
      ...values,
      clientId: values.clientId === NO_CLIENT ? undefined : values.clientId,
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
        await createProject.mutateAsync(payload);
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
          ? (lang === "th" ? `✏️ แก้ไขข้อมูลโครงการ: ${project?.name || ""}` : `✏️ Edit Project: ${project?.name || ""}`)
          : (lang === "th" ? "➕ สร้างโครงการซ่อมเรือใหม่" : "New Project")
      }
      subtitle={
        isEditing
          ? (lang === "th" ? "ปรับปรุงข้อมูลโครงการ กำหนดการเทียบท่า หรืองบประมาณ (หน้าจอขนาดกว้าง)" : "Update project timeline, berthing schedule, and budget allocations.")
          : (lang === "th" ? "ระบุชื่อโครงการ กำหนดการเข้าเทียบท่า และงบประมาณ" : "Create a new maintenance visit for this vessel.")
      }
      width="920px"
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
              onClick={handleSubmit(onSubmit)}
              disabled={isPending}
              className="gap-2 bg-accent text-white hover:bg-accent/90 text-[13px] font-semibold h-9.5 px-5 shadow-sm"
            >
              <Check className="h-4 w-4" />
              <span>{isPending ? t.common.saving : isEditing ? (lang === "th" ? "บันทึกการแก้ไข" : "Save Changes") : (lang === "th" ? "สร้างโครงการ" : t.common.new)}</span>
            </Button>
          </div>
        </div>
      )}
    >
      <form className="space-y-6" onSubmit={handleSubmit(onSubmit)}>
        <FormAlert message={formError} />

        {/* Top Summary Banner when editing */}
        {isEditing && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-(--radius-lg) border border-accent/30 bg-accent-tint/15 p-3.5 shadow-2xs">
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-(--radius-md) text-white font-bold text-[14px] shrink-0 shadow-sm"
                style={{ backgroundColor: project?.color || "#0f766e" }}
              >
                <Ship className="h-5 w-5" />
              </div>
              <div>
                <h4 className="font-bold text-[16px] text-ink flex items-center gap-2">
                  <span>{project?.name}</span>
                </h4>
                <p className="text-[12px] text-ink-muted mt-0.5">
                  {project?.ownerName ? `${lang === "th" ? "เจ้าของเรือ:" : "Owner:"} ${project.ownerName}` : (lang === "th" ? "โครงการซ่อมเรือ" : "Ship Repair Project")}
                  {project?.portName ? ` · ${project.portName}` : ""}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px]">
              <span className="rounded-full bg-surface px-3 py-1 font-semibold text-ink border border-line shadow-2xs">
                {lang === "th" ? "สถานะ:" : "Status:"}{" "}
                <strong className="text-accent ml-1 uppercase">{project?.status}</strong>
              </span>
              <span className="rounded-full bg-surface px-3 py-1 font-semibold text-ink border border-line shadow-2xs">
                {lang === "th" ? "ความสำคัญ:" : "Priority:"}{" "}
                <strong className="text-amber-600 ml-1 uppercase">{project?.priority}</strong>
              </span>
            </div>
          </div>
        )}

        {/* Spacious 2-Column Responsive Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column (6 cols): Project Identity & Scope */}
          <div className="lg:col-span-6 space-y-5">
            <div className="rounded-(--radius-lg) border border-line bg-surface p-4.5 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 border-b border-line pb-2.5">
                <FileText className="h-4 w-4 text-accent" />
                <h4 className="font-semibold text-[13.5px] text-ink uppercase tracking-wide">
                  {lang === "th" ? "1. ข้อมูลโครงการ & ลูกค้า" : "1. Project & Client Info"}
                </h4>
              </div>

              <Field
                label={lang === "th" ? "ชื่อโครงการ (Project Name)" : "Project Name"}
                required
                error={formState.errors.name?.message}
                hint={lang === "th" ? "เช่น งานซ่อมบำรุงประจำปี MV Ocean Star" : "e.g. Annual Overhaul Visit MV Ocean Star"}
              >
                <Input autoFocus {...register("name")} className="font-medium text-[14px]" />
              </Field>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field label={lang === "th" ? "เจ้าของเรือ (Owner / Operator)" : "Vessel Owner / Operator"}>
                  <Input {...register("ownerName")} placeholder="e.g. Siam Maritime Lines" />
                </Field>

                <Field
                  label={lang === "th" ? "ลูกค้า (Client Account)" : "Client Account"}
                  required
                  error={formState.errors.clientId?.message}
                >
                  <Controller
                    control={control}
                    name="clientId"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange} placeholder="Select client...">
                        <SelectOption value={NO_CLIENT}>{lang === "th" ? "กรุณาเลือกลูกค้า" : "Select client..."}</SelectOption>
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

              <Field label={lang === "th" ? "รายละเอียดโครงการ (Description)" : "Project Description"}>
                <Textarea rows={3} placeholder={lang === "th" ? "ระบุขอบเขตงานหรือรายละเอียดเบื้องต้นของโครงการ..." : "Enter summary of repair scope..."} {...register("description")} />
              </Field>

              {/* Color Tag Selection */}
              <div className="space-y-1.5 pt-1 border-t border-line/60">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
                  <Palette className="h-3.5 w-3.5 text-accent" />
                  <span>{lang === "th" ? "สีประจำโครงการ (Theme Color)" : "Project Accent Color"}</span>
                </div>
                <Controller
                  control={control}
                  name="color"
                  render={({ field }) => (
                    <div className="flex items-center gap-2 pt-1">
                      {COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className="h-7 w-7 rounded-full border-2 transition-transform hover:scale-110 cursor-pointer shadow-xs"
                          style={{
                            backgroundColor: c,
                            borderColor: field.value === c ? "var(--ink)" : "transparent",
                          }}
                          onClick={() => field.onChange(c)}
                        />
                      ))}
                    </div>
                  )}
                />
              </div>
            </div>
          </div>

          {/* Right Column (6 cols): Status, Berthing, Schedule & Budget */}
          <div className="lg:col-span-6 space-y-5">
            {/* Status & Priority Card */}
            <div className="rounded-(--radius-lg) border border-line bg-surface p-4.5 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 border-b border-line pb-2.5">
                <Clock className="h-4 w-4 text-accent" />
                <h4 className="font-semibold text-[13.5px] text-ink uppercase tracking-wide">
                  {lang === "th" ? "2. สถานะ & ลำดับความสำคัญ" : "2. Status & Priority"}
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field label={lang === "th" ? "สถานะโครงการ" : "Status"}>
                  <Controller
                    control={control}
                    name="status"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        {PROJECT_STATUSES.map((s) => (
                          <SelectOption key={s} value={s}>
                            {s.replace(/_/g, " ")}
                          </SelectOption>
                        ))}
                      </Select>
                    )}
                  />
                </Field>

                <Field label={lang === "th" ? "ระดับความสำคัญ" : "Priority"}>
                  <Controller
                    control={control}
                    name="priority"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        {PROJECT_PRIORITIES.map((p) => (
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

            {/* Berthing Schedule Card */}
            <div className="rounded-(--radius-lg) border border-line bg-surface p-4.5 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 border-b border-line pb-2.5">
                <Anchor className="h-4 w-4 text-accent" />
                <h4 className="font-semibold text-[13.5px] text-ink uppercase tracking-wide">
                  {lang === "th" ? "3. กำหนดการเทียบท่า (Berthing Schedule)" : "3. Berthing & Port Schedule"}
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field
                  label={lang === "th" ? "วันที่เข้าเทียบท่า (Arrival)" : "Berth Arrival"}
                  required
                  error={formState.errors.berthArrivalDate?.message}
                >
                  <Input type="date" {...register("berthArrivalDate")} />
                </Field>

                <Field
                  label={lang === "th" ? "วันที่ออกจากท่า (Departure)" : "Berth Departure"}
                  required
                  error={formState.errors.berthDepartureDate?.message}
                >
                  <Input type="date" {...register("berthDepartureDate")} />
                </Field>
              </div>

              <Field label={lang === "th" ? "ชื่อท่าเรือ / อู่เรือ (Port / Berth Location)" : "Port / Berth Location"}>
                <Input placeholder="e.g. Bangkok Dock Berth 2" {...register("portName")} />
              </Field>
            </div>

            {/* Timeline & Budget Card */}
            <div className="rounded-(--radius-lg) border border-line bg-surface p-4.5 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 border-b border-line pb-2.5">
                <DollarSign className="h-4 w-4 text-accent" />
                <h4 className="font-semibold text-[13.5px] text-ink uppercase tracking-wide">
                  {lang === "th" ? "4. กำหนดการโครงการ & งบประมาณ" : "4. Timeline & Budget"}
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field label={lang === "th" ? "วันเริ่มโครงการ (Start Date)" : "Start Date"}>
                  <Input type="date" {...register("startDate")} />
                </Field>

                <Field label={lang === "th" ? "วันส่งมอบ (Due Date)" : "Due Date"} error={formState.errors.dueDate?.message}>
                  <Input type="date" {...register("dueDate")} />
                </Field>
              </div>

              <Field label={lang === "th" ? "งบประมาณโครงการ (Budget ฿)" : "Total Project Budget"}>
                <Input type="number" min={0} step="1000" placeholder="e.g. 500000" {...register("budget")} />
              </Field>
            </div>
          </div>
        </div>
      </form>
    </Drawer>
  );
}
