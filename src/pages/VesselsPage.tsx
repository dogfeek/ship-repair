import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Ship,
  Plus,
  Search,
  Pencil,
  Trash2,
  Calendar,
  X,
  AlertTriangle,
  FolderKanban,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button.tsx";
import { PageHeader } from "@/components/ui/PageHeader.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { Panel } from "@/components/ui/Panel.tsx";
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
import { Pagination } from "@/components/ui/Pagination.tsx";
import { VesselDrawer } from "@/components/drawers/VesselDrawer.tsx";
import { useVessels, useDeleteVessel, type Vessel } from "@/api/vessels.ts";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import { ApiError } from "@/api/client.ts";

const PAGE_SIZE = 10;

export default function VesselsPage() {
  const { lang, t } = useLanguage();
  const { hasPermission } = useCurrentUser();
  const canCreateVessel = hasPermission(PERMISSIONS.PROJECTS_CREATE);
  const canUpdateVessel = hasPermission(PERMISSIONS.PROJECTS_UPDATE);
  const canDeleteVessel = hasPermission(PERMISSIONS.PROJECTS_DELETE);
  const { data: vessels, isLoading, isError, error, refetch } = useVessels();
  const deleteVessel = useDeleteVessel();

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Vessel | null>(null);

  const filtered = useMemo(() => {
    if (!vessels) return [];
    const q = search.trim().toLowerCase();
    return q ? vessels.filter((v) => v.name.toLowerCase().includes(q)) : vessels;
  }, [vessels, search]);

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
  const safePage = Math.min(page, totalPages);
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const handleSearchChange = (val: string) => {
    setSearch(val);
    setPage(1);
  };

  const openEdit = (v: Vessel) => {
    setEditTarget(v);
    setDrawerOpen(true);
  };
  const handleDrawerChange = (open: boolean) => {
    setDrawerOpen(open);
    if (!open) setEditTarget(null);
  };

  const handleDelete = async (vessel: Vessel) => {
    try {
      await deleteVessel.mutateAsync(vessel.id);
      toast.success(`Deleted ${vessel.name}`);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (
        (err instanceof ApiError && err.statusCode === 409) ||
        errMsg.includes("projects_vessel_id_fkey") ||
        errMsg.includes("foreign key") ||
        errMsg.includes("violates RESTRICT")
      ) {
        toast.error(
          lang === "th"
            ? "ไม่สามารถลบเรือได้ เนื่องจากยังมีโครงการผูกอยู่กับเรือลำนี้"
            : "Cannot delete vessel while projects are still attached",
        );
      } else {
        toast.error(
          err instanceof ApiError
            ? err.message
            : lang === "th"
              ? "ไม่สามารถลบเรือได้"
              : "Failed to delete vessel",
        );
      }
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
      <PageHeader
        title={t.vessels.title}
        description={t.vessels.subtitle}
        leading={<Ship className="h-5 w-5 text-accent" />}
        className="mb-0"
        actions={
          canCreateVessel ? (
            <Button variant="primary" size="sm" onClick={() => setDrawerOpen(true)}>
              <Plus className="h-4 w-4" />
              {t.vessels.newVessel}
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-col gap-3 rounded-(--radius-lg) border border-line bg-surface p-3 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input
            data-page-search="true"
            className="pl-9 pr-8"
            aria-label={t.vessels.searchVessels}
            placeholder={t.vessels.searchVessels}
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
          {search ? (
            <button
              type="button"
              onClick={() => handleSearchChange("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink"
              aria-label={t.common.clearSearch}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd className="pointer-events-none hidden sm:inline-flex absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-line bg-canvas px-1.5 py-0.2 font-mono text-[10px] text-ink-faint">
              /
            </kbd>
          )}
        </div>
        {vessels && (
          <div className="font-mono text-[12px] text-ink-muted">
            {t.common.showing} <span className="font-semibold text-ink">{filtered.length}</span> {t.common.of}{" "}
            <span className="font-semibold text-ink">{vessels.length}</span> {t.common.items}
          </div>
        )}
      </div>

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
      ) : isError && !vessels ? (
        <Panel>
          <EmptyState
            icon={AlertTriangle}
            title={lang === "th" ? "ไม่สามารถโหลดข้อมูลเรือได้" : "Couldn't load vessels"}
            description={error instanceof ApiError ? error.message : "Check the backend connection."}
            action={
              <Button size="sm" variant="secondary" onClick={() => refetch()}>
                {t.common.tryAgain}
              </Button>
            }
          />
        </Panel>
      ) : filtered.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Ship}
            title={search ? (lang === "th" ? "ไม่พบเรือที่ค้นหา" : "No matching vessels") : t.vessels.noVessels}
            description={
              search
                ? (lang === "th" ? "ลองค้นหาด้วยคำอื่น" : "Try searching with a different keyword.")
                : t.vessels.noVesselsDesc
            }
            action={
              !search &&
              canCreateVessel && (
                <Button size="sm" variant="primary" onClick={() => setDrawerOpen(true)}>
                  <Plus className="h-4 w-4" />
                  {t.vessels.newVessel}
                </Button>
              )
            }
          />
        </Panel>
      ) : (
        <div className="overflow-hidden rounded-(--radius-lg) border border-line bg-surface shadow-sm">
          <Table>
            <TableHeader className="bg-navbar [&_th]:text-white">
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4 sm:pl-5 w-[65%] sm:w-[55%]">{t.vessels.vesselName}</TableHead>
                <TableHead className="hidden sm:table-cell w-[25%]">{t.common.schedule}</TableHead>
                <TableHead className="w-[35%] sm:w-[20%] pr-4 text-right">
                  <span className="sr-only">{t.common.actions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.map((v) => (
                <TableRow key={v.id} className="group">
                  <TableCell className="pl-4 sm:pl-5">
                    <Link
                      to={`/vessels/${v.id}`}
                      className="flex items-center gap-3 group/link"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-(--radius-md) border border-accent/20 bg-accent-tint text-accent transition-transform group-hover/link:scale-105">
                        <Ship className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <span className="block truncate text-[14px] font-semibold text-ink group-hover/link:text-accent group-hover/link:underline">
                          {v.name}
                        </span>
                        <div className="flex sm:hidden items-center gap-1 font-mono text-[11px] text-ink-muted mt-0.5">
                          <Calendar className="h-3 w-3 text-ink-faint" />
                          <span>
                            {new Date(v.createdAt).toLocaleDateString(undefined, {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            })}
                          </span>
                        </div>
                      </div>
                    </Link>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <div className="flex items-center gap-1.5 font-mono text-[12px] text-ink-muted">
                      <Calendar className="h-3.5 w-3.5 text-ink-faint" />
                      {new Date(v.createdAt).toLocaleDateString(undefined, {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </div>
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Link
                        to={`/vessels/${v.id}`}
                        className="flex h-8 w-8 items-center justify-center rounded-(--radius-sm) border border-accent/25 bg-accent-tint text-accent transition hover:bg-accent hover:text-accent-ink active:scale-90"
                        aria-label="View Projects"
                        title="View Projects"
                      >
                        <FolderKanban className="h-4 w-4" />
                      </Link>
                      {canUpdateVessel && (
                        <button
                          onClick={() => openEdit(v)}
                          className="flex h-8 w-8 items-center justify-center rounded-(--radius-sm) border border-line bg-surface text-ink-muted transition hover:bg-chrome hover:text-ink active:scale-90 cursor-pointer"
                          aria-label="Edit vessel"
                          title="Edit vessel"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {canDeleteVessel && (
                        <ConfirmPopover
                          trigger={
                            <button
                              className="flex h-8 w-8 items-center justify-center rounded-(--radius-sm) border border-line bg-surface text-ink-muted transition hover:border-danger/30 hover:bg-danger-tint hover:text-danger active:scale-90 cursor-pointer"
                              aria-label="Delete vessel"
                              title="Delete vessel"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          }
                          title={`Delete ${v.name}?`}
                          description="A vessel with projects still attached can't be deleted."
                          loading={deleteVessel.isPending}
                          onConfirm={() => handleDelete(v)}
                        />
                      )}
                    </div>
                  </TableCell>
                </TableRow>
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

      <VesselDrawer open={drawerOpen} onOpenChange={handleDrawerChange} vessel={editTarget} />
    </div>
  );
}
