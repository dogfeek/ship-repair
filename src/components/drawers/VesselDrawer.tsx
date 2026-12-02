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
import { useCreateVessel, useUpdateVessel, type Vessel } from "@/api/vessels.ts";
import { ApiError } from "@/api/client.ts";
import { useLanguage } from "@/contexts/language.tsx";

const schema = z.object({ name: z.string().trim().min(1, "Vessel name is required") });
type FormValues = z.infer<typeof schema>;

export function VesselDrawer({ open, onOpenChange, vessel }: { open: boolean; onOpenChange: (open: boolean) => void; vessel?: Vessel | null }) {
  const { lang, t } = useLanguage();
  const createVessel = useCreateVessel();
  const updateVessel = useUpdateVessel(vessel?.id ?? "");
  const isEditing = !!vessel;

  const [formError, setFormError] = useState<string | null>(null);

  const { register, handleSubmit, reset, setError, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "" },
  });

  const initializedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      initializedKeyRef.current = null;
      return;
    }
    const sessionKey = vessel?.id ?? "__new__";
    if (initializedKeyRef.current === sessionKey) return;
    initializedKeyRef.current = sessionKey;
    setFormError(null);
    reset({ name: vessel?.name ?? "" });
  }, [open, vessel, reset]);

  const isPending = createVessel.isPending || updateVessel.isPending;

  const onSubmit = async (values: FormValues) => {
    if (isPending) return;
    setFormError(null);
    try {
      if (isEditing) {
        await updateVessel.mutateAsync(values);
        toast.success("Vessel updated");
      } else {
        await createVessel.mutateAsync(values);
        toast.success("Vessel created");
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
          ? (lang === "th" ? `✏️ แก้ไขข้อมูลเรือ: ${vessel?.name || ""}` : `✏️ Edit Vessel: ${vessel?.name || ""}`)
          : (lang === "th" ? "➕ เพิ่มเรือลำใหม่" : "New Vessel")
      }
      subtitle={lang === "th" ? "บันทึกชื่อเรือเข้าสู่ระบบเพื่อเปิดโครงการซ่อม" : "A vessel in the fleet."}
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
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
        <FormAlert message={formError} />
        <Field label={lang === "th" ? "ชื่อเรือ" : "Name"} required error={formState.errors.name?.message}>
          <Input autoFocus placeholder={lang === "th" ? "ระบุชื่อเรือ (เช่น MV Ocean Star)" : "Vessel name"} {...register("name")} />
        </Field>
      </form>
    </Drawer>
  );
}
