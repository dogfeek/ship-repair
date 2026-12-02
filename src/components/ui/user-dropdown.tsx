import { useNavigate } from "react-router-dom";
import {
  ChevronDown,
  FileText,
  LogOut,
  Mail,
  Building2,
  Tags,
  Shield,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar.tsx";
import { Badge } from "@/components/ui/badge.tsx";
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
  const { user, roles } = useCurrentUser();
  const { lang, t } = useLanguage();

  const displayName = user?.name || user?.username || "Operator";
  const usernameHandle = user?.username ? `@${user.username}` : undefined;
  const initials = getInitials(displayName);
  const isActive = user?.isActive ?? true;
  const avatarSrc = user?.profile && /^(https?:\/\/|\/)/.test(user.profile) ? user.profile : undefined;
  const primaryRole = roles.length > 0 ? roles.join(", ") : undefined;

  return (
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

          <DropdownMenuSeparator />

          {/* Real Working App Actions */}
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={() => navigate("/reports")} className="gap-2 font-medium text-ink">
              <FileText className="h-4 w-4 text-ink-muted" />
              <span>{t.nav.reports}</span>
            </DropdownMenuItem>

            <DropdownMenuItem onClick={() => navigate("/settings")} className="gap-2 font-medium text-ink">
              <Tags className="h-4 w-4 text-ink-muted" />
              <span>{t.nav.settings}</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </section>

        {/* Bottom Separated Logout Section */}
        <section className="mt-1 p-0.5">
          <DropdownMenuGroup>
            <DropdownMenuItem
              onClick={() => void onLogout()}
              className="gap-2 rounded-xl px-3 py-2 font-semibold text-rose-700 focus:bg-rose-50 focus:text-rose-800"
            >
              <LogOut className="h-4 w-4" />
              <span>{t.nav.logout}</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </section>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
