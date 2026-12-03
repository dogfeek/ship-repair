import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { Field } from "@/components/ui/Field.tsx";
import { FormAlert } from "@/components/ui/FormAlert.tsx";
import { applyServerFieldErrors } from "@/lib/form-errors.ts";
import { useCreateWorkType, useUpdateWorkType, useWorkTypes, type WorkType } from "@/api/work-types.ts";
import { ApiError } from "@/api/client.ts";
import { useLanguage } from "@/contexts/language.tsx";

const schema = z.object({
  code: z.preprocess(
    (v) => (v === "" || v === undefined ? undefined : Number(v)),
    z
      .number({ invalid_type_error: "Code must be a number", required_error: "Code is required" })
      .int("Must be a whole number")
      .min(1, "Code must be at least 1")
      .max(2147483647, "Code is too large"),
  ),
  name: z.string().trim().min(1, "Work type name is required"),
});
type FormValues = z.infer<typeof schema>;

export function WorkTypeDrawer({ open, onOpenChange, workType }: { open: boolean; onOpenChange: (open: boolean) => void; workType?: WorkType | null }) {
  const { lang, t } = useLanguage();
  const { data: existingWorkTypes = [] } = useWorkTypes();
  const createWorkType = useCreateWorkType();
  const updateWorkType = useUpdateWorkType(workType?.id ?? "");
  const isEditing = !!workType;

  const [formError, setFormError] = useState<string | null>(null);

  const { register, handleSubmit, reset, setError, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { code: undefined, name: "" },
  });

  const initializedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      initializedKeyRef.current = null;
      return;
    }
    const sessionKey = workType?.id ?? "__new__";
    if (initializedKeyRef.current === sessionKey) return;
    initializedKeyRef.current = sessionKey;
    setFormError(null);
    reset(workType ? { code: workType.code, name: workType.name } : { code: undefined, name: "" });
  }, [open, workType, reset]);

  const isPending = createWorkType.isPending || updateWorkType.isPending;

  const onSubmit = async (values: FormValues) => {
    if (isPending) return;
    setFormError(null);
    const dupCode = existingWorkTypes.find(
      (wt) => wt.id !== workType?.id && wt.code === values.code,
    );
    if (dupCode) {
      setError("code", {
        message: lang === "th" ? `รหัส ${values.code} ถูกใช้งานแล้ว` : `Code ${values.code} is already in use`,
      });
      return;
    }
    const normalizedName = values.name.trim().toLowerCase();
    const dupName = existingWorkTypes.find(
      (wt) => wt.id !== workType?.id && wt.name.trim().toLowerCase() === normalizedName,
    );
    if (dupName) {
      setError("name", {
        message: lang === "th" ? `ชื่อ "${values.name.trim()}" มีอยู่ในระบบแล้ว` : `Name "${values.name.trim()}" already exists`,
      });
      return;
    }
    try {
      if (isEditing) {
        await updateWorkType.mutateAsync(values);
        toast.success("Work type updated");
      } else {
        await createWorkType.mutateAsync(values);
        toast.success("Work type created");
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
          ? (lang === "th" ? `✏️ แก้ไขประเภทงาน: ${workType?.name || ""}` : `✏️ Edit Work Type: ${workType?.name || ""}`)
          : (lang === "th" ? "➕ เพิ่มประเภทงานใหม่" : "New Work Type")
      }
      subtitle={lang === "th" ? "กำหนดประเภทและรหัสงานสำหรับจำแนกใบสั่งงาน" : "Work type taxonomy."}
      width="440px"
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
      <form noValidate className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
        <FormAlert message={formError} />
        <Field label={lang === "th" ? "รหัสตัวเลข (Code)" : "Code"} required error={formState.errors.code?.message}>
          <Input type="number" min={1} step="1" placeholder="e.g. 101" {...register("code")} />
        </Field>
        <Field label={lang === "th" ? "ชื่อประเภทงาน (Name)" : "Name"} required error={formState.errors.name?.message}>
          <Input autoFocus placeholder={lang === "th" ? "ระบุชื่อประเภทงาน (เช่น งานกลึงเพลา, งานเชื่อม)" : "e.g. Mechanical Overhaul"} {...register("name")} />
        </Field>
      </form>
    </Drawer>
  );
}
