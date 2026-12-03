import { useEffect, useState } from "react";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { Field } from "@/components/ui/Field.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/language.tsx";
import { useCreateTechnician, useTeamMembers } from "@/api/team-members.ts";
import { UserPlus, Clock, Sparkles } from "lucide-react";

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
  const [employeeCode, setEmployeeCode] = useState("");
  const [roleTitleTh, setRoleTitleTh] = useState("");
  const [specializationTh, setSpecializationTh] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [skillsRaw, setSkillsRaw] = useState("");
  const [years, setYears] = useState("");

  const resetForm = () => {
    setName("");
    setEmployeeCode("");
    setRoleTitleTh("");
    setSpecializationTh("");
    setPhone("");
    setEmail("");
    setSkillsRaw("");
    setYears("");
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
    if (!employeeCode.trim()) {
      toast.error(lang === "th" ? "กรุณาระบุรหัสพนักงานช่าง (Employee Code is required)" : "Please enter employee code");
      return;
    }
    const normalizedCode = employeeCode.trim().toLowerCase();
    if (teamMembers.some((m) => (m.profile?.employeeCode ?? "").trim().toLowerCase() === normalizedCode)) {
      toast.error(
        lang === "th"
          ? `รหัสพนักงาน "${employeeCode.trim()}" มีอยู่ในระบบแล้ว`
          : `Employee code "${employeeCode.trim()}" already exists`,
      );
      return;
    }
    if (!roleTitleTh.trim() && !specializationTh.trim()) {
      toast.error(lang === "th" ? "กรุณาระบุตำแหน่งหรือความชำนาญการของช่าง" : "Please specify technician role or specialization");
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      toast.error(lang === "th" ? "รูปแบบอีเมลไม่ถูกต้อง" : "Please enter a valid email address");
      return;
    }
    let parsedYears: number | undefined;
    if (years.trim() !== "") {
      const yNum = Number(years.trim());
      if (!Number.isFinite(yNum) || yNum < 0) {
        toast.error(
          lang === "th" ? "ประสบการณ์ (ปี) ต้องเป็นตัวเลขที่ไม่ติดลบ" : "Years of experience must be a valid non-negative number",
        );
        return;
      }
      parsedYears = yNum;
    }

    const skills = skillsRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      await createTechnician.mutateAsync({
        name: name.trim(),
        employeeCode: employeeCode.trim() || undefined,
        roleTitleTh: roleTitleTh.trim(),
        specializationTh: specializationTh.trim(),
        skills: skills.length > 0 ? skills : undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        yearsOfExperience: parsedYears,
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
          ? "บันทึกข้อมูลช่างใหม่เข้าสู่ทีมปฏิบัติงาน พร้อมจัดสรรกะงาน 08:00 - 17:00 น."
          : "Register a new technician to crew roster with 08:00 - 17:00 shift availability"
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
      <form id="add-technician-form" onSubmit={handleSubmit} className="space-y-4">
        <Field label={lang === "th" ? "ชื่อ - นามสกุล ช่างเทคนิค *" : "Technician Name *"}>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={lang === "th" ? "เช่น ช่างเอก ชัยชนะ หรือ ช่างโต้ง" : "e.g. John Miller"}
            required
            autoFocus
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={lang === "th" ? "รหัสพนักงาน *" : "Employee Code *"} required hint={lang === "th" ? "เช่น 261101 (ใช้สร้าง Job Code)" : "Used for Job Codes"}>
            <Input
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value)}
              placeholder="261101"
              required
            />
          </Field>

          <Field label={lang === "th" ? "ประสบการณ์ (ปี)" : "Years of Experience"}>
            <Input
              type="number"
              min="0"
              value={years}
              onChange={(e) => setYears(e.target.value)}
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label={lang === "th" ? "ตำแหน่ง / บทบาท" : "Role / Position"}>
            <Input
              value={roleTitleTh}
              onChange={(e) => setRoleTitleTh(e.target.value)}
              placeholder={lang === "th" ? "เช่น ช่างเครื่องกลเรือ, ช่างไฟฟ้าเรือ" : "e.g. Marine Mechanical Tech"}
            />
          </Field>

          <Field label={lang === "th" ? "ความเชี่ยวชาญเฉพาะทาง" : "Specialization"}>
            <Input
              value={specializationTh}
              onChange={(e) => setSpecializationTh(e.target.value)}
              placeholder={lang === "th" ? "เช่น ซ่อมโอเวอร์ฮอลเครื่องยนต์หลัก" : "e.g. Engine Overhaul"}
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

        <Field label={lang === "th" ? "ทักษะความสามารถ (คั่นด้วยจุลภาค , )" : "Skills (comma separated)"}>
          <Input
            value={skillsRaw}
            onChange={(e) => setSkillsRaw(e.target.value)}
            placeholder={lang === "th" ? "เช่น Shaft Alignment, Valve Reseal, SMAW Welding" : "Shaft Alignment, Valve Reseal"}
          />
        </Field>
      </form>
    </Drawer>
  );
}
