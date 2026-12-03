import { useEffect, useMemo, useRef, useState } from "react";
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
import { TagInput } from "@/components/ui/TagInput.tsx";
import { applyServerFieldErrors } from "@/lib/form-errors.ts";
import { useCreateClient, useUpdateClient, CLIENT_STATUSES, PIPELINE_STAGES, type Client } from "@/api/clients.ts";
import { useTeamMembers } from "@/api/team-members.ts";
import { ApiError } from "@/api/client.ts";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import { Building2, Briefcase, FileText } from "lucide-react";

const NO_ONE = "__none__";

const baseSchema = z.object({
  name: z.string().trim().min(1, "Client name is required (กรุณากรอกชื่อลูกค้า/ตัวแทน)"),
  companyName: z.string().optional(),
  email: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
      message: "Please enter a valid email address (รูปแบบอีเมลไม่ถูกต้อง)",
    }),
  phone: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  country: z.string().optional(),
  website: z
    .string()
    .trim()
    .refine(
      (val) => {
        if (!val) return true;
        try {
          const u = new URL(val);
          return u.protocol === "http:" || u.protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "กรุณาระบุ URL ที่ถูกต้อง (ขึ้นต้นด้วย http:// หรือ https://)" },
    )
    .optional(),
  industry: z.string().optional(),
  status: z.enum(CLIENT_STATUSES),
  pipelineStage: z.enum(PIPELINE_STAGES),
  tags: z.array(z.string()),
  assignedTo: z.string(),
  dealValue: z.preprocess(
    (v) => (v === "" || v === undefined ? undefined : Number(v)),
    z
      .number({ invalid_type_error: "Deal value must be a valid number" })
      .finite("Deal value must be a valid number")
      .min(0, "Deal value cannot be negative")
      .optional(),
  ),
  source: z.string().optional(),
  notes: z.string().optional(),
});

const schema = baseSchema.refine(
  (data) => {
    return Boolean(data.phone?.trim() || data.email?.trim());
  },
  {
    message: "กรุณาระบุช่องทางติดต่ออย่างน้อย 1 ช่องทาง (เบอร์โทรศัพท์ หรือ อีเมล)",
    path: ["phone"],
  },
);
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
  const { hasPermission } = useCurrentUser();
  const canReadTeamMembers = hasPermission(PERMISSIONS.TEAM_MEMBERS_READ);
  const { data: teamMembers } = useTeamMembers({ enabled: canReadTeamMembers });
  const createClient = useCreateClient();
  const updateClient = useUpdateClient(client?.id ?? "");
  const isEditing = !!client;

  const [formError, setFormError] = useState<string | null>(null);

  const people = useMemo(() => (teamMembers ?? []).filter((m) => m.isActive), [teamMembers]);

  const { register, handleSubmit, reset, control, setError, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULTS,
  });

  const initializedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      initializedKeyRef.current = null;
      return;
    }
    const sessionKey = client?.id ?? "__new__";
    if (initializedKeyRef.current === sessionKey) return;
    initializedKeyRef.current = sessionKey;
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
            dealValue:
              client.dealValue != null && String(client.dealValue) !== ""
                ? Number(client.dealValue)
                : undefined,
            source: client.source ?? "",
            notes: client.notes ?? "",
          }
        : DEFAULTS,
    );
  }, [open, client, reset]);

  const isPending = createClient.isPending || updateClient.isPending;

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
    setFormError(null);
    const optStr = (v?: string) => {
      const trimmed = v?.trim();
      return trimmed ? trimmed : undefined;
    };
    const editOptStr = (v?: string) => {
      const trimmed = v?.trim();
      return trimmed ? trimmed : null;
    };
    try {
      if (isEditing) {
        await updateClient.mutateAsync({
          ...values,
          companyName: editOptStr(values.companyName),
          email: editOptStr(values.email),
          phone: editOptStr(values.phone),
          address: editOptStr(values.address),
          city: editOptStr(values.city),
          country: editOptStr(values.country),
          website: editOptStr(values.website),
          industry: editOptStr(values.industry),
          source: editOptStr(values.source),
          notes: editOptStr(values.notes),
          assignedTo: values.assignedTo === NO_ONE ? null : values.assignedTo,
          dealValue: values.dealValue ?? null,
        });
        toast.success(lang === "th" ? "บันทึกการแก้ไขข้อมูลลูกค้าเรียบร้อย" : "Client updated");
      } else {
        await createClient.mutateAsync({
          ...values,
          companyName: optStr(values.companyName),
          email: optStr(values.email),
          phone: optStr(values.phone),
          address: optStr(values.address),
          city: optStr(values.city),
          country: optStr(values.country),
          website: optStr(values.website),
          industry: optStr(values.industry),
          source: optStr(values.source),
          notes: optStr(values.notes),
          assignedTo: values.assignedTo === NO_ONE ? undefined : values.assignedTo,
        });
        toast.success(lang === "th" ? "เพิ่มข้อมูลลูกค้าใหม่เรียบร้อย" : "Client created");
      }
      onOpenChange(false);
    } catch (err) {
      const serverMessages = applyServerFieldErrors(err, Object.keys(baseSchema.shape), setError);
      if (serverMessages) {
        setFormError(serverMessages.join("; "));
      } else {
        toast.error(err instanceof ApiError ? err.message : (lang === "th" ? "เกิดข้อผิดพลาดในการบันทึก" : "Something went wrong"));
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
          : (lang === "th" ? "🏢 เพิ่มลูกค้าใหม่" : "🏢 New Client")
      }
      subtitle={lang === "th" ? "บันทึกข้อมูลติดต่อ บริษัท และรายละเอียดลูกค้า" : "Client or prospect company profile."}
      width="660px"
      dirty={formState.isDirty}
      footer={({ requestClose }) => (
        <div className="flex w-full items-center justify-end gap-2.5">
          <Button variant="ghost" onClick={requestClose} disabled={isPending} className="text-[13px] h-9.5 px-4">
            {t.common.cancel}
          </Button>
          <Button
            variant="primary"
            onClick={handleSubmit(onSubmit, onInvalid)}
            disabled={isPending}
            className="gap-2 bg-accent hover:bg-accent/90 text-white text-[13px] font-semibold h-9.5 px-5 shadow-sm"
          >
            {isPending ? t.common.saving : isEditing ? t.common.save : t.common.new}
          </Button>
        </div>
      )}
    >
      <form noValidate className="space-y-5" onSubmit={handleSubmit(onSubmit, onInvalid)}>
        <FormAlert message={formError} />

        {/* Section 1: ข้อมูลบริษัท & ผู้ติดต่อ */}
        <div className="space-y-3 rounded-(--radius-lg) border border-line/70 bg-surface-subtle/30 p-4">
          <div className="flex items-center gap-2 pb-1 border-b border-line/50">
            <Building2 className="h-4 w-4 text-accent" />
            <h3 className="text-[13px] font-bold text-ink">
              {lang === "th" ? "ข้อมูลบริษัท & ผู้ติดต่อ" : "Company & Contact Information"}
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label={lang === "th" ? "ชื่อลูกค้า / ตัวแทน *" : "Contact Name *"} required error={formState.errors.name?.message} className="col-span-2">
              <Input autoFocus placeholder={lang === "th" ? "เช่น คุณสมเกียรติ พงษ์ศิริ" : "e.g. John Doe"} {...register("name")} />
            </Field>

            <Field label={lang === "th" ? "ชื่อบริษัท / สายการเดินเรือ" : "Company / Shipping Line"} className="col-span-2">
              <Input placeholder={lang === "th" ? "เช่น บจก. สยามมารีน โลจิสติกส์" : "e.g. Siam Marine Logistics Co., Ltd."} {...register("companyName")} />
            </Field>

            <Field
              label={lang === "th" ? "อีเมลติดต่อ" : "Email"}
              hint={lang === "th" ? "ระบุอีเมลหรือเบอร์โทรศัพท์อย่างน้อย 1 ช่องทาง" : "Provide email or phone"}
              error={formState.errors.email?.message}
            >
              <Input type="email" placeholder="contact@company.com" {...register("email")} />
            </Field>

            <Field
              label={lang === "th" ? "เบอร์โทรศัพท์" : "Phone"}
              hint={lang === "th" ? "เช่น 081-234-5678" : "e.g. +66 81 234 5678"}
              error={formState.errors.phone?.message}
            >
              <Input placeholder="+66 81 234 5678" {...register("phone")} />
            </Field>

            <Field label={lang === "th" ? "ที่อยู่สำนักงาน" : "Address"} className="col-span-2">
              <Input placeholder={lang === "th" ? "เลขที่ อาคาร ถนน แขวง/ตำบล" : "Street address"} {...register("address")} />
            </Field>

            <Field label={lang === "th" ? "เมือง / จังหวัด" : "City"}>
              <Input placeholder={lang === "th" ? "สมุทรปราการ" : "Bangkok"} {...register("city")} />
            </Field>

            <Field label={lang === "th" ? "ประเทศ" : "Country"}>
              <Input placeholder={lang === "th" ? "ไทย" : "Thailand"} {...register("country")} />
            </Field>

            <Field label={lang === "th" ? "เว็บไซต์" : "Website"} error={formState.errors.website?.message}>
              <Input placeholder="https://..." {...register("website")} />
            </Field>

            <Field label={lang === "th" ? "ประเภทธุรกิจ / อุตสาหกรรม" : "Industry"}>
              <Input placeholder={lang === "th" ? "เช่น การขนส่งสินค้าทางเรือ, ประมง" : "e.g. Commercial Shipping"} {...register("industry")} />
            </Field>
          </div>
        </div>

        {/* Section 2: สถานะและการขาย */}
        <div className="space-y-3 rounded-(--radius-lg) border border-line/70 bg-surface-subtle/30 p-4">
          <div className="flex items-center gap-2 pb-1 border-b border-line/50">
            <Briefcase className="h-4 w-4 text-accent" />
            <h3 className="text-[13px] font-bold text-ink">
              {lang === "th" ? "สถานะการขาย & ผู้ดูแลบัญชี" : "Sales Pipeline & Account"}
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label={lang === "th" ? "สถานะลูกค้า" : "Client Status"}>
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

            <Field label={lang === "th" ? "ขั้นตอนในกระบวนการขาย" : "Pipeline Stage"}>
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

            <Field label={lang === "th" ? "ผู้ดูแลบัญชีลูกค้า" : "Assigned To"}>
              <Controller
                control={control}
                name="assignedTo"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange} placeholder={lang === "th" ? "ยังไม่ระบุ" : "Unassigned"}>
                    <SelectOption value={NO_ONE}>{lang === "th" ? "ยังไม่ระบุ" : "Unassigned"}</SelectOption>
                    {people.map((m) => (
                      <SelectOption key={m.id} value={m.id}>
                        {m.name}
                      </SelectOption>
                    ))}
                  </Select>
                )}
              />
            </Field>

            <Field
              label={lang === "th" ? "มูลค่าสัญญาคาดการณ์ (บาท)" : "Deal Value (THB)"}
              error={formState.errors.dealValue?.message}
            >
              <Input type="number" min={0} step="0.01" placeholder="0.00" {...register("dealValue")} />
            </Field>
          </div>
        </div>

        {/* Section 3: แท็กและบันทึกเพิ่มเติม */}
        <div className="space-y-3 rounded-(--radius-lg) border border-line/70 bg-surface-subtle/30 p-4">
          <div className="flex items-center gap-2 pb-1 border-b border-line/50">
            <FileText className="h-4 w-4 text-accent" />
            <h3 className="text-[13px] font-bold text-ink">
              {lang === "th" ? "แท็ก & บันทึกเพิ่มเติม" : "Tags & Remarks"}
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label={lang === "th" ? "แหล่งที่มาลูกค้า" : "Source"}>
              <Input placeholder={lang === "th" ? "เช่น ลูกค้าเก่าแนะนำ, งานจัดแสดง" : "e.g. Referral"} {...register("source")} />
            </Field>

            <Field label={lang === "th" ? "แท็ก / ป้ายกำกับ" : "Tags"}>
              <Controller control={control} name="tags" render={({ field }) => <TagInput value={field.value} onChange={field.onChange} />} />
            </Field>

            <Field label={lang === "th" ? "บันทึกเพิ่มเติม" : "Notes"} className="col-span-2">
              <Textarea rows={2} placeholder={lang === "th" ? "ระบุรายละเอียดข้อกำหนดเฉพาะของลูกค้า..." : "Notes..."} {...register("notes")} />
            </Field>
          </div>
        </div>
      </form>
    </Drawer>
  );
}
