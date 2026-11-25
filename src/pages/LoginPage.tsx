import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/Button.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { Field } from "@/components/ui/Field.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { LanguageToggleLight } from "@/components/ui/LanguageToggle.tsx";
import { ApiError } from "@/api/client.ts";
import { BrandLogo } from "@/components/ui/BrandLogo.tsx";
import loginCruiseImage from "@/assets/login-cruise.jpg";

const schema = z.object({
  username: z.string().trim().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});
type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const { lang } = useLanguage();
  const { login, isAuthenticated, isLoading } = useCurrentUser();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);

  const HIGHLIGHTS = lang === "th" ? [
    "ติดตามและบันทึกประวัติการซ่อมบำรุงเรือ",
    "จัดการใบสั่งงานและช่างผู้รับผิดชอบ",
    "ประวัติลูกค้าและหมวดหมู่งานซ่อมบำรุง",
  ] : [
    "Vessel & repair project tracking",
    "Work order & technician task management",
    "Client records & work type categories",
  ];

  const { register, handleSubmit, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { username: "", password: "" },
  });

  // Always land on the app's first page after signing in -- never resume
  // whatever page the previous session happened to end on.
  if (!isLoading && isAuthenticated) {
    return <Navigate to="/vessels" replace />;
  }

  const onSubmit = async (values: FormValues) => {
    // Don't race the shared-cookie SSO check that runs on first paint.
    if (isLoading) return;
    try {
      await login(values.username, values.password);
      navigate("/vessels", { replace: true });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Login failed");
    }
  };

  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-[1.02fr_0.98fr]">
      {/* Form side -- 60% off-white canvas, navy ink, turquoise accents. */}
      <div className="flex min-h-screen flex-col px-6 py-7 sm:px-10 lg:px-16">
        <header className="flex items-center justify-between">
          <BrandLogo size="md" />
          <LanguageToggleLight />
        </header>

        <main className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[400px]">
            <span className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent-tint px-3 py-1 font-label text-[10px] font-medium uppercase tracking-[0.16em] text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-focus-ring" />
              {lang === "th" ? "ระบบจัดการงานซ่อมเรือ" : "Ship Repair System"}
            </span>

            <h1 className="mt-4 font-display text-[46px] sm:text-[54px] font-normal leading-[0.96] tracking-[0.01em] text-ink">
              {lang === "th" ? "ยินดีต้อนรับ" : "Welcome back"}
            </h1>
            <p className="mt-3 max-w-[340px] text-sm leading-relaxed text-ink-muted">
              {lang === "th"
                ? "เข้าสู่ระบบเพื่อจัดการข้อมูลเรือ โครงการซ่อม และใบสั่งงาน"
                : "Sign in to manage vessels, repair projects, and work orders."}
            </p>

            <form className="mt-8 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
              <Field label={lang === "th" ? "ชื่อผู้ใช้งาน" : "Username"} error={formState.errors.username?.message}>
                <div className="relative">
                  <UserRound
                    className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
                    aria-hidden="true"
                  />
                  <Input
                    autoComplete="username"
                    autoFocus
                    aria-label="Username"
                    aria-invalid={Boolean(formState.errors.username)}
                    className="h-12 rounded-full border-line-strong bg-surface pl-11 pr-4"
                    placeholder={lang === "th" ? "กรอกชื่อผู้ใช้งาน" : "Your username"}
                    {...register("username")}
                  />
                </div>
              </Field>

              <Field label={lang === "th" ? "รหัสผ่าน" : "Password"} error={formState.errors.password?.message}>
                <div className="relative">
                  <LockKeyhole
                    className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
                    aria-hidden="true"
                  />
                  <Input
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    aria-label="Password"
                    aria-invalid={Boolean(formState.errors.password)}
                    className="h-12 rounded-full border-line-strong bg-surface pl-11 pr-12"
                    placeholder={lang === "th" ? "กรอกรหัสผ่าน" : "Your password"}
                    {...register("password")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-faint transition-colors hover:bg-chrome hover:text-ink"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </Field>

              <Button
                type="submit"
                variant="primary"
                className="mt-2 h-12 w-full rounded-full text-sm"
                disabled={formState.isSubmitting || isLoading}
              >
                {isLoading
                  ? (lang === "th" ? "กำลังตรวจสอบเซสชัน…" : "Checking session…")
                  : formState.isSubmitting
                  ? (lang === "th" ? "กำลังเข้าสู่ระบบ…" : "Signing in…")
                  : (lang === "th" ? "เข้าสู่ระบบ" : "Sign in")}
                {!formState.isSubmitting && !isLoading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
              </Button>
            </form>

            <p className="mt-6 text-center text-xs leading-relaxed text-ink-faint">
              {lang === "th" ? "ต้องการสิทธิ์ใช้งาน? ติดต่อผู้ดูแลระบบ" : "Need access? Contact your system administrator."}
            </p>
          </div>
        </main>

        <footer className="flex items-center gap-2 text-[11px] text-ink-faint">
          <ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          Secure access · Ship Repair Management
        </footer>
      </div>

      {/* Image side -- the 30% deep navy and 10% turquoise live here. */}
      <aside className="relative hidden min-h-screen overflow-hidden lg:block">
        <img
          src={loginCruiseImage}
          alt="Cruise ship sailing in the Mediterranean"
          className="absolute inset-0 h-full w-full object-cover object-[56%_55%]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-navbar via-navbar/70 to-navbar/10" />

        <div className="relative flex h-full flex-col justify-between p-10 xl:p-14">
          <span className="self-end rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 font-label text-[10px] font-medium uppercase tracking-[0.16em] text-white/80 backdrop-blur-sm">
            Ship & Equipment Maintenance
          </span>

          <div className="max-w-[420px]">
            <span aria-hidden="true" className="block h-1 w-12 rounded-full bg-focus-ring" />
            <h2 className="mt-5 font-display text-[40px] font-normal leading-[1.0] tracking-[0.01em] text-white xl:text-[46px]">
              Vessel & Equipment
              <br />
              Repair Management
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-white/80">
              Track vessel visits, organize maintenance work orders, and assign repair technicians to jobs.
            </p>

            <ul className="mt-8 space-y-3">
              {HIGHLIGHTS.map((item) => (
                <li key={item} className="flex items-start gap-3 text-[13px] text-white/90">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-focus-ring/15 text-focus-ring">
                    <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <a
            href="https://commons.wikimedia.org/wiki/File:Anthem_of_the_Seas_-_Cruise_Ship_in_Palma_de_Mallorca.jpg"
            target="_blank"
            rel="noreferrer"
            className="text-[10px] tracking-wide text-white/50 transition-colors hover:text-white/80"
          >
            Photo: Javier Pérez Montes · CC BY-SA 4.0
          </a>
        </div>
      </aside>
    </div>
  );
}
