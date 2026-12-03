import { useState } from "react";
import { useNavigate } from "react-router-dom";
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";
import {
  ChevronDown,
  FileText,
  Loader2,
  LogOut,
  Mail,
  Building2,
  Tags,
  Shield,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/Button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import { cn } from "@/lib/utils.ts";

function getInitials(name: string): string {
  return (name || "U")
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function UserDropdown({
  variant = "pill",
  align = "end",
  onLogout,
}: {
  variant?: "pill" | "sidebar" | "avatar";
  align?: "start" | "center" | "end";
  onLogout: () => void | Promise<void>;
}) {
  const navigate = useNavigate();
  const { user, roles, hasPermission } = useCurrentUser();
  const canReadReports = hasPermission(PERMISSIONS.TECHNICIAN_REPORTS_READ);
  const canEditSettings =
    hasPermission(PERMISSIONS.WORK_ORDERS_UPDATE) ||
    hasPermission(PERMISSIONS.PROJECTS_UPDATE);
  const { lang, t } = useLanguage();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleConfirmLogout = async () => {
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
      setConfirmOpen(false);
    }
  };

  const displayName = user?.name || user?.username || "Operator";
  const usernameHandle = user?.username ? `@${user.username}` : undefined;
  const initials = getInitials(displayName);
  const isActive = user?.isActive ?? true;
  const avatarSrc = user?.profile && /^(https?:\/\/|\/)/.test(user.profile) ? user.profile : undefined;
  const primaryRole = roles.length > 0 ? roles.join(", ") : undefined;

  return (
    <>
      <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === "sidebar" ? (
          <button
            type="button"
            className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-white/10 focus:outline-none cursor-pointer"
          >
            <Avatar className="h-8 w-8 border border-accent/40">
              <AvatarImage src={avatarSrc} alt={displayName} />
              <AvatarFallback className="text-[11px]">{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12.5px] font-semibold text-white">{displayName}</div>
              <div className="truncate text-[10.5px] text-white/55">
                {primaryRole ?? usernameHandle ?? "Cirrus Marine"}
              </div>
            </div>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-white/50" />
          </button>
        ) : variant === "pill" ? (
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-2.5 text-left shadow-2xs transition-colors hover:border-teal-300 hover:bg-canvas focus:outline-none cursor-pointer"
          >
            <Avatar className="h-7 w-7 border border-line">
              <AvatarImage src={avatarSrc} alt={displayName} />
              <AvatarFallback className="text-[10px]">{initials}</AvatarFallback>
            </Avatar>
            <span className="hidden lg:inline-block max-w-[140px] truncate text-[12.5px] font-semibold text-ink">
              {displayName}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-ink-faint" />
          </button>
        ) : (
          <button
            type="button"
            aria-label={displayName}
            title={displayName}
            className="rounded-full focus:outline-none cursor-pointer"
          >
            <Avatar className="h-8 w-8 border border-accent/40 transition-transform hover:scale-105">
              <AvatarImage src={avatarSrc} alt={displayName} />
              <AvatarFallback className="text-[11px]">{initials}</AvatarFallback>
            </Avatar>
          </button>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align={align}
        className="w-[296px] rounded-2xl border border-line/90 bg-chrome/85 p-1.5 shadow-[0_20px_50px_rgba(11,27,51,0.2)] backdrop-blur-md"
      >
        {/* Inner Elevated Profile & Navigation Card (21st.dev layered card look) */}
        <section className="rounded-xl border border-line/80 bg-surface p-1.5 shadow-2xs">
          {/* Header: Avatar + Name + Username + Active Status */}
          <div className="flex items-center gap-2.5 p-2">
            <Avatar className="h-10 w-10 border border-line">
              <AvatarImage src={avatarSrc} alt={displayName} />
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[13.5px] font-bold text-ink">{displayName}</h3>
              {usernameHandle && <p className="truncate text-[11.5px] text-ink-muted">{usernameHandle}</p>}
            </div>
            <Badge
              className={cn(
                "shrink-0 rounded-md px-2 py-0.5 text-[10.5px]",
                isActive
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-line bg-chrome text-ink-muted",
              )}
            >
              {isActive ? (lang === "th" ? "ใช้งานอยู่" : "Active") : lang === "th" ? "ปิดใช้งาน" : "Inactive"}
            </Badge>
          </div>

          {/* Real Backend Metadata (only rendered if present on /auth/me) */}
          {(primaryRole || user?.email || user?.department) && (
            <div className="mx-2 mb-1.5 space-y-1 rounded-lg border border-line/70 bg-canvas/70 px-2.5 py-2 text-[11.5px] text-ink-muted">
              {primaryRole && (
                <div className="flex items-center gap-2 truncate">
                  <Shield className="h-3.5 w-3.5 shrink-0 text-teal-700" />
                  <span className="truncate font-semibold text-ink">{primaryRole}</span>
                </div>
              )}
              {user?.department && (
                <div className="flex items-center gap-2 truncate">
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-ink-faint" />
                  <span className="truncate">{user.department}</span>
                </div>
              )}
              {user?.email && (
                <div className="flex items-center gap-2 truncate">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-ink-faint" />
                  <span className="truncate">{user.email}</span>
                </div>
              )}
            </div>
          )}

          {(canReadReports || canEditSettings) && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                {canReadReports && (
                  <DropdownMenuItem onClick={() => navigate("/reports")} className="gap-2 font-medium text-ink">
                    <FileText className="h-4 w-4 text-ink-muted" />
                    <span>{t.nav.reports}</span>
                  </DropdownMenuItem>
                )}
                {canEditSettings && (
                  <DropdownMenuItem onClick={() => navigate("/settings")} className="gap-2 font-medium text-ink">
                    <Tags className="h-4 w-4 text-ink-muted" />
                    <span>{t.nav.settings}</span>
                  </DropdownMenuItem>
                )}
              </DropdownMenuGroup>
            </>
          )}
        </section>

        {/* Bottom Separated Logout Section */}
        <section className="mt-1 p-0.5">
          <DropdownMenuGroup>
            <DropdownMenuItem
              onSelect={() => setConfirmOpen(true)}
              className="gap-2 rounded-xl px-3 py-2 font-semibold text-rose-700 focus:bg-rose-50 focus:text-rose-800"
            >
              <LogOut className="h-4 w-4" />
              <span>{t.nav.logout}</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </section>
      </DropdownMenuContent>
      </DropdownMenu>

      {/* Accidental-click Guard: Logout Confirmation Dialog */}
      <AlertDialogPrimitive.Root
        open={confirmOpen}
        onOpenChange={(next) => {
          if (!loggingOut) setConfirmOpen(next);
        }}
      >
        <AlertDialogPrimitive.Portal>
          <AlertDialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0B1F3A]/35 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in data-[state=closed]:animate-out data-[state=closed]:fade-out" />
          <AlertDialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-[400px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl border border-line bg-surface shadow-[0_20px_50px_-12px_rgba(11,31,58,0.28)] focus:outline-none data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95">
            {/* Deep Navy Header */}
            <div className="flex items-center gap-3 border-b border-white/10 bg-navbar px-5 py-4 text-white">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-[#2DD4BF]">
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <AlertDialogPrimitive.Title className="font-display text-[16px] font-bold tracking-tight text-white">
                  {lang === "th" ? "ยืนยันการออกจากระบบ" : "Sign out?"}
                </AlertDialogPrimitive.Title>
                <AlertDialogPrimitive.Description className="mt-0.5 text-[12px] text-white/70">
                  {lang === "th" ? "ตรวจสอบให้แน่ใจก่อนออกจากเซสชัน" : "Confirm before ending your session"}
                </AlertDialogPrimitive.Description>
              </div>
            </div>

            {/* Body */}
            <div className="space-y-3.5 px-5 py-4">
              <div className="flex items-center gap-3 rounded-lg border border-line bg-canvas px-3 py-2.5">
                <Avatar className="h-9 w-9 border border-line">
                  <AvatarImage src={avatarSrc} alt={displayName} />
                  <AvatarFallback className="text-[11px]">{initials}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-ink">{displayName}</p>
                  <p className="truncate font-mono text-[11px] text-ink-muted">
                    {primaryRole ?? usernameHandle ?? "Cirrus Marine"}
                  </p>
                </div>
              </div>
              <p className="text-[13px] leading-relaxed text-ink-muted">
                {lang === "th"
                  ? "คุณจะต้องลงชื่อเข้าใช้ใหม่อีกครั้งเพื่อจัดการเรือ ใบสั่งงาน และตารางช่าง"
                  : "You will need to sign in again to continue managing vessels, work orders, and crew."}
              </p>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2.5 border-t border-line bg-canvas px-5 py-3.5">
              <AlertDialogPrimitive.Cancel asChild>
                <Button variant="secondary" size="sm" disabled={loggingOut} autoFocus>
                  {lang === "th" ? "อยู่ในระบบต่อ" : "Stay signed in"}
                </Button>
              </AlertDialogPrimitive.Cancel>
              <Button
                size="sm"
                onClick={() => void handleConfirmLogout()}
                disabled={loggingOut}
                className="gap-1.5 border-0 bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                {loggingOut ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {loggingOut
                    ? lang === "th"
                      ? "กำลังออก…"
                      : "Signing out…"
                    : lang === "th"
                      ? "ยืนยันออกจากระบบ"
                      : "Yes, sign out"}
                </span>
              </Button>
            </div>
          </AlertDialogPrimitive.Content>
        </AlertDialogPrimitive.Portal>
      </AlertDialogPrimitive.Root>
    </>
  );
}
