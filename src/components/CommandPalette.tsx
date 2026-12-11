import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { motion } from "motion/react";
import { useNavigate } from "react-router-dom";
import {
  ClipboardList,
  FileText,
  LayoutDashboard,
  Package,
  Search,
  Ship,
  Tags,
  Users,
  Wrench,
  CornerDownLeft,
  Clock,
  Languages,
  Keyboard,
} from "lucide-react";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { hasAnyPermission, isTechnicianOnlyUser, PERMISSIONS } from "@/lib/permissions.ts";
import { useVessels } from "@/api/vessels.ts";
import { useClients } from "@/api/clients.ts";
import { useOperationsOverview } from "@/api/operations-overview.ts";
import { cn } from "@/lib/utils.ts";

type CommandGroup = "recent" | "nav" | "workOrder" | "vessel" | "tech" | "client" | "action";

type CommandEntry = {
  id: string;
  label: string;
  meta?: string;
  to?: string;
  onAction?: () => void;
  group: CommandGroup;
  icon: typeof Ship;
  shortcut?: string;
};

type RecentRoute = {
  id: string;
  label: string;
  meta?: string;
  to: string;
};

const RECENT_STORAGE_KEY = "sr_recent_routes";
const MAX_RECENT = 5;

function readRecentRoutes(): RecentRoute[] {
  try {
    const raw = sessionStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

function saveRecentRoute(entry: RecentRoute) {
  try {
    const prev = readRecentRoutes().filter((r) => r.to !== entry.to);
    sessionStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify([entry, ...prev].slice(0, MAX_RECENT)));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const idx = lowerText.indexOf(lowerQ);
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded-[3px] bg-accent-tint px-0.5 font-semibold text-accent">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

const GROUP_LABELS: Record<CommandGroup, { th: string; en: string }> = {
  recent: { th: "เปิดล่าสุด", en: "Recent" },
  nav: { th: "เมนูหลัก", en: "Navigation" },
  workOrder: { th: "ใบสั่งงาน", en: "Work Orders" },
  vessel: { th: "เรือ", en: "Vessels" },
  tech: { th: "ช่างเทคนิค", en: "Technicians" },
  client: { th: "ลูกค้า", en: "Clients" },
  action: { th: "คำสั่งด่วน", en: "Quick Actions" },
};

export function CommandPalette({
  open,
  onOpenChange,
  onOpenShortcuts,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenShortcuts?: () => void;
}) {
  const navigate = useNavigate();
  const { lang, setLang, t } = useLanguage();
  const { permissions, roles } = useCurrentUser();
  const isTechOnly = isTechnicianOnlyUser(permissions, roles);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const [recentRoutes, setRecentRoutes] = useState<RecentRoute[]>([]);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const canReadVessels = !isTechOnly && hasAnyPermission(permissions, [PERMISSIONS.PROJECTS_READ, PERMISSIONS.WORK_ORDERS_READ]);
  const canReadClients = !isTechOnly && hasAnyPermission(permissions, [PERMISSIONS.CRM_READ]);
  const canReadTechs = hasAnyPermission(permissions, [PERMISSIONS.TEAM_MEMBERS_READ]);

  const { data: vessels = [] } = useVessels({ enabled: canReadVessels });
  const { data: clients = [] } = useClients({ enabled: canReadClients });
  const { workOrders, teamMembers } = useOperationsOverview();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
      setRecentRoutes(readRecentRoutes());
    }
  }, [open]);

  const entries = useMemo<CommandEntry[]>(() => {
    const rawNavEntries: (CommandEntry & { anyOf: readonly string[]; hideForTechOnly?: boolean })[] = [
      { id: "nav-dashboard", label: t.nav.dashboard, to: "/dashboard", group: "nav", icon: LayoutDashboard, shortcut: "G D", anyOf: [], hideForTechOnly: true },
      { id: "nav-vessels", label: t.nav.vessels, to: "/vessels", group: "nav", icon: Ship, shortcut: "G V", anyOf: [PERMISSIONS.PROJECTS_READ, PERMISSIONS.WORK_ORDERS_READ], hideForTechOnly: true },
      { id: "nav-requisitions", label: t.nav.requisitions, to: "/requisitions", group: "nav", icon: Package, shortcut: "G P", anyOf: [PERMISSIONS.REQUISITIONS_READ, PERMISSIONS.INVENTORY_READ, PERMISSIONS.WORK_ORDERS_READ], hideForTechOnly: true },
      { id: "nav-clients", label: t.nav.clients, to: "/clients", group: "nav", icon: Users, shortcut: "G C", anyOf: [PERMISSIONS.CRM_READ], hideForTechOnly: true },
      { id: "nav-technicians", label: t.nav.technicians, to: "/technicians", group: "nav", icon: Wrench, shortcut: "G T", anyOf: [PERMISSIONS.TEAM_MEMBERS_READ] },
      { id: "nav-reports", label: t.nav.reports, to: "/reports", group: "nav", icon: FileText, shortcut: "G R", anyOf: [PERMISSIONS.TECHNICIAN_REPORTS_READ] },
      { id: "nav-settings", label: t.nav.settings, to: "/settings", group: "nav", icon: Tags, shortcut: "G S", anyOf: [PERMISSIONS.WORK_ORDERS_UPDATE, PERMISSIONS.PROJECTS_UPDATE], hideForTechOnly: true },
    ];
    const navEntries: CommandEntry[] = rawNavEntries
      .filter((item) => (!isTechOnly || !item.hideForTechOnly) && hasAnyPermission(permissions, item.anyOf))
      .map(({ anyOf: _unused, hideForTechOnly: _unusedHide, ...rest }) => rest);

    const actionEntries: CommandEntry[] = [
      {
        id: "action-lang",
        label: lang === "th" ? "สลับภาษาเป็น English" : "Switch language to ไทย",
        meta: lang === "th" ? "TH → EN" : "EN → TH",
        group: "action",
        icon: Languages,
        onAction: () => setLang(lang === "th" ? "en" : "th"),
      },
      ...(onOpenShortcuts
        ? [
            {
              id: "action-shortcuts",
              label: lang === "th" ? "ดูคีย์ลัดทั้งหมด" : "View Keyboard Shortcuts",
              group: "action" as const,
              icon: Keyboard,
              shortcut: "?",
              onAction: () => onOpenShortcuts(),
            },
          ]
        : []),
    ];

    const q = query.trim().toLowerCase();
    const matchesQuery = (label: string, meta?: string) =>
      label.toLowerCase().includes(q) || (Boolean(meta) && meta!.toLowerCase().includes(q));

    const vesselEntries: CommandEntry[] = canReadVessels
      ? vessels
          .map((v) => ({
            id: `vessel-${v.id}`,
            label: v.name,
            meta: lang === "th" ? "เรือ" : "Vessel",
            to: `/vessels/${v.id}`,
            group: "vessel" as const,
            icon: Ship,
          }))
          .filter((item) => !q || matchesQuery(item.label, item.meta))
          .slice(0, 20)
      : [];

    const clientEntries: CommandEntry[] = canReadClients
      ? clients
          .map((c) => ({
            id: `client-${c.id}`,
            label: c.name,
            meta: c.email || c.phone || (lang === "th" ? "ลูกค้า" : "Client"),
            to: `/clients?search=${encodeURIComponent(c.name)}`,
            group: "client" as const,
            icon: Users,
          }))
          .filter((item) => !q || matchesQuery(item.label, item.meta))
          .slice(0, 20)
      : [];

    const woEntries: CommandEntry[] = canReadVessels
      ? workOrders
          .map((wo) => ({
            id: `wo-${wo.id}`,
            label: `#${wo.number} · ${wo.title}`,
            meta: `${wo.vesselName} · ${wo.status}`,
            to: `/vessels/${wo.vesselId}/projects/${wo.projectId}/work-orders/${wo.id}`,
            group: "workOrder" as const,
            icon: ClipboardList,
          }))
          .filter((item) => !q || matchesQuery(item.label, item.meta))
          .slice(0, 30)
      : [];

    const techEntries: CommandEntry[] = canReadTechs
      ? teamMembers
          .filter((m) => m.isTechnician)
          .map((m) => ({
            id: `tech-${m.id}`,
            label: m.name,
            meta: m.profile?.roleTitle?.[lang] ?? (lang === "th" ? "ช่างเทคนิค" : "Technician"),
            to: `/technicians?search=${encodeURIComponent(m.name)}`,
            group: "tech" as const,
            icon: Wrench,
          }))
          .filter((item) => !q || matchesQuery(item.label, item.meta))
          .slice(0, 20)
      : [];

    if (!q) {
      const visibleRecents = recentRoutes.filter((r) => {
        if (r.to.startsWith("/vessels")) return canReadVessels;
        if (r.to.startsWith("/requisitions")) {
          return !isTechOnly && hasAnyPermission(permissions, [PERMISSIONS.REQUISITIONS_READ, PERMISSIONS.INVENTORY_READ, PERMISSIONS.WORK_ORDERS_READ]);
        }
        if (r.to.startsWith("/clients")) return canReadClients;
        if (r.to.startsWith("/technicians")) return canReadTechs;
        if (r.to.startsWith("/reports")) return hasAnyPermission(permissions, [PERMISSIONS.TECHNICIAN_REPORTS_READ]);
        if (r.to.startsWith("/dashboard") || r.to.startsWith("/settings")) return !isTechOnly;
        return !isTechOnly;
      });
      const recentEntries: CommandEntry[] = visibleRecents.map((r) => ({
        id: `recent-${r.id}`,
        label: r.label,
        meta: r.meta,
        to: r.to,
        group: "recent",
        icon: Clock,
      }));
      return [
        ...recentEntries,
        ...navEntries,
        ...woEntries.slice(0, 3),
        ...vesselEntries.slice(0, 3),
        ...actionEntries,
      ];
    }

    const filteredNav = navEntries.filter((item) => matchesQuery(item.label, item.meta));
    const filteredActions = actionEntries.filter((item) => matchesQuery(item.label, item.meta));
    return [...filteredNav, ...woEntries, ...vesselEntries, ...techEntries, ...clientEntries, ...filteredActions];
  }, [
    isTechOnly,
    t.nav,
    vessels,
    clients,
    workOrders,
    teamMembers,
    query,
    lang,
    setLang,
    onOpenShortcuts,
    permissions,
    canReadVessels,
    canReadClients,
    canReadTechs,
    recentRoutes,
  ]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    itemRefs.current[activeIdx]?.scrollIntoView({ block: "nearest" });
  }, [activeIdx]);

  const selectEntry = (entry: CommandEntry) => {
    onOpenChange(false);
    if (entry.onAction) {
      entry.onAction();
      return;
    }
    if (entry.to) {
      if (entry.group !== "nav") {
        saveRecentRoute({
          id: entry.id.replace(/^recent-/, ""),
          label: entry.label,
          meta: entry.meta,
          to: entry.to,
        });
      }
      navigate(entry.to);
    }
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0B1F3A]/30 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in data-[state=closed]:animate-out data-[state=closed]:fade-out" />
        <DialogPrimitive.Content
          aria-label={lang === "th" ? "ค้นหาด่วน" : "Quick Search"}
          className="fixed left-1/2 top-[14%] z-50 w-[92vw] max-w-[560px] -translate-x-1/2 overflow-hidden rounded-[12px] border border-line-strong/80 bg-surface shadow-[0_24px_64px_-16px_rgba(11,31,58,0.28)] focus:outline-none data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95"
        >
          <DialogPrimitive.Title className="sr-only">
            {lang === "th" ? "ค้นหาด่วน" : "Command Palette"}
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            {lang === "th" ? "พิมพ์เพื่อค้นหาเมนู เรือ หรือชื่อลูกค้า" : "Search navigation, vessels, or clients"}
          </DialogPrimitive.Description>

          <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
            <Search className="h-4 w-4 shrink-0 text-accent" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActiveIdx((i) => (entries.length ? (i + 1) % entries.length : 0));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActiveIdx((i) => (entries.length ? (i - 1 + entries.length) % entries.length : 0));
                } else if (e.key === "Home") {
                  e.preventDefault();
                  setActiveIdx(0);
                } else if (e.key === "End") {
                  e.preventDefault();
                  setActiveIdx(entries.length ? entries.length - 1 : 0);
                } else if (e.key === "Enter") {
                  const safeIdx = entries.length > 0 ? Math.min(activeIdx, entries.length - 1) : 0;
                  if (entries[safeIdx]) {
                    e.preventDefault();
                    selectEntry(entries[safeIdx]);
                  }
                }
              }}
              placeholder={
                lang === "th"
                  ? "พิมพ์ชื่อเมนู, เลขใบสั่งงาน, เรือ, ช่าง, หรือลูกค้า..."
                  : "Jump to page, work order, vessel, tech, or client..."
              }
              className="w-full bg-transparent text-[14px] text-ink placeholder:text-ink-faint outline-none"
            />
            <kbd className="hidden sm:inline-flex rounded border border-line bg-chrome px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-faint">
              ESC
            </kbd>
          </div>

          <div className="max-h-[340px] overflow-y-auto p-1.5">
            {entries.length === 0 ? (
              <div className="px-4 py-10 text-center text-[13px] text-ink-faint">
                {lang === "th" ? "ไม่พบรายการที่ตรงกัน" : "No matching results"}
              </div>
            ) : (
              entries.map((item, idx) => {
                const Icon = item.icon;
                const isActive = idx === activeIdx;
                const prevGroup = idx > 0 ? entries[idx - 1].group : null;
                const showHeader = item.group !== prevGroup;

                return (
                  <Fragment key={item.id}>
                    {showHeader && (
                      <div className="px-3 pb-1 pt-2 first:pt-1 font-label text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-faint">
                        {GROUP_LABELS[item.group][lang]}
                      </div>
                    )}
                    <button
                      ref={(el) => {
                        itemRefs.current[idx] = el;
                      }}
                      type="button"
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => selectEntry(item)}
                      className={cn(
                        "relative flex w-full items-center justify-between gap-3 rounded-[6px] px-3 py-2 text-left transition-colors duration-100 cursor-pointer",
                        isActive ? "text-ink" : "text-ink-muted hover:bg-chrome/50",
                      )}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="cmd-active-row"
                          aria-hidden="true"
                          transition={{ type: "spring", stiffness: 500, damping: 38 }}
                          className="absolute inset-0 rounded-[6px] bg-chrome/90"
                        />
                      )}
                      <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                        <Icon className={cn("h-4 w-4 shrink-0", isActive ? "text-accent" : "text-ink-faint")} />
                        <span className="truncate text-[13.5px] font-medium text-ink">
                          <HighlightMatch text={item.label} query={query} />
                        </span>
                        {item.meta && (
                          <span className="truncate font-mono text-[11px] text-ink-faint">
                            <HighlightMatch text={item.meta} query={query} />
                          </span>
                        )}
                      </div>
                      <div className="relative z-10 flex shrink-0 items-center gap-1.5">
                        {item.shortcut && (
                          <kbd className="hidden sm:inline-flex rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted">
                            {item.shortcut}
                          </kbd>
                        )}
                        {isActive && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-accent" />}
                      </div>
                    </button>
                  </Fragment>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between border-t border-line bg-canvas px-4 py-2 text-[11px] text-ink-faint">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded border border-line bg-surface px-1 py-0.2 font-mono text-[10px] text-ink-muted">↑↓</kbd>
                <span>{lang === "th" ? "เลื่อน" : "Navigate"}</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded border border-line bg-surface px-1 py-0.2 font-mono text-[10px] text-ink-muted">↵</kbd>
                <span>{lang === "th" ? "เปิด" : "Select"}</span>
              </span>
              <span className="hidden sm:inline-flex items-center gap-1">
                <kbd className="rounded border border-line bg-surface px-1 py-0.2 font-mono text-[10px] text-ink-muted">ESC</kbd>
                <span>{lang === "th" ? "ปิด" : "Close"}</span>
              </span>
            </div>
            <span className="font-mono text-[10.5px] tabular-nums">
              {entries.length} {lang === "th" ? "รายการ" : "results"}
            </span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
