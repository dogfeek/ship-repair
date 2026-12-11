import { useEffect, useState } from "react";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { Field } from "@/components/ui/Field.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/language.tsx";
import { useCreateTechnician, useTeamMembers } from "@/api/team-members.ts";
import { UserPlus, Clock } from "lucide-react";

export function AddTechnicianDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { lang, t } = useLanguage();
  const createTechnician = useCreateTechnician();
  const { data: teamMembers = [] } = useTeamMembers();

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [department, setDepartment] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  const resetForm = () => {
    setName("");
    setUsername("");
    setPassword("");
    setEmployeeCode("");
    setDepartment("");
    setPhone("");
    setEmail("");
  };

  useEffect(() => {
    if (open) {
      resetForm();
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createTechnician.isPending) return;
    if (!name.trim()) {
      toast.error(lang === "th" ? "กรุณากรอกชื่อช่าง (Technician Name is required)" : "Please enter technician name");
      return;
    }
    if (!username.trim()) {
      toast.error(lang === "th" ? "กรุณากรอกชื่อผู้ใช้ (Username is required)" : "Please enter username");
      return;
    }
    if (password.length < 8) {
      toast.error(lang === "th" ? "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร" : "Password must be at least 8 characters");
      return;
    }

    let parsedEmployeeCode: number | undefined;
    const trimmedCode = employeeCode.trim();
    if (trimmedCode) {
      const codeNum = Number(trimmedCode);
      if (!/^\d+$/.test(trimmedCode) || !Number.isSafeInteger(codeNum) || codeNum < 1 || codeNum > 2147483647) {
        toast.error(
          lang === "th"
            ? "รหัสพนักงานต้องเป็นตัวเลขจำนวนเต็มบวกไม่เกิน 2,147,483,647"
            : "Employee code must be a positive integer (max 2,147,483,647)",
        );
        return;
      }
      parsedEmployeeCode = codeNum;
      const normalizedNewCode = String(codeNum);
      if (
        teamMembers.some((m) => {
          const raw = String(m.employeeCode ?? m.profile?.employeeCode ?? "").trim();
          const normalizedExisting = /^\d+$/.test(raw) ? String(Number(raw)) : raw;
          return normalizedExisting === normalizedNewCode;
        })
      ) {
        toast.error(
          lang === "th"
            ? `รหัสพนักงาน "${trimmedCode}" มีอยู่ในระบบแล้ว`
            : `Employee code "${trimmedCode}" already exists`,
        );
        return;
      }
    }

    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      toast.error(lang === "th" ? "รูปแบบอีเมลไม่ถูกต้อง" : "Please enter a valid email address");
      return;
    }

    try {
      await createTechnician.mutateAsync({
        name: name.trim(),
        username: username.trim(),
        password,
        employeeCode: parsedEmployeeCode,
        department: department.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
      });

      toast.success(
        lang === "th"
          ? `เพิ่มช่าง ${name} เข้าสู่ระบบเรียบร้อย`
          : `Technician ${name} added successfully`,
      );
      resetForm();
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      toast.error(
        msg ||
          (lang === "th" ? "เกิดข้อผิดพลาดในการเพิ่มช่าง" : "Failed to add technician"),
      );
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      width="640px"
      title={lang === "th" ? "👷 เพิ่มช่างเทคนิคใหม่" : "👷 Add New Technician"}
      subtitle={
        lang === "th"
          ? "บันทึกข้อมูลช่างใหม่เข้าสู่ทีมปฏิบัติงาน พร้อมบัญชีเข้าใช้งานแอปช่าง"
          : "Register a new technician with mobile app login credentials"
      }
      footer={({ requestClose }) => (
        <div className="flex w-full items-center justify-between">
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-ink-muted">
            <Clock className="h-3.5 w-3.5 text-accent" />
            <span>
              {lang === "th"
                ? "ตารางเวลางานเริ่มต้น: 08:00 - 17:00 น."
                : "Default Working Hours: 08:00 - 17:00"}
            </span>
          </div>
          <div className="flex items-center gap-2.5 ml-auto">
            <Button
              type="button"
              variant="ghost"
              onClick={requestClose}
              disabled={createTechnician.isPending}
              className="text-[13px] h-9 px-4"
            >
              {t.common.cancel}
            </Button>
            <Button
              type="submit"
              form="add-technician-form"
              disabled={createTechnician.isPending}
              className="gap-2 bg-accent hover:bg-accent/90 text-white text-[13px] font-semibold h-9 px-5 shadow-sm"
            >
              <UserPlus className="h-4 w-4" />
              {createTechnician.isPending
                ? t.common.saving
                : (lang === "th" ? "บันทึกข้อมูลช่างใหม่" : "Save Technician")}
            </Button>
          </div>
        </div>
      )}
    >
      <form id="add-technician-form" noValidate onSubmit={handleSubmit} className="space-y-4">
        <Field label={lang === "th" ? "ชื่อ - นามสกุล ช่างเทคนิค *" : "Technician Name *"} required>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={lang === "th" ? "เช่น ช่างเอก ชัยชนะ" : "e.g. John Miller"}
            required
            autoFocus
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={lang === "th" ? "ชื่อผู้ใช้ (Username) *" : "Username *"} required>
            <Input
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. tech.aek"
              className="font-[Arial,Helvetica,sans-serif] normal-case tracking-normal"
              required
            />
          </Field>

          <Field label={lang === "th" ? "รหัสผ่าน (อย่างน้อย 8 ตัว) *" : "Password (min 8 chars) *"} required>
            <Input
              type="password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="font-[Arial,Helvetica,sans-serif] normal-case tracking-normal"
              required
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label={lang === "th" ? "รหัสพนักงาน (ตัวเลข)" : "Employee Code (Number)"} hint={lang === "th" ? "เช่น 261101 (ใช้สร้าง Job Code)" : "Used for Job Codes"}>
            <Input
              type="number"
              min="1"
              step="1"
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value)}
              placeholder="261101"
            />
          </Field>

          <Field label={lang === "th" ? "แผนก (Department)" : "Department"}>
            <Input
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder={lang === "th" ? "เช่น Marine Mechanical" : "e.g. Marine Mechanical"}
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label={lang === "th" ? "เบอร์โทรศัพท์ติดต่อ" : "Phone Number"}>
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+66 81 234 5678"
            />
          </Field>

          <Field label={lang === "th" ? "อีเมล" : "Email"}>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
            />
          </Field>
        </div>
      </form>
    </Drawer>
  );
}
