import { Outlet, Link, NavLink, useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { cn } from "@/lib/utils.ts";
import { BrandLogo } from "@/components/ui/BrandLogo.tsx";

// New structural choice: a top bar, not a persistent left sidebar --
// with only three top-level destinations (Vessels, Clients, Settings)
// and a drill-down hierarchy underneath Vessels, a sidebar would mostly
// be empty chrome. The hierarchy itself is shown per-page as a
// breadcrumb, not duplicated in the nav.
const NAV = [
  { label: "Vessels", to: "/vessels" },
  { label: "Clients", to: "/clients" },
  { label: "Settings", to: "/settings" },
];

export function AppShell() {
  const navigate = useNavigate();
  const { user, logout } = useCurrentUser();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-6 border-b border-white/10 bg-navbar px-5">
        <Link to="/vessels" className="flex items-center text-white">
          <BrandLogo theme="dark" size="sm" />
        </Link>

        <nav className="flex items-center gap-5">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "border-b-2 py-[17px] font-label text-[14px] font-medium uppercase tracking-[0.06em] -mb-px",
                  isActive ? "border-focus-ring text-white" : "border-transparent text-white/60 hover:text-white",
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          {user && <span className="text-[13px] font-medium text-white/70">{user.name ?? user.username}</span>}
          <button
            type="button"
            onClick={handleLogout}
            className="flex h-8 w-8 items-center justify-center rounded-(--radius-md) text-white/60 hover:bg-white/10 hover:text-white"
            aria-label="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="app-canvas flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-line/80 bg-surface/70">
        <div className="mx-auto flex h-11 max-w-[1400px] items-center justify-between px-5 text-[11px] text-ink-faint">
          <span>Ship Repair Management</span>
          <span className="hidden font-mono text-[10px] tracking-[0.08em] sm:inline">OPS PORTAL</span>
        </div>
      </footer>
    </div>
  );
}
