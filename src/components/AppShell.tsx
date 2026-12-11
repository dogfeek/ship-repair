import { useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Outlet, Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import {
  LayoutDashboard,
  Ship,
  Package,
  Users,
  Wrench,
  FileText,
  Tags,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  MoreHorizontal,
  Check,
  Languages,
  Keyboard,
  Menu,
  X,
} from "lucide-react";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { LanguageToggleLight } from "@/components/ui/LanguageToggle.tsx";
import { UserDropdown } from "@/components/ui/user-dropdown.tsx";
import { CommandPalette } from "@/components/CommandPalette.tsx";
import { KeyboardShortcutsModal } from "@/components/KeyboardShortcutsModal.tsx";
import { BackToTop } from "@/components/ui/BackToTop.tsx";
import { RouteProgressBar } from "@/components/ui/RouteProgressBar.tsx";
import { NotificationBell } from "@/components/NotificationBell.tsx";
import { hasAnyPermission, isTechnicianOnlyUser, PERMISSIONS } from "@/lib/permissions.ts";
import { cn } from "@/lib/utils.ts";
import { BrandLogo } from "@/components/ui/BrandLogo.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";

export function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout, permissions, roles } = useCurrentUser();
  const isTechOnly = isTechnicianOnlyUser(permissions, roles);
  const { lang, setLang, t } = useLanguage();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("sr_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });
  const [cmdOpen, setCmdOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [gChordActive, setGChordActive] = useState(false);

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [location.pathname]);
  const gChordTimerRef = useRef<number | null>(null);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 768px)").matches : true,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mql = window.matchMedia("(min-width: 768px)");
    const onChange = () => setIsDesktop(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("sr_sidebar_collapsed", String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const allNavItems = [
    { label: t.nav.dashboard, shortLabel: t.nav.shortDashboard, to: "/dashboard", icon: LayoutDashboard, anyOf: [] as readonly string[], hideForTechOnly: true, group: "ops" as const },
    { label: t.nav.vessels, shortLabel: t.nav.shortVessels, to: "/vessels", icon: Ship, anyOf: [PERMISSIONS.PROJECTS_READ, PERMISSIONS.WORK_ORDERS_READ], hideForTechOnly: true, group: "ops" as const },
    { label: t.nav.requisitions, shortLabel: t.nav.shortRequisitions, to: "/requisitions", icon: Package, anyOf: [PERMISSIONS.REQUISITIONS_READ, PERMISSIONS.INVENTORY_READ, PERMISSIONS.WORK_ORDERS_READ], hideForTechOnly: true, group: "ops" as const },
    { label: t.nav.technicians, shortLabel: t.nav.shortTechnicians, to: "/technicians", icon: Wrench, anyOf: [PERMISSIONS.TEAM_MEMBERS_READ], hideForTechOnly: false, group: "ops" as const },
    { label: t.nav.reports, shortLabel: t.nav.shortReports, to: "/reports", icon: FileText, anyOf: [PERMISSIONS.TECHNICIAN_REPORTS_READ], hideForTechOnly: false, group: "ops" as const },
    { label: t.nav.clients, shortLabel: t.nav.shortClients, to: "/clients", icon: Users, anyOf: [PERMISSIONS.CRM_READ], hideForTechOnly: true, group: "system" as const },
    { label: t.nav.settings, shortLabel: t.nav.shortSettings, to: "/settings", icon: Tags, anyOf: [PERMISSIONS.WORK_ORDERS_UPDATE, PERMISSIONS.PROJECTS_UPDATE], hideForTechOnly: true, group: "system" as const },
  ];
  const navItems = allNavItems.filter(
    (item) => (!isTechOnly || !item.hideForTechOnly) && hasAnyPermission(permissions, item.anyOf),
  );
  const opsNavItems = navItems.filter((item) => item.group === "ops");
  const systemNavItems = navItems.filter((item) => item.group === "system");

  const mobilePrimaryRoutes = ["/dashboard", "/vessels", "/technicians", "/reports"];
  const mobilePrimaryItems = navItems.filter((item) => mobilePrimaryRoutes.includes(item.to));
  const mobileMoreItems = navItems.filter((item) => !mobilePrimaryRoutes.includes(item.to));
  const mobileMoreIsActive = mobileMoreItems.some(
    (item) => location.pathname === item.to || location.pathname.startsWith(item.to + "/"),
  );

  const activeNav =
    navItems.find((item) => location.pathname === item.to || location.pathname.startsWith(item.to + "/")) ??
    navItems[0];
  const ActiveIcon = activeNav?.icon ?? Wrench;

  useEffect(() => {
    const base = "Cirrus Ship Repair";
    const section = activeNav?.label;
    document.title = section ? `${section} · ${base}` : base;
  }, [activeNav?.label]);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const gChordActiveRef = useRef(false);
  const navItemsRef = useRef<Array<{ to: string }>>([]);

  useEffect(() => {
    navItemsRef.current = navItems;
  });

  useEffect(() => {
    const clearChord = () => {
      if (gChordTimerRef.current !== null) {
        window.clearTimeout(gChordTimerRef.current);
        gChordTimerRef.current = null;
      }
      gChordActiveRef.current = false;
      setGChordActive(false);
    };

    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
      if (target.isContentEditable) return true;
      return Boolean(target.closest("[role='dialog'], [role='alertdialog'], [role='menu'], [role='listbox']"));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (cmdOpen || shortcutsOpen) return;
      if (isEditableTarget(e.target)) return;

      const key = e.key.toLowerCase();

      if (gChordActiveRef.current) {
        const chordRoutes: Record<string, string> = {
          d: "/dashboard",
          v: "/vessels",
          p: "/requisitions",
          c: "/clients",
          t: "/technicians",
          r: "/reports",
          s: "/settings",
        };
        const targetRoute = chordRoutes[key];
        clearChord();
        if (targetRoute && navItemsRef.current.some((item) => item.to === targetRoute)) {
          e.preventDefault();
          navigate(targetRoute);
        }
        return;
      }

      if (e.key === "/") {
        e.preventDefault();
        const pageSearch = document.querySelector<HTMLInputElement>('[data-page-search="true"]');
        if (pageSearch) {
          pageSearch.focus();
          pageSearch.select();
        } else {
          setCmdOpen(true);
        }
        return;
      }

      if (e.key === "[") {
        e.preventDefault();
        toggleCollapsed();
        return;
      }

      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen(true);
        return;
      }

      if (key === "g") {
        gChordActiveRef.current = true;
        setGChordActive(true);
        if (gChordTimerRef.current !== null) {
          window.clearTimeout(gChordTimerRef.current);
        }
        gChordTimerRef.current = window.setTimeout(() => {
          gChordActiveRef.current = false;
          setGChordActive(false);
          gChordTimerRef.current = null;
        }, 1200);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      clearChord();
    };
  }, [cmdOpen, shortcutsOpen, navigate]);

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <RouteProgressBar />
      {/* Desktop Collapsible Deep Navy Sidebar (21st.dev Operations Shell) */}
      <aside
        className={cn(
          "hidden md:flex md:flex-col sticky top-0 h-screen shrink-0 border-r border-white/10 bg-navbar text-white transition-all duration-200 z-30 print:hidden",
          collapsed ? "w-[72px]" : "w-60",
        )}
      >
        {/* Sidebar Top Brand & Collapse Toggle */}
        <div
          className={cn(
            "flex h-14 shrink-0 items-center border-b border-white/10 px-3",
            collapsed ? "justify-center" : "justify-between",
          )}
        >
          {!collapsed && (
            <Link to={isTechOnly ? "/technicians" : "/dashboard"} className="flex items-center text-white overflow-hidden">
              <BrandLogo theme="dark" size="sm" />
            </Link>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-(--radius-md) text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring transition-colors"
            title={collapsed ? (lang === "th" ? "ขยายเมนู" : "Expand sidebar") : lang === "th" ? "ย่อเมนู" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4 text-[#5EEAD4]" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className={cn("flex-1 px-2.5 py-4", collapsed ? "overflow-visible" : "overflow-y-auto")}>
          {opsNavItems.length > 0 && (
            <div className="space-y-1">
              {!collapsed && (
                <div className="px-2.5 pb-1.5 font-label text-[10px] font-semibold uppercase tracking-[0.12em] text-white/45">
                  {lang === "th" ? "ปฏิบัติงาน" : "Operations"}
                </div>
              )}
              {opsNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    aria-label={item.label}
                    className={({ isActive }) =>
                      cn(
                        "group relative flex items-center gap-3 rounded-[6px] px-3 py-2 text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                        collapsed && "justify-center px-0",
                        isActive
                          ? "text-white font-semibold"
                          : "text-white/75 hover:bg-[#132D52]/70 hover:text-white",
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <motion.span
                            layoutId="sidebar-active-pill"
                            aria-hidden="true"
                            transition={{ type: "spring", stiffness: 420, damping: 34 }}
                            className="absolute inset-0 rounded-[6px] bg-[#132D52]"
                          >
                            {!collapsed && (
                              <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#2DD4BF]" />
                            )}
                          </motion.span>
                        )}
                        <Icon
                          className={cn(
                            "relative z-10 h-4 w-4 shrink-0 transition-colors duration-150",
                            isActive ? "text-[#2DD4BF]" : "text-white/70 group-hover:text-white",
                          )}
                        />
                        {!collapsed ? (
                          <span className="relative z-10 truncate">{item.label}</span>
                        ) : (
                          <span
                            role="tooltip"
                            className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 -translate-x-1 whitespace-nowrap rounded-[6px] border border-[#1E3A5F] bg-navbar px-2.5 py-1 text-[12px] font-medium text-white opacity-0 shadow-lg transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100"
                          >
                            {item.label}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          )}

          {opsNavItems.length > 0 && systemNavItems.length > 0 && (
            <div className="my-3 border-t border-white/8" />
          )}

          {systemNavItems.length > 0 && (
            <div className="space-y-1">
              {!collapsed && (
                <div className="px-2.5 pb-1.5 font-label text-[10px] font-semibold uppercase tracking-[0.12em] text-white/45">
                  {lang === "th" ? "ข้อมูลหลัก & ตั้งค่า" : "Directory & System"}
                </div>
              )}
              {systemNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    aria-label={item.label}
                    className={({ isActive }) =>
                      cn(
                        "group relative flex items-center gap-3 rounded-[6px] px-3 py-2 text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                        collapsed && "justify-center px-0",
                        isActive
                          ? "text-white font-semibold"
                          : "text-white/75 hover:bg-[#132D52]/70 hover:text-white",
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <motion.span
                            layoutId="sidebar-active-pill"
                            aria-hidden="true"
                            transition={{ type: "spring", stiffness: 420, damping: 34 }}
                            className="absolute inset-0 rounded-[6px] bg-[#132D52]"
                          >
                            {!collapsed && (
                              <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#2DD4BF]" />
                            )}
                          </motion.span>
                        )}
                        <Icon
                          className={cn(
                            "relative z-10 h-4 w-4 shrink-0 transition-colors duration-150",
                            isActive ? "text-[#2DD4BF]" : "text-white/70 group-hover:text-white",
                          )}
                        />
                        {!collapsed ? (
                          <span className="relative z-10 truncate">{item.label}</span>
                        ) : (
                          <span
                            role="tooltip"
                            className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 -translate-x-1 whitespace-nowrap rounded-[6px] border border-[#1E3A5F] bg-navbar px-2.5 py-1 text-[12px] font-medium text-white opacity-0 shadow-lg transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100"
                          >
                            {item.label}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          )}
        </nav>

        {/* Quiet Sidebar Footer */}
        {!collapsed && (
          <div className="shrink-0 border-t border-white/10 p-2.5">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex w-full items-center justify-between rounded-[6px] border border-white/10 bg-white/5 px-2.5 py-1.5 text-[12px] text-white/65 transition-colors hover:border-white/20 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5 text-white/50" />
                <span>{lang === "th" ? "ค้นหาด่วน" : "Quick search"}</span>
              </span>
              <kbd className="rounded border border-white/12 bg-white/6 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white/60">
                Ctrl+K
              </kbd>
            </button>
          </div>
        )}
      </aside>

      {/* Mobile Top Header (md:hidden) */}
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-white/10 bg-navbar px-4 md:hidden print:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label={lang === "th" ? "เปิดเมนูนำทาง" : "Open navigation menu"}
            className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-white/15 bg-white/10 text-white/85 hover:bg-white/20 cursor-pointer"
          >
            <Menu className="h-4 w-4" />
          </button>
          <Link to={isTechOnly ? "/technicians" : "/dashboard"} className="flex items-center text-white">
            <BrandLogo theme="dark" size="sm" />
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-white/15 bg-white/10 text-white/85 hover:bg-white/20 cursor-pointer"
            title={lang === "th" ? "ค้นหาด่วน (Ctrl+K)" : "Quick Search (Ctrl+K)"}
            aria-label={lang === "th" ? "ค้นหาด่วน" : "Quick Search"}
          >
            <Search className="h-4 w-4" />
          </button>
          {!isDesktop && (
            <div className="rounded-[6px] bg-white/95">
              <NotificationBell />
            </div>
          )}
          <UserDropdown variant="avatar" align="end" onLogout={handleLogout} />
        </div>
      </header>

      {/* Right Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Desktop Sticky Frosted Glass Top Bar (56px height) */}
        <header className="sticky top-0 z-20 hidden h-14 shrink-0 items-center justify-between border-b border-line bg-white/88 px-6 backdrop-blur-[8px] md:flex print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <ActiveIcon className="h-4 w-4 shrink-0 text-ink-faint" />
            <span className="font-display text-[14px] font-semibold tracking-tight text-ink truncate">
              {activeNav?.label ?? t.nav.appTitle}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="inline-flex h-8 w-52 lg:w-64 items-center justify-between rounded-[7px] border border-line bg-canvas/70 px-2.5 text-[12.5px] text-ink-faint transition-colors duration-150 hover:border-line-strong hover:bg-surface hover:text-ink cursor-pointer"
              title={lang === "th" ? "ค้นหาด่วน (Ctrl+K)" : "Quick Search (Ctrl+K)"}
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{lang === "th" ? "ค้นหาด่วน..." : "Quick search..."}</span>
              </span>
              <kbd className="rounded border border-line bg-surface px-1.5 py-0.2 font-mono text-[10px] font-medium text-ink-muted">
                Ctrl+K
              </kbd>
            </button>
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-[6px] border border-line-strong bg-canvas text-ink-muted transition-colors duration-150 hover:border-ink-faint hover:bg-surface hover:text-ink cursor-pointer"
              title={lang === "th" ? "คีย์ลัด (?)" : "Keyboard Shortcuts (?)"}
              aria-label={lang === "th" ? "คีย์ลัด" : "Keyboard Shortcuts"}
            >
              <Keyboard className="h-3.5 w-3.5" />
            </button>
            {isDesktop && <NotificationBell />}
            <LanguageToggleLight />
            <UserDropdown variant="pill" align="end" onLogout={handleLogout} />
          </div>
        </header>

        <CommandPalette
          open={cmdOpen}
          onOpenChange={(next) => {
            if (next) setShortcutsOpen(false);
            setCmdOpen(next);
          }}
          onOpenShortcuts={() => setShortcutsOpen(true)}
        />
        <KeyboardShortcutsModal open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
        <DialogPrimitive.Root open={mobileDrawerOpen} onOpenChange={setMobileDrawerOpen}>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-[#0B1F3A]/50 backdrop-blur-[2px] md:hidden data-[state=open]:animate-in data-[state=open]:fade-in data-[state=closed]:animate-out data-[state=closed]:fade-out" />
            <DialogPrimitive.Content
              aria-label={lang === "th" ? "เมนูหลัก" : "Navigation"}
              className="fixed inset-y-0 left-0 z-50 flex w-[272px] flex-col border-r border-white/10 bg-navbar text-white shadow-2xl focus:outline-none md:hidden data-[state=open]:animate-in data-[state=open]:slide-in-from-left data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left"
            >
              <DialogPrimitive.Title className="sr-only">
                {lang === "th" ? "เมนูหลัก" : "Navigation"}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="sr-only">
                {lang === "th" ? "เลือกหน้าสำหรับจัดการงานซ่อมเรือ" : "Navigate ship repair operations"}
              </DialogPrimitive.Description>
              <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4">
                <Link
                  to={isTechOnly ? "/technicians" : "/dashboard"}
                  onClick={() => setMobileDrawerOpen(false)}
                  className="flex items-center text-white"
                >
                  <BrandLogo theme="dark" size="sm" />
                </Link>
                <DialogPrimitive.Close
                  aria-label={lang === "th" ? "ปิดเมนู" : "Close menu"}
                  className="flex h-8 w-8 items-center justify-center rounded-[6px] text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </DialogPrimitive.Close>
              </div>
              <nav className="flex-1 overflow-y-auto px-3 py-4">
                {opsNavItems.length > 0 && (
                  <div className="space-y-1">
                    <div className="px-2.5 pb-1.5 font-label text-[10px] font-semibold uppercase tracking-[0.12em] text-white/45">
                      {lang === "th" ? "ปฏิบัติงาน" : "Operations"}
                    </div>
                    {opsNavItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={() => setMobileDrawerOpen(false)}
                          className={({ isActive }) =>
                            cn(
                              "flex items-center gap-3 rounded-[6px] px-3 py-2.5 text-[13.5px] font-medium transition-colors",
                              isActive
                                ? "bg-[#132D52] text-white font-semibold border-l-2 border-[#2DD4BF]"
                                : "text-white/75 hover:bg-[#132D52]/70 hover:text-white",
                            )
                          }
                        >
                          <Icon className="h-4 w-4 shrink-0 text-[#2DD4BF]" />
                          <span>{item.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                )}
                {opsNavItems.length > 0 && systemNavItems.length > 0 && (
                  <div className="my-3 border-t border-white/10" />
                )}
                {systemNavItems.length > 0 && (
                  <div className="space-y-1">
                    <div className="px-2.5 pb-1.5 font-label text-[10px] font-semibold uppercase tracking-[0.12em] text-white/45">
                      {lang === "th" ? "ข้อมูลหลัก & ตั้งค่า" : "Directory & System"}
                    </div>
                    {systemNavItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={() => setMobileDrawerOpen(false)}
                          className={({ isActive }) =>
                            cn(
                              "flex items-center gap-3 rounded-[6px] px-3 py-2.5 text-[13.5px] font-medium transition-colors",
                              isActive
                                ? "bg-[#132D52] text-white font-semibold border-l-2 border-[#2DD4BF]"
                                : "text-white/75 hover:bg-[#132D52]/70 hover:text-white",
                            )
                          }
                        >
                          <Icon className="h-4 w-4 shrink-0 text-[#2DD4BF]" />
                          <span>{item.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </nav>
              <div className="shrink-0 border-t border-white/10 p-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    setCmdOpen(true);
                  }}
                  className="flex w-full items-center justify-between rounded-[6px] border border-white/10 bg-white/5 px-3 py-2 text-[12.5px] text-white/75 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Search className="h-3.5 w-3.5 text-white/50" />
                    <span>{lang === "th" ? "ค้นหาด่วน" : "Quick search"}</span>
                  </span>
                  <kbd className="rounded border border-white/12 bg-white/6 px-1.5 py-0.5 font-mono text-[10px] text-white/60">
                    Ctrl+K
                  </kbd>
                </button>
              </div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
        <BackToTop />

        {gChordActive && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-20 left-5 z-40 flex items-center gap-2 rounded-lg border border-white/15 bg-navbar px-3 py-2 text-[12px] font-medium text-white shadow-lg md:bottom-6 print:hidden"
          >
            <kbd className="rounded border border-white/20 bg-white/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#2DD4BF]">
              G
            </kbd>
            <span className="text-white/80">
              {lang === "th" ? "→ กด D / V / P / C / T / R / S" : "→ Press D / V / P / C / T / R / S"}
            </span>
          </div>
        )}

        {/* Main Content Area: pb-20 on mobile ensures bottom navigation never covers buttons/content */}
        <main className="app-canvas flex-1 pb-20 md:pb-8">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
          >
            <Outlet />
          </motion.div>
        </main>

        {/* Desktop Footer */}
        <footer className="hidden md:block border-t border-line/80 bg-surface/75 print:hidden">
          <div className="mx-auto flex h-10 max-w-[1440px] items-center justify-between px-6 text-[11px] text-ink-faint">
            <span>{t.nav.appTitle}</span>
            <span className="font-mono text-[10px] tracking-[0.08em]">{t.nav.portal}</span>
          </div>
        </footer>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (md:hidden) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-white/10 bg-navbar/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden print:hidden shadow-[0_-4px_16px_rgba(0,0,0,0.25)]"
      >
        {mobilePrimaryItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "relative flex flex-1 flex-col items-center justify-center gap-1 py-1.5 min-h-[44px] rounded-lg transition-colors text-xs",
                  isActive ? "text-focus-ring font-semibold" : "text-white/60 hover:text-white",
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="mobile-nav-active-pill"
                      aria-hidden="true"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      className="absolute inset-x-1.5 inset-y-1 rounded-[10px] bg-white/12"
                    />
                  )}
                  <div className="relative z-10 flex items-center justify-center">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="relative z-10 text-[11px] font-medium leading-none tracking-tight">{item.shortLabel}</span>
                </>
              )}
            </NavLink>
          );
        })}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={lang === "th" ? "เมนูเพิ่มเติม" : "More menu"}
              aria-current={mobileMoreIsActive ? "page" : undefined}
              className={cn(
                "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 py-1.5 min-h-[44px] rounded-lg transition-colors text-xs",
                mobileMoreIsActive ? "text-focus-ring font-semibold" : "text-white/60 hover:text-white",
              )}
            >
              <MoreHorizontal className="h-5 w-5" />
              <span className="text-[11px] font-medium leading-none tracking-tight">
                {lang === "th" ? "เพิ่มเติม" : "More"}
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="end" className="mb-2 min-w-48">
            {mobileMoreItems.map((item) => {
              const Icon = item.icon;
              return (
                <DropdownMenuItem key={item.to} onSelect={() => navigate(item.to)}>
                  <Icon className="mr-2 h-4 w-4 text-ink-muted" />
                  {item.label}
                </DropdownMenuItem>
              );
            })}
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="flex items-center gap-2">
              <Languages className="h-4 w-4" />
              {lang === "th" ? "ภาษา" : "Language"}
            </DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => setLang("th")}>
              {lang === "th" && <Check className="mr-2 h-4 w-4 text-accent" />}
              {lang !== "th" && <span className="mr-6" />}
              ไทย
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setLang("en")}>
              {lang === "en" && <Check className="mr-2 h-4 w-4 text-accent" />}
              {lang !== "en" && <span className="mr-6" />}
              English
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>
    </div>
  );
}
