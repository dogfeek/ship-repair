import type { ReactNode } from "react";
import { Link, Navigate } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { hasAnyPermission, isTechnicianOnlyUser } from "@/lib/permissions.ts";
import { Button } from "@/components/ui/Button.tsx";

export function RequirePermission({
  anyOf,
  hideFromTechnicianOnly = false,
  children,
}: {
  anyOf: readonly string[];
  hideFromTechnicianOnly?: boolean;
  children: ReactNode;
}) {
  const { permissions, roles } = useCurrentUser();
  const { lang } = useLanguage();
  const techOnly = isTechnicianOnlyUser(permissions, roles);

  if (hideFromTechnicianOnly && techOnly) {
    return <Navigate to="/technicians" replace />;
  }

  if (!hasAnyPermission(permissions, anyOf)) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md items-center justify-center px-4">
        <div className="w-full rounded-[10px] border border-line bg-surface p-6 text-center shadow-[0_1px_2px_0_rgba(11,31,58,0.05)]">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <h2 className="font-display text-[18px] font-semibold text-ink">
            {lang === "th" ? "ไม่มีสิทธิ์เข้าถึงหน้านี้" : "Access Denied"}
          </h2>
          <p className="mt-1.5 text-[13px] text-ink-muted leading-relaxed">
            {lang === "th"
              ? "บัญชีของคุณยังไม่มีสิทธิ์ใช้งานเมนูหรือข้อมูลส่วนนี้ กรุณาติดต่อผู้ดูแลระบบหากต้องการขอสิทธิ์เพิ่มเติม"
              : "Your account does not have permission to view this section. Contact an administrator if you need access."}
          </p>
          <div className="mt-5 flex justify-center">
            <Link to={techOnly ? "/technicians" : "/dashboard"}>
              <Button variant="primary">
                {techOnly
                  ? lang === "th"
                    ? "กลับไปหน้าตารางงานช่าง"
                    : "Back to Technicians"
                  : lang === "th"
                    ? "กลับไปหน้าแดชบอร์ด"
                    : "Back to Dashboard"}
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
