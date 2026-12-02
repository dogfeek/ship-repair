import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Settings, Plus, Pencil, Trash2, Tag, Search, X } from "lucide-react";
import { Button } from "@/components/ui/Button.tsx";
import { PageHeader } from "@/components/ui/PageHeader.tsx";
import { Panel } from "@/components/ui/Panel.tsx";
import { Input } from "@/components/ui/Input.tsx";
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
import { WorkTypeDrawer } from "@/components/drawers/WorkTypeDrawer.tsx";
import { useWorkTypes, useDeleteWorkType, type WorkType } from "@/api/work-types.ts";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import { ApiError } from "@/api/client.ts";

const PAGE_SIZE = 10;

export default function WorkTypesPage() {
  const { lang } = useLanguage();
  const { hasPermission } = useCurrentUser();
  const canManageWorkTypes = hasPermission(PERMISSIONS.WORK_ORDERS_UPDATE) || hasPermission(PERMISSIONS.PROJECTS_UPDATE);
  const { data: workTypes, isLoading, isError, error, refetch } = useWorkTypes();
  const deleteWorkType = useDeleteWorkType();

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<WorkType | null>(null);

  const filtered = useMemo(() => {
    if (!workTypes) return [];
    const q = search.trim().toLowerCase();
    if (!q) return workTypes;
    return workTypes.filter(
      (wt) => wt.name.toLowerCase().includes(q) || String(wt.code).includes(q),
    );
  }, [workTypes, search]);

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const handleSearchChange = (val: string) => {
    setSearch(val);
    setPage(1);
  };

  const openEdit = (wt: WorkType) => {
    setEditTarget(wt);
    setDrawerOpen(true);
  };
  const handleDrawerChange = (open: boolean) => {
    setDrawerOpen(open);
    if (!open) setEditTarget(null);
  };

  const handleDelete = async (wt: WorkType) => {
    try {
      await deleteWorkType.mutateAsync(wt.id);
      toast.success(lang === "th" ? `ลบ "${wt.name}" เรียบร้อย` : `Deleted ${wt.name}`);
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : lang === "th"
            ? "ไม่สามารถลบหมวดหมู่งานได้"
            : "Failed to delete work type",
      );
    }
  };

  return (
    <div className="mx-auto max-w-[800px] px-4 sm:px-5 py-4 sm:py-8">
      <PageHeader
        title={lang === "th" ? "หมวดหมู่งานซ่อมบำรุง" : "Work Types"}
        description={lang === "th" ? "หมวดหมู่งานซ่อมบำรุงและประเภทงานบริการมาตรฐาน" : "Standardized trade classifications and service categories"}
        actions={
          canManageWorkTypes ? (
            <Button variant="primary" size="sm" onClick={() => setDrawerOpen(true)}>
              <Plus className="h-4 w-4" />
              {lang === "th" ? "เพิ่มหมวดหมู่งาน" : "New Work Type"}
            </Button>
          ) : undefined
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input
            className="pl-9 pr-8"
            placeholder={lang === "th" ? "ค้นหาหมวดหมู่งาน…" : "Search work types…"}
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
          {search && (
            <button
              type="button"
              onClick={() => handleSearchChange("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink"
              aria-label={lang === "th" ? "ล้างคำค้นหา" : "Clear search"}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {workTypes && (
          <div className="font-mono text-[12px] text-ink-muted">
            {lang === "th" ? "แสดง " : "Showing "}
            <span className="font-semibold text-ink">{filtered.length}</span>
            {lang === "th" ? " จาก " : " of "}
            <span className="font-semibold text-ink">{workTypes.length}</span>
            {lang === "th" ? " รายการ" : " types"}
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
      ) : isError && !workTypes ? (
        <Panel>
          <EmptyState
            icon={Settings}
            title={lang === "th" ? "ไม่สามารถโหลดหมวดหมู่งานได้" : "Couldn't load work types"}
            description={
              error instanceof ApiError
                ? error.message
                : lang === "th"
                  ? "กรุณาตรวจสอบการเชื่อมต่อเซิร์ฟเวอร์"
                  : "Check the backend connection."
            }
            action={
              <Button size="sm" variant="secondary" onClick={() => refetch()}>
                {lang === "th" ? "ลองใหม่" : "Try again"}
              </Button>
            }
          />
        </Panel>
      ) : filtered.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Settings}
            title={
              search
                ? lang === "th"
                  ? "ไม่พบหมวดหมู่งานที่ค้นหา"
                  : "No matching work types"
                : lang === "th"
                  ? "ยังไม่มีหมวดหมู่งาน"
                  : "No work types yet"
            }
            description={
              search
                ? lang === "th"
                  ? "ลองค้นหาด้วยคำอื่น"
                  : "Try searching with a different keyword."
                : lang === "th"
                  ? "เพิ่มหมวดหมู่งานแรกเพื่อใช้จัดกลุ่มใบสั่งงาน"
                  : "Add your first work type to classify work orders."
            }
            action={
              !search &&
              canManageWorkTypes && (
                <Button size="sm" variant="primary" onClick={() => setDrawerOpen(true)}>
                  <Plus className="h-4 w-4" />
                  {lang === "th" ? "เพิ่มหมวดหมู่งาน" : "New Work Type"}
                </Button>
              )
            }
          />
        </Panel>
      ) : (
        <div className="overflow-hidden rounded-(--radius-lg) border border-line bg-surface shadow-sm">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-28 pl-5">{lang === "th" ? "รหัส" : "Code"}</TableHead>
                <TableHead>{lang === "th" ? "ชื่อหมวดหมู่งาน" : "Work Type Name"}</TableHead>
                <TableHead className="w-20 pr-4 text-right">
                  <span className="sr-only">{lang === "th" ? "จัดการ" : "Actions"}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.map((wt) => (
                <TableRow key={wt.id} className="group">
                  <TableCell className="pl-5">
                    <span className="inline-block rounded border border-line/70 bg-canvas/60 px-2 py-0.5 font-mono text-[12px] font-semibold text-ink">
                      #{wt.code}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-(--radius-md) border border-accent/20 bg-accent-tint text-accent">
                        <Tag className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-[14px] font-semibold text-ink">{wt.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {canManageWorkTypes && (
                        <>
                          <button
                            onClick={() => openEdit(wt)}
                            className="flex h-8 w-8 items-center justify-center rounded-(--radius-sm) p-1 text-ink-faint transition hover:bg-surface hover:text-ink active:scale-90 cursor-pointer"
                            aria-label="Edit"
                            title="Edit"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <ConfirmPopover
                            trigger={
                              <button
                                className="flex h-8 w-8 items-center justify-center rounded-(--radius-sm) p-1 text-ink-faint transition hover:bg-danger-tint hover:text-danger active:scale-90 cursor-pointer"
                                aria-label={lang === "th" ? "ลบ" : "Delete"}
                                title={lang === "th" ? "ลบ" : "Delete"}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            }
                            title={lang === "th" ? `ลบ "${wt.name}"?` : `Delete ${wt.name}?`}
                            description={
                              lang === "th"
                                ? "หมวดหมู่งานที่ถูกใช้งานในใบสั่งงานแล้วจะไม่สามารถลบได้"
                                : "A work type still used by a work order can't be deleted."
                            }
                            loading={deleteWorkType.isPending}
                            onConfirm={() => handleDelete(wt)}
                          />
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            totalItems={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}

      <WorkTypeDrawer open={drawerOpen} onOpenChange={handleDrawerChange} workType={editTarget} />
    </div>
  );
}
