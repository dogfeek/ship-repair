import { useEffect, useMemo, useState } from "react";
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
import { TagInput } from "@/components/ui/TagInput.tsx";
import { applyServerFieldErrors } from "@/lib/form-errors.ts";
import { useCreateClient, useUpdateClient, CLIENT_STATUSES, PIPELINE_STAGES, type Client } from "@/api/clients.ts";
import { useTeamMembers } from "@/api/team-members.ts";
import { ApiError } from "@/api/client.ts";
import { useLanguage } from "@/contexts/language.tsx";

const NO_ONE = "__none__";

const schema = z.object({
  name: z.string().trim().min(1, "Client name is required"),
  companyName: z.string().optional(),
  email: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
      message: "Please enter a valid email address",
    }),
  phone: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  country: z.string().optional(),
  website: z.string().optional(),
  industry: z.string().optional(),
  status: z.enum(CLIENT_STATUSES),
  pipelineStage: z.enum(PIPELINE_STAGES),
  tags: z.array(z.string()),
  assignedTo: z.string(),
  dealValue: z.preprocess(
    (v) => (v === "" || v === undefined ? undefined : Number(v)),
    z.number({ invalid_type_error: "Deal value must be a valid number" }).min(0, "Deal value cannot be negative").optional(),
  ),
  source: z.string().optional(),
  notes: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const DEFAULTS: FormValues = {
  name: "",
  companyName: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  country: "",
  website: "",
  industry: "",
  status: "lead",
  pipelineStage: "new",
  tags: [],
  assignedTo: NO_ONE,
  dealValue: undefined,
  source: "",
  notes: "",
};

export function ClientDrawer({ open, onOpenChange, client }: { open: boolean; onOpenChange: (open: boolean) => void; client?: Client | null }) {
  const { lang, t } = useLanguage();
  const { data: teamMembers } = useTeamMembers();
  const createClient = useCreateClient();
  const updateClient = useUpdateClient(client?.id ?? "");
  const isEditing = !!client;

  const [formError, setFormError] = useState<string | null>(null);

  const people = useMemo(() => (teamMembers ?? []).filter((m) => m.isActive), [teamMembers]);

  const { register, handleSubmit, reset, control, setError, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULTS,
  });

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    reset(
      client
        ? {
            name: client.name,
            companyName: client.companyName ?? "",
            email: client.email ?? "",
            phone: client.phone ?? "",
            address: client.address ?? "",
            city: client.city ?? "",
            country: client.country ?? "",
            website: client.website ?? "",
            industry: client.industry ?? "",
            status: client.status,
            pipelineStage: client.pipelineStage,
            tags: client.tags ?? [],
            assignedTo: client.assignedTo ?? NO_ONE,
            dealValue: client.dealValue ? Number(client.dealValue) : undefined,
            source: client.source ?? "",
            notes: client.notes ?? "",
          }
        : DEFAULTS,
    );
  }, [open, client, reset]);

  const isPending = createClient.isPending || updateClient.isPending;

  const onSubmit = async (values: FormValues) => {
    const payload = { ...values, assignedTo: values.assignedTo === NO_ONE ? undefined : values.assignedTo };
    setFormError(null);
    try {
      if (isEditing) {
        await updateClient.mutateAsync(payload);
        toast.success("Client updated");
      } else {
        await createClient.mutateAsync(payload);
        toast.success("Client created");
      }
      onOpenChange(false);
    } catch (err) {
      const serverMessages = applyServerFieldErrors(err, Object.keys(schema.shape), setError);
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
          ? (lang === "th" ? `✏️ แก้ไขข้อมูลลูกค้า: ${client?.name || ""}` : `✏️ Edit Client: ${client?.name || ""}`)
          : (lang === "th" ? "➕ เพิ่มลูกค้าใหม่" : "New Client")
      }
      subtitle={lang === "th" ? "บันทึกข้อมูลติดต่อ บริษัท และรายละเอียดลูกค้า" : "Client or prospect."}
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
          <Field label="Company" className="col-span-2">
            <Input {...register("companyName")} />
          </Field>
          <Field label="Email">
            <Input type="email" {...register("email")} />
          </Field>
          <Field label="Phone">
            <Input {...register("phone")} />
          </Field>
          <Field label="Address" className="col-span-2">
            <Input {...register("address")} />
          </Field>
          <Field label="City">
            <Input {...register("city")} />
          </Field>
          <Field label="Country">
            <Input {...register("country")} />
          </Field>
          <Field label="Website">
            <Input {...register("website")} />
          </Field>
          <Field label="Industry">
            <Input {...register("industry")} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Status">
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  {CLIENT_STATUSES.map((s) => (
                    <SelectOption key={s} value={s}>
                      {s}
                    </SelectOption>
                  ))}
                </Select>
              )}
            />
          </Field>
          <Field label="Pipeline Stage">
            <Controller
              control={control}
              name="pipelineStage"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  {PIPELINE_STAGES.map((s) => (
                    <SelectOption key={s} value={s}>
                      {s}
                    </SelectOption>
                  ))}
                </Select>
              )}
            />
          </Field>
        </div>

        <Field label="Assigned To">
          <Controller
            control={control}
            name="assignedTo"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange} placeholder="Unassigned">
                <SelectOption value={NO_ONE}>Unassigned</SelectOption>
                {people.map((m) => (
                  <SelectOption key={m.id} value={m.id}>
                    {m.name}
                  </SelectOption>
                ))}
              </Select>
            )}
          />
        </Field>

        <Field label="Deal Value">
          <Input type="number" min={0} step="0.01" {...register("dealValue")} />
        </Field>

        <Field label="Tags">
          <Controller control={control} name="tags" render={({ field }) => <TagInput value={field.value} onChange={field.onChange} />} />
        </Field>

        <Field label="Source">
          <Input {...register("source")} />
        </Field>

        <Field label="Notes">
          <Textarea rows={3} {...register("notes")} />
        </Field>
      </form>
    </Drawer>
  );
}
