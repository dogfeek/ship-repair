import { Outlet, Link, NavLink, useNavigate } from "react-router-dom";
import { LogOut, Ship, Users, Wrench, Settings } from "lucide-react";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { LanguageToggle } from "@/components/ui/LanguageToggle.tsx";
import { cn } from "@/lib/utils.ts";
import { BrandLogo } from "@/components/ui/BrandLogo.tsx";

export function AppShell() {
  const navigate = useNavigate();
  const { user, logout } = useCurrentUser();
  const { t } = useLanguage();

  const navItems = [
    { label: t.nav.vessels, shortLabel: t.nav.shortVessels, to: "/vessels", icon: Ship },
    { label: t.nav.clients, shortLabel: t.nav.shortClients, to: "/clients", icon: Users },
    { label: t.nav.technicians, shortLabel: t.nav.shortTechnicians, to: "/technicians", icon: Wrench },
    { label: t.nav.settings, shortLabel: t.nav.shortSettings, to: "/settings", icon: Settings },
  ];

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-white/10 bg-navbar px-4 sm:px-5">
        <div className="flex items-center gap-4 sm:gap-6">
          <Link to="/vessels" className="flex items-center text-white">
            <BrandLogo theme="dark" size="sm" />
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-5">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "border-b-2 py-[17px] font-label text-[14px] font-medium uppercase tracking-[0.06em] -mb-px transition-colors",
                    isActive ? "border-focus-ring text-white" : "border-transparent text-white/60 hover:text-white",
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <LanguageToggle />
          {user && (
            <span className="hidden sm:inline-block max-w-[130px] truncate text-[13px] font-medium text-white/70">
              {user.name ?? user.username}
            </span>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="flex h-9 w-9 items-center justify-center rounded-(--radius-md) text-white/60 hover:bg-white/10 hover:text-white active:scale-95 transition-all cursor-pointer"
            aria-label={t.nav.logout}
            title={t.nav.logout}
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area: pb-20 on mobile ensures bottom navigation never covers buttons/content */}
      <main className="app-canvas flex-1 pb-20 md:pb-6">
        <Outlet />
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (md:hidden) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-white/10 bg-navbar/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden shadow-[0_-4px_16px_rgba(0,0,0,0.25)]"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "flex flex-1 flex-col items-center justify-center gap-1 py-1.5 min-h-[44px] rounded-lg transition-colors text-xs",
                  isActive
                    ? "text-focus-ring font-semibold"
                    : "text-white/60 hover:text-white",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <div className="relative flex items-center justify-center">
                    <Icon className="h-5 w-5" />
                    {isActive && (
                      <span className="absolute -bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-focus-ring" />
                    )}
                  </div>
                  <span className="text-[11px] font-medium leading-none tracking-tight">
                    {item.shortLabel}
                  </span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Desktop Footer (hidden on mobile to keep viewport clean) */}
      <footer className="hidden md:block border-t border-line/80 bg-surface/70">
        <div className="mx-auto flex h-11 max-w-[1400px] items-center justify-between px-5 text-[11px] text-ink-faint">
          <span>{t.nav.appTitle}</span>
          <span className="hidden font-mono text-[10px] tracking-[0.08em] sm:inline">{t.nav.portal}</span>
        </div>
      </footer>
    </div>
  );
}
