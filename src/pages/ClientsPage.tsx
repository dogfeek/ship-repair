import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Users, Building2, Plus, Pencil, Trash2, ShieldAlert, Calendar, User } from "lucide-react";
import { Button } from "@/components/ui/Button.tsx";
import { PageHeader } from "@/components/ui/PageHeader.tsx";
import { Panel } from "@/components/ui/Panel.tsx";
import { FilterToolbar } from "@/components/ui/FilterToolbar.tsx";
import { EmptyState } from "@/components/ui/EmptyState.tsx";
import { ConfirmPopover } from "@/components/ui/ConfirmPopover.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table.tsx";
import { InlineEnumCell } from "@/components/InlineEnumCell.tsx";
import { Pagination } from "@/components/ui/Pagination.tsx";
import { ClientDrawer } from "@/components/drawers/ClientDrawer.tsx";
import {
  useClients,
  useUpdateClient,
  useDeleteClient,
  CLIENT_STATUSES,
  PIPELINE_STAGES,
  type Client,
} from "@/api/clients.ts";
import { useTeamMembers, type TeamMember } from "@/api/team-members.ts";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import { ApiError } from "@/api/client.ts";
import { cn } from "@/lib/utils.ts";

const PAGE_SIZE = 10;

function ClientRow({
  client,
  teamMembers,
  onEdit,
  onDelete,
  deleteLoading,
  canUpdate,
  canDelete,
}: {
  client: Client;
  teamMembers?: TeamMember[];
  onEdit: () => void;
  onDelete: () => void;
  deleteLoading: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}) {
  const { lang, t } = useLanguage();
  const update = useUpdateClient(client.id);
  const currencySymbol = "฿";

  const assignedMember = useMemo(() => {
    if (!client.assignedTo || !teamMembers) return null;
    return teamMembers.find((m) => m.id === client.assignedTo)?.name;
  }, [client.assignedTo, teamMembers]);

  const patch = async (field: "status" | "pipelineStage", value: string) => {
    try {
      await update.mutateAsync({ [field]: value } as never);
      toast.success(lang === "th" ? `อัปเดต ${field === "status" ? "สถานะ" : "ขั้นตอนขาย"} เรียบร้อย` : `Updated ${field === "status" ? "status" : "pipeline"}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to update");
    }
  };

  return (
    <TableRow className="group">
      <TableCell className="pl-4 sm:pl-5">
        <div className="flex items-center gap-3 py-1">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-(--radius-md) border border-accent/20 bg-accent-tint text-accent">
            <Building2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <span className="block truncate text-[14px] font-semibold text-ink">
              {client.name}
            </span>
            {client.companyName && (
              <span className="block sm:hidden truncate text-[11px] text-accent font-medium">
                {client.companyName}
              </span>
            )}
            <span className="block truncate text-[11px] text-ink-muted font-mono">
              {client.email ?? client.phone ?? "—"}
            </span>
          </div>
        </div>
      </TableCell>
      <TableCell className="hidden sm:table-cell text-ink-muted text-[13px]">{client.companyName ?? "—"}</TableCell>

      <TableCell className="font-mono text-[13px] text-ink">
        {client.dealValue ? (
          <span className="font-semibold text-accent">{currencySymbol}{Number(client.dealValue).toLocaleString()}</span>
        ) : (
          <span className="text-ink-muted">—</span>
        )}
      </TableCell>

      <TableCell className="hidden md:table-cell">
        {assignedMember ? (
          <div className="flex items-center gap-1.5 text-[12px] text-ink">
            <User className="h-3.5 w-3.5 text-accent shrink-0" />
            <span className="truncate">{assignedMember}</span>
          </div>
        ) : (
          <span className="text-[12px] text-ink-muted">—</span>
        )}
        {client.nextFollowUpDate && (
          <div className="flex items-center gap-1 text-[11px] text-ink-muted mt-0.5">
            <Calendar className="h-3 w-3 text-ink-faint" />
            <span>{client.nextFollowUpDate}</span>
          </div>
        )}
      </TableCell>

      <TableCell>
        <InlineEnumCell
          kind="client-status"
          value={client.status}
          options={CLIENT_STATUSES}
          onChange={(v) => patch("status", v)}
          disabled={!canUpdate || update.isPending}
        />
      </TableCell>
      <TableCell className="hidden lg:table-cell">
        <InlineEnumCell
          kind="pipeline"
          value={client.pipelineStage}
          options={PIPELINE_STAGES}
          onChange={(v) => patch("pipelineStage", v)}
          disabled={!canUpdate || update.isPending}
        />
      </TableCell>
      <TableCell className="pr-4 text-right">
        <div className="flex items-center justify-end gap-1">
          {canUpdate && (
            <button
              onClick={onEdit}
              className="flex h-8 w-8 items-center justify-center rounded-(--radius-sm) p-1 text-ink-faint transition hover:bg-surface hover:text-ink active:scale-90 cursor-pointer"
              aria-label={t.common.edit}
              title={t.common.edit}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          {canDelete && (
            <ConfirmPopover
              trigger={
                <button
                  className="flex h-8 w-8 items-center justify-center rounded-(--radius-sm) p-1 text-ink-faint transition hover:bg-danger-tint hover:text-danger active:scale-90 cursor-pointer"
                  aria-label={t.common.delete}
                  title={t.common.delete}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              }
              title={`${t.common.delete} ${client.name}?`}
              description="This permanently deletes the client record. Projects linked to it keep their own data but lose the client link. Its contacts, interaction history, client feedback, and portal access tokens are deleted with it and can't be recovered."
              loading={deleteLoading}
              onConfirm={onDelete}
            />
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

export default function ClientsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { lang, t } = useLanguage();
  const { hasPermission } = useCurrentUser();
  const canCreateClient = hasPermission(PERMISSIONS.CRM_CREATE);
  const canUpdateClient = hasPermission(PERMISSIONS.CRM_UPDATE);
  const canDeleteClient = hasPermission(PERMISSIONS.CRM_DELETE);
  const canReadTeamMembers = hasPermission(PERMISSIONS.TEAM_MEMBERS_READ);
  const { data: clients, isLoading, isError, error, refetch } = useClients();
  const { data: teamMembers } = useTeamMembers({ enabled: canReadTeamMembers });
  const deleteClient = useDeleteClient();

  const [search, setSearch] = useState(() => searchParams.get("search") ?? "");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Client | null>(null);

  useEffect(() => {
    setSearch(searchParams.get("search") ?? "");
    setPage(1);
  }, [searchParams]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: clients?.length ?? 0 };
    for (const s of CLIENT_STATUSES) counts[s] = 0;
    for (const c of clients ?? []) {
      counts[c.status] = (counts[c.status] ?? 0) + 1;
    }
    return counts;
  }, [clients]);

  const filtered = useMemo(() => {
    if (!clients) return [];
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.companyName ?? "").toLowerCase().includes(q) ||
        (c.email ?? "").toLowerCase().includes(q) ||
        (c.phone ?? "").toLowerCase().includes(q)
      );
    });
  }, [clients, search, statusFilter]);

  const hasActiveFilters = Boolean(search.trim()) || statusFilter !== "all";

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setPage(1);
    if (searchParams.has("search")) {
      const next = new URLSearchParams(searchParams);
      next.delete("search");
      setSearchParams(next, { replace: true });
    }
  };

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
  const safePage = Math.min(page, totalPages);

  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const handleSearchChange = (val: string) => {
    setSearch(val);
    setPage(1);
  };

  const openEdit = (c: Client) => {
    setEditTarget(c);
    setDrawerOpen(true);
  };
  const handleDrawerChange = (open: boolean) => {
    setDrawerOpen(open);
    if (!open) setEditTarget(null);
  };

  const handleDelete = async (c: Client) => {
    try {
      await deleteClient.mutateAsync(c.id);
      toast.success(`Deleted ${c.name}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to delete client");
    }
  };

  // A 403 here is real and expected -- crm.* routes are permission-guarded
  // unlike the rest of this app. The backend's own message already names
  // the exact missing permission (e.g. "Missing permission: crm.read");
  // shown verbatim rather than a generic failure state.
  if (isError && error instanceof ApiError && error.statusCode === 403) {
    return (
      <div className="mx-auto max-w-[640px] px-5 py-8">
        <EmptyState icon={ShieldAlert} title="Access denied" description={error.message} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
      <PageHeader
        title={t.clients.title}
        description={t.clients.subtitle}
        leading={<Users className="h-5 w-5 text-accent" />}
        className="mb-0"
        actions={
          canCreateClient ? (
            <Button variant="primary" size="sm" onClick={() => setDrawerOpen(true)}>
              <Plus className="h-4 w-4" />
              {t.clients.newClient}
            </Button>
          ) : undefined
        }
      />

      <FilterToolbar
        searchValue={search}
        onSearchChange={handleSearchChange}
        searchPlaceholder={t.clients.searchClients}
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
        summary={
          clients ? (
            <>
              {t.common.showing} <span className="font-semibold text-ink">{filtered.length}</span> {t.common.of}{" "}
              <span className="font-semibold text-ink">{clients.length}</span> {t.common.items}
            </>
          ) : undefined
        }
        filters={
          <>
            {(["all", ...CLIENT_STATUSES] as const).map((status) => {
              const active = statusFilter === status;
              const labelMap: Record<string, { th: string; en: string }> = {
                all: { th: "ทั้งหมด", en: "All" },
                active: { th: "ลูกค้าปัจจุบัน", en: "Active" },
                lead: { th: "ผู้สนใจ", en: "Lead" },
                prospect: { th: "มีแนวโน้ม", en: "Prospect" },
                inactive: { th: "ไม่เคลื่อนไหว", en: "Inactive" },
                churned: { th: "ยกเลิกการใช้", en: "Churned" },
              };
              const label = labelMap[status]?.[lang] ?? status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => {
                    setStatusFilter(status);
                    setPage(1);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium transition-colors cursor-pointer",
                    active
                      ? "border-navbar bg-navbar text-white"
                      : "border-line bg-canvas text-ink-muted hover:border-line-strong hover:text-ink",
                  )}
                >
                  <span>{label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.2 font-mono text-[10.5px] tabular-nums",
                      active ? "bg-white/15 text-white" : "bg-surface text-ink-faint",
                    )}
                  >
                    {statusCounts[status] ?? 0}
                  </span>
                </button>
              );
            })}
          </>
        }
      />

      {isLoading ? (
        <Panel className="overflow-hidden">
          <div className="h-11 bg-navbar" />
          <div className="divide-y divide-line">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex h-14 items-center gap-4 px-5 animate-pulse">
                <div className="h-8 w-8 rounded-md bg-line/60" />
                <div className="h-4 w-48 rounded bg-line/60" />
                <div className="ml-auto h-4 w-28 rounded bg-line/60" />
              </div>
            ))}
          </div>
        </Panel>
      ) : isError && !clients ? (
        <Panel>
          <EmptyState
            icon={Users}
            title={lang === "th" ? "ไม่สามารถโหลดข้อมูลลูกค้าได้" : "Couldn't load clients"}
            description={error instanceof ApiError ? error.message : "Check the backend connection."}
            action={<Button size="sm" variant="secondary" onClick={() => refetch()}>{t.common.tryAgain}</Button>}
          />
        </Panel>
      ) : filtered.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Users}
            title={hasActiveFilters ? (lang === "th" ? "ไม่พบลูกค้าที่ค้นหา" : "No matching clients") : t.clients.noClients}
            description={
              hasActiveFilters
                ? lang === "th"
                  ? "ลองเปลี่ยนคำค้นหาหรือล้างตัวกรองสถานะ"
                  : "Try a different keyword or reset the status filter."
                : t.clients.noClientsDesc
            }
            action={
              hasActiveFilters ? (
                <Button size="sm" variant="secondary" onClick={resetFilters}>
                  {lang === "th" ? "ล้างตัวกรอง" : "Reset filters"}
                </Button>
              ) : canCreateClient ? (
                <Button size="sm" variant="primary" onClick={() => setDrawerOpen(true)}>
                  <Plus className="h-4 w-4" />
                  {t.clients.newClient}
                </Button>
              ) : undefined
            }
          />
        </Panel>
      ) : (
        <div className="overflow-hidden rounded-(--radius-lg) border border-line bg-surface shadow-sm">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4 sm:pl-5">{t.clients.clientName}</TableHead>
                <TableHead className="hidden sm:table-cell">{t.clients.company}</TableHead>
                <TableHead>{t.clients.dealValue}</TableHead>
                <TableHead className="hidden md:table-cell">{t.clients.assigned}</TableHead>
                <TableHead>{t.common.status}</TableHead>
                <TableHead className="hidden lg:table-cell">{t.clients.pipeline}</TableHead>
                <TableHead className="pr-4 text-right">
                  <span className="sr-only">{t.common.actions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.map((c) => (
                <ClientRow
                  key={c.id}
                  client={c}
                  teamMembers={teamMembers}
                  onEdit={() => openEdit(c)}
                  onDelete={() => handleDelete(c)}
                  deleteLoading={deleteClient.isPending}
                  canUpdate={canUpdateClient}
                  canDelete={canDeleteClient}
                />
              ))}
            </TableBody>
          </Table>
          <Pagination
            currentPage={safePage}
            totalPages={totalPages}
            totalItems={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}

      <ClientDrawer open={drawerOpen} onOpenChange={handleDrawerChange} client={editTarget} />
    </div>
  );
}
