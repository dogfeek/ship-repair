import { useEffect, useMemo, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useNavigate } from "react-router-dom";
import {
  ClipboardList,
  FileText,
  LayoutDashboard,
  Search,
  Ship,
  Tags,
  Users,
  Wrench,
  CornerDownLeft,
} from "lucide-react";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { hasAnyPermission, PERMISSIONS } from "@/lib/permissions.ts";
import { useVessels } from "@/api/vessels.ts";
import { useClients } from "@/api/clients.ts";
import { useOperationsOverview } from "@/api/operations-overview.ts";
import { cn } from "@/lib/utils.ts";

type CommandEntry = {
  id: string;
  label: string;
  meta?: string;
  to: string;
  group: "nav" | "vessel" | "client" | "workOrder" | "tech";
  icon: typeof Ship;
};

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const { lang, t } = useLanguage();
  const { permissions } = useCurrentUser();
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);

  const canReadVessels = hasAnyPermission(permissions, [PERMISSIONS.PROJECTS_READ, PERMISSIONS.WORK_ORDERS_READ]);
  const canReadClients = hasAnyPermission(permissions, [PERMISSIONS.CRM_READ]);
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
    }
  }, [open]);

  const entries = useMemo<CommandEntry[]>(() => {
    const rawNavEntries: (CommandEntry & { anyOf: readonly string[] })[] = [
      { id: "nav-dashboard", label: t.nav.dashboard, to: "/dashboard", group: "nav", icon: LayoutDashboard, anyOf: [] },
      { id: "nav-vessels", label: t.nav.vessels, to: "/vessels", group: "nav", icon: Ship, anyOf: [PERMISSIONS.PROJECTS_READ, PERMISSIONS.WORK_ORDERS_READ] },
      { id: "nav-clients", label: t.nav.clients, to: "/clients", group: "nav", icon: Users, anyOf: [PERMISSIONS.CRM_READ] },
      { id: "nav-technicians", label: t.nav.technicians, to: "/technicians", group: "nav", icon: Wrench, anyOf: [PERMISSIONS.TEAM_MEMBERS_READ] },
      { id: "nav-reports", label: t.nav.reports, to: "/reports", group: "nav", icon: FileText, anyOf: [PERMISSIONS.TECHNICIAN_REPORTS_READ] },
      { id: "nav-settings", label: t.nav.settings, to: "/settings", group: "nav", icon: Tags, anyOf: [PERMISSIONS.WORK_ORDERS_UPDATE, PERMISSIONS.PROJECTS_UPDATE] },
    ];
    const navEntries: CommandEntry[] = rawNavEntries
      .filter((item) => hasAnyPermission(permissions, item.anyOf))
      .map(({ anyOf: _unused, ...rest }) => rest);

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

    if (!q) return navEntries.concat(woEntries.slice(0, 3), vesselEntries.slice(0, 3));
    const filteredNav = navEntries.filter((item) => matchesQuery(item.label, item.meta));
    return [...filteredNav, ...woEntries, ...vesselEntries, ...techEntries, ...clientEntries];
  }, [t.nav, vessels, clients, workOrders, teamMembers, query, lang, permissions, canReadVessels, canReadClients, canReadTechs]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  const selectEntry = (entry: CommandEntry) => {
    onOpenChange(false);
    navigate(entry.to);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0B1F3A]/25 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in data-[state=closed]:animate-out data-[state=closed]:fade-out" />
        <DialogPrimitive.Content
          aria-label={lang === "th" ? "ค้นหาด่วน" : "Quick Search"}
          className="fixed left-1/2 top-[16%] z-50 w-[92vw] max-w-[540px] -translate-x-1/2 overflow-hidden rounded-[10px] border border-line bg-surface shadow-[0_20px_50px_-12px_rgba(11,31,58,0.28)] focus:outline-none data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95"
        >
          <DialogPrimitive.Title className="sr-only">
            {lang === "th" ? "ค้นหาด่วน" : "Command Palette"}
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            {lang === "th" ? "พิมพ์เพื่อค้นหาเมนู เรือ หรือชื่อลูกค้า" : "Search navigation, vessels, or clients"}
          </DialogPrimitive.Description>

          <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
            <Search className="h-4 w-4 shrink-0 text-ink-faint" />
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
                } else if (e.key === "Enter" && entries[activeIdx]) {
                  e.preventDefault();
                  selectEntry(entries[activeIdx]);
                }
              }}
              placeholder={lang === "th" ? "พิมพ์ชื่อเมนู, ชื่อเรือ, หรือลูกค้า..." : "Jump to page, vessel, or client..."}
              className="w-full bg-transparent text-[14px] text-ink placeholder:text-ink-faint outline-none"
            />
            <kbd className="hidden sm:inline-flex rounded border border-line bg-chrome px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-faint">
              ESC
            </kbd>
          </div>

          <div className="max-h-80 overflow-y-auto p-1.5">
            {entries.length === 0 ? (
              <div className="px-4 py-8 text-center text-[13px] text-ink-faint">
                {lang === "th" ? "ไม่พบรายการที่ตรงกัน" : "No matching results"}
              </div>
            ) : (
              entries.map((item, idx) => {
                const Icon = item.icon;
                const isActive = idx === activeIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => selectEntry(item)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-[6px] px-3 py-2 text-left transition-colors duration-150 cursor-pointer",
                      isActive ? "bg-accent-tint text-ink" : "text-ink-muted hover:bg-chrome/60",
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className={cn("h-4 w-4 shrink-0", isActive ? "text-accent" : "text-ink-faint")} />
                      <span className="truncate text-[13.5px] font-medium text-ink">{item.label}</span>
                      {item.meta && (
                        <span className="truncate font-mono text-[11px] text-ink-faint">{item.meta}</span>
                      )}
                    </div>
                    {isActive && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-accent" />}
                  </button>
                );
              })
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
