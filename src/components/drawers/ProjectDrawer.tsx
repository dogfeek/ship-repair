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
  name: z.string().trim().min(1, "Project name is required"),
  ownerName: z.string().optional(),
  description: z.string().optional(),
  status: z.enum(PROJECT_STATUSES),
  priority: z.enum(PROJECT_PRIORITIES),
  color: z.string().min(1, "Color is required"),
  berthArrivalDate: z.string().optional(),
  berthDepartureDate: z.string().optional(),
  portName: z.string().optional(),
  clientId: z.string(),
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
      message: "Departure date must be on or after arrival date",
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
      message: "Due date must be on or after start date",
      path: ["dueDate"],
    },
  );
type FormValues = z.infer<typeof schema>;

const COLORS = ["#0f766e", "#1c8a56", "#b5690a", "#6240c6", "#0e7490"];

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
      ownerName: values.ownerName || undefined,
      berthArrivalDate: values.berthArrivalDate || undefined,
      berthDepartureDate: values.berthDepartureDate || undefined,
      portName: values.portName || undefined,
      clientId: values.clientId === NO_CLIENT ? undefined : values.clientId,
      startDate: values.startDate || undefined,
      dueDate: values.dueDate || undefined,
    };
    setFormError(null);
    try {
      if (isEditing) {
        await updateProject.mutateAsync(payload);
        toast.success("Project updated");
      } else {
        await createProject.mutateAsync(payload);
        toast.success("Project created");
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
          ? (lang === "th" ? `✏️ แก้ไขโครงการ: ${project?.name || ""}` : `✏️ Edit Project: ${project?.name || ""}`)
          : (lang === "th" ? "➕ สร้างโครงการซ่อมเรือใหม่" : "New Project")
      }
      subtitle={
        isEditing
          ? (lang === "th" ? "ปรับปรุงข้อมูลโครงการ กำหนดการเทียบท่า หรืองบประมาณ" : "Update project dates, berth, or budget.")
          : (lang === "th" ? "ระบุชื่อโครงการ กำหนดการเข้าเทียบท่า และงบประมาณ" : "A visit for this vessel.")
      }
      width="580px"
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
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name" required error={formState.errors.name?.message} className="col-span-2">
            <Input autoFocus {...register("name")} />
          </Field>
          <Field label="Owner" className="col-span-2">
            <Input {...register("ownerName")} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Status">
            <Controller control={control} name="status" render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                {PROJECT_STATUSES.map((s) => (
                  <SelectOption key={s} value={s}>{s.replace(/_/g, " ")}</SelectOption>
                ))}
              </Select>
            )} />
          </Field>
          <Field label="Priority">
            <Controller control={control} name="priority" render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                {PROJECT_PRIORITIES.map((p) => (
                  <SelectOption key={p} value={p}>{p}</SelectOption>
                ))}
              </Select>
            )} />
          </Field>
        </div>

        <Field label="Color">
          <Controller
            control={control}
            name="color"
            render={({ field }) => (
              <div className="flex items-center gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="h-7 w-7 rounded-full border-2"
                    style={{ backgroundColor: c, borderColor: field.value === c ? "var(--ink)" : "transparent" }}
                    onClick={() => field.onChange(c)}
                  />
                ))}
              </div>
            )}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Berth Arrival">
            <Input type="date" {...register("berthArrivalDate")} />
          </Field>
          <Field label="Berth Departure" error={formState.errors.berthDepartureDate?.message}>
            <Input type="date" {...register("berthDepartureDate")} />
          </Field>
        </div>

        <Field label="Port">
          <Input {...register("portName")} />
        </Field>

        <Field label="Client">
          <Controller control={control} name="clientId" render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange} placeholder="None">
              <SelectOption value={NO_CLIENT}>None</SelectOption>
              {(clients ?? []).map((c) => (
                <SelectOption key={c.id} value={c.id}>{c.name}</SelectOption>
              ))}
            </Select>
          )} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Start Date">
            <Input type="date" {...register("startDate")} />
          </Field>
          <Field label="Due Date">
            <Input type="date" {...register("dueDate")} />
          </Field>
        </div>

        <Field label="Budget">
          <Input type="number" min={0} step="0.01" {...register("budget")} />
        </Field>

        <Field label="Description">
          <Textarea rows={3} {...register("description")} />
        </Field>
      </form>
    </Drawer>
  );
}
