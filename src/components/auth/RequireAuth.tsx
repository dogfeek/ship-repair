import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { LogOut, ShieldAlert, Ship } from "lucide-react";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { canAccessOfficePortal } from "@/lib/permissions.ts";
import { Button } from "@/components/ui/Button.tsx";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading, user, roles, permissions, logout } = useCurrentUser();
  const { lang } = useLanguage();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Ship className="w-8 h-8 text-accent animate-pulse" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!canAccessOfficePortal(permissions, roles)) {
    return (
      <div className="app-canvas flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md rounded-[10px] border border-line bg-surface p-7 text-center shadow-[0_10px_25px_-5px_rgba(11,31,58,0.12)]">
          <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-full border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="font-display text-[19px] font-semibold text-ink">
            {lang === "th" ? "สำหรับเจ้าหน้าที่สำนักงานเท่านั้น" : "Office Portal Access Only"}
          </h1>
          <p className="mt-2 text-[13.5px] text-ink-muted leading-relaxed">
            {lang === "th"
              ? "ระบบบริหารงานซ่อมเรือนี้สงวนสิทธิ์สำหรับเจ้าหน้าที่สำนักงานและหัวหน้างาน สำหรับช่างเทคนิคภาคสนามกรุณาใช้งานผ่านแอปพลิเคชันของช่างโดยตรง"
              : "This Ship Repair Operations Portal is restricted to office and supervisory staff. Field technicians should use the Technician Mobile App."}
          </p>
          <div className="mt-4 rounded-[6px] border border-line bg-canvas px-3.5 py-2.5 text-[12px] text-ink-muted">
            <div>
              {lang === "th" ? "บัญชีที่เข้าสู่ระบบ:" : "Signed in as:"}{" "}
              <strong className="text-ink">{user?.name || user?.username}</strong>
            </div>
            {roles.length > 0 && (
              <div className="mt-0.5 font-mono text-[11px] text-ink-faint">
                Role: {roles.join(", ")}
              </div>
            )}
          </div>
          <div className="mt-5 flex justify-center">
            <Button variant="primary" onClick={() => void logout()} className="gap-2">
              <LogOut className="h-4 w-4" />
              <span>{lang === "th" ? "ออกจากระบบ" : "Sign Out"}</span>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
