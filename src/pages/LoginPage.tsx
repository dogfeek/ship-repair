import { useCallback, useState, type CSSProperties } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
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
import { CirrusIntroSplash } from "@/components/CirrusIntroSplash.tsx";
import { cn } from "@/lib/utils.ts";
import loginCruiseImage from "@/assets/login-cruise.jpg";
import cirrusLogo from "@/assets/cirrus-logo.png";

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
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [introPhase, setIntroPhase] = useState<"playing" | "revealing" | "done">("playing");

  const handleRevealStart = useCallback(() => setIntroPhase("revealing"), []);
  const handleIntroComplete = useCallback(() => setIntroPhase("done"), []);

  const HIGHLIGHTS =
    lang === "th"
      ? [
          { label: "01", text: "ตารางเรือเข้า–ออกท่า & โครงการซ่อม" },
          { label: "02", text: "ใบสั่งงาน & การจัดสรรทีมช่าง" },
          { label: "03", text: "คลังอะไหล่ & ประวัติลูกค้า" },
        ]
      : [
          { label: "01", text: "Vessel berths & repair projects" },
          { label: "02", text: "Work orders & crew dispatch" },
          { label: "03", text: "Parts inventory & client records" },
        ];

  const { register, handleSubmit, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { username: "", password: "" },
  });

  // Always land on the app's first page after signing in -- never resume
  // whatever page the previous session happened to end on.
  if (!isLoading && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const onSubmit = async (values: FormValues) => {
    // Don't race the shared-cookie SSO check that runs on first paint.
    if (isLoading) return;
    try {
      await login(values.username, values.password);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Login failed");
    }
  };

  const handlePasswordKeyEvent = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  };

  const busy = formState.isSubmitting || isLoading;

  return (
    <>
      {introPhase !== "done" && (
        <CirrusIntroSplash
          onRevealStart={handleRevealStart}
          onComplete={handleIntroComplete}
        />
      )}
      <div
        className={cn(
          "relative min-h-screen w-full overflow-hidden bg-[#071526] transition-[opacity,transform] duration-[850ms] ease-out lg:flex",
          introPhase === "playing" ? "scale-[0.99] opacity-0" : "scale-100 opacity-100",
        )}
      >
        {/* Architectural Left Panel -- full-height flat surface, zero nested card-in-a-box */}
        <div className="relative z-10 flex min-h-screen w-full shrink-0 flex-col justify-between border-r border-line bg-surface px-7 py-7 sm:px-11 sm:py-9 lg:w-[460px] xl:w-[500px]">
          <header className="flex items-center justify-between">
            <img src={cirrusLogo} alt="Cirrus Group" className="h-9 w-auto object-contain select-none" />
            <LanguageToggleLight />
          </header>

          <main className="my-auto py-10">
            <div className="animate-page-enter mx-auto w-full max-w-[360px]">
              <p
                style={{ "--stagger-idx": 0 } as CSSProperties}
                className="animate-stagger-up font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-accent"
              >
                {lang === "th" ? "พอร์ทัลซ่อมบำรุงเรือ" : "SHIP REPAIR PORTAL"}
              </p>

              <h1
                style={{ "--stagger-idx": 1 } as CSSProperties}
                className="animate-stagger-up mt-3 font-display text-[30px] font-bold leading-tight tracking-[-0.025em] text-ink sm:text-[34px]"
              >
                {lang === "th" ? "เข้าสู่ระบบปฏิบัติการ" : "Operations Sign In"}
              </h1>
              <p
                style={{ "--stagger-idx": 2 } as CSSProperties}
                className="animate-stagger-up mt-2 text-[13.5px] leading-relaxed text-ink-muted"
              >
                {lang === "th"
                  ? "ลงชื่อเข้าใช้เพื่อจัดการเรือ โครงการซ่อม และใบสั่งงาน"
                  : "Sign in to manage vessels, repair projects, and work orders."}
              </p>

              <form
                style={{ "--stagger-idx": 3 } as CSSProperties}
                className="animate-stagger-up mt-8 space-y-4"
                onSubmit={handleSubmit(onSubmit)}
                noValidate
              >
                <Field label={lang === "th" ? "ชื่อผู้ใช้งาน" : "Username"} error={formState.errors.username?.message}>
                  <div className="group relative">
                    <UserRound
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint transition-colors duration-150 group-focus-within:text-ink"
                      aria-hidden="true"
                    />
                    <Input
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      autoFocus
                      aria-label="Username"
                      aria-invalid={Boolean(formState.errors.username)}
                      className="h-11 rounded-[6px] border-line-strong bg-canvas/40 pl-10 pr-4 font-[Arial,Helvetica,sans-serif] normal-case tracking-normal focus:border-ink focus:bg-surface focus:ring-ink/10"
                      placeholder={lang === "th" ? "กรอกชื่อผู้ใช้งาน" : "Your username"}
                      {...register("username")}
                    />
                  </div>
                </Field>

                <Field label={lang === "th" ? "รหัสผ่าน" : "Password"} error={formState.errors.password?.message}>
                  <div className="group relative">
                    <LockKeyhole
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint transition-colors duration-150 group-focus-within:text-ink"
                      aria-hidden="true"
                    />
                    <Input
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      aria-label="Password"
                      aria-invalid={Boolean(formState.errors.password)}
                      onKeyDown={handlePasswordKeyEvent}
                      onKeyUp={handlePasswordKeyEvent}
                      className="h-11 rounded-[6px] border-line-strong bg-canvas/40 pl-10 pr-24 font-[Arial,Helvetica,sans-serif] normal-case tracking-normal focus:border-ink focus:bg-surface focus:ring-ink/10"
                      placeholder={lang === "th" ? "กรอกรหัสผ่าน" : "Your password"}
                      {...register("password")}
                    />
                    <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
                      {capsLockOn && (
                        <span
                          role="status"
                          className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-800"
                        >
                          CAPS
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowPassword((visible) => !visible)}
                        className="flex h-8 w-8 items-center justify-center rounded-[5px] text-ink-faint transition-colors hover:bg-chrome hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                </Field>

                <Button
                  type="submit"
                  className="group mt-3 h-11 w-full rounded-[6px] border-0 bg-navbar text-[14px] font-semibold text-white shadow-sm hover:bg-navy-800 focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2"
                  disabled={busy}
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin text-[#2DD4BF]" aria-hidden="true" />}
                  <span>
                    {isLoading
                      ? lang === "th"
                        ? "กำลังตรวจสอบเซสชัน…"
                        : "Checking session…"
                      : formState.isSubmitting
                        ? lang === "th"
                          ? "กำลังเข้าสู่ระบบ…"
                          : "Signing in…"
                        : lang === "th"
                          ? "เข้าสู่ระบบ"
                          : "Sign in"}
                  </span>
                  {!busy && (
                    <ArrowRight
                      className="h-4 w-4 text-[#2DD4BF] transition-transform duration-150 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  )}
                </Button>
              </form>

              <p className="mt-6 border-t border-line pt-4 text-xs leading-relaxed text-ink-faint">
                {lang === "th"
                  ? "ต้องการสิทธิ์ใช้งาน? ติดต่อผู้ดูแลระบบของ Cirrus Group"
                  : "Need access? Contact your Cirrus Group administrator."}
              </p>
            </div>
          </main>

          <footer className="flex items-center gap-2 text-[11px] text-ink-faint">
            <ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            <span>Cirrus Group · Ship Repair Operations</span>
          </footer>
        </div>

        {/* Open Maritime Right Stage -- full-bleed photography with quiet editorial scrim */}
        <aside className="relative hidden flex-1 overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
          <img
            src={loginCruiseImage}
            alt="Cruise ship sailing in the Mediterranean"
            className="absolute inset-0 h-full w-full object-cover object-[56%_55%]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#071526]/92 via-[#071526]/35 to-[#071526]/15" />

          <div className="relative z-10 flex justify-end">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-white/65">
              CIRRUS GROUP · MARITIME OPERATIONS
            </span>
          </div>

          <div className="relative z-10 max-w-[520px]">
            <span aria-hidden="true" className="block h-[2px] w-10 bg-[#2DD4BF]" />
            <h2 className="mt-4 font-display text-[32px] font-bold leading-tight text-white xl:text-[38px]">
              {lang === "th" ? (
                <>
                  บริหารงานซ่อมเรือ
                  <br />
                  ครบวงจรในที่เดียว
                </>
              ) : (
                <>
                  Vessel &amp; Equipment
                  <br />
                  Repair Management
                </>
              )}
            </h2>
            <p className="mt-3 text-[13.5px] leading-relaxed text-white/80">
              {lang === "th"
                ? "ติดตามตารางเรือเข้า–ออกท่า จัดการใบสั่งงาน จ่ายงานทีมช่าง และควบคุมคลังอะไหล่แบบเรียลไทม์"
                : "Track vessel visits, organize maintenance work orders, and assign repair technicians to jobs."}
            </p>

            <div className="mt-7 grid grid-cols-3 gap-5 border-t border-white/15 pt-5">
              {HIGHLIGHTS.map((item) => (
                <div key={item.label}>
                  <span className="font-mono text-[11px] font-semibold text-[#2DD4BF]">{item.label}</span>
                  <p className="mt-1 text-[12px] leading-snug text-white/85">{item.text}</p>
                </div>
              ))}
            </div>

            <a
              href="https://commons.wikimedia.org/wiki/File:Anthem_of_the_Seas_-_Cruise_Ship_in_Palma_de_Mallorca.jpg"
              target="_blank"
              rel="noreferrer"
              className="mt-8 inline-block text-[10px] tracking-wide text-white/45 transition-colors hover:text-white/80"
            >
              Photo: Javier Pérez Montes · CC BY-SA 4.0
            </a>
          </div>
        </aside>
      </div>
    </>
  );
}
