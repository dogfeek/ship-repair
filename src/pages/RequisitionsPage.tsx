import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  ClipboardList,
  Package,
  Search,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader.tsx";
import { StatCard, type StatCardTone } from "@/components/ui/StatCard.tsx";
import { StatusTag } from "@/components/ui/Tag.tsx";
import { EmptyState } from "@/components/ui/EmptyState.tsx";
import { Button } from "@/components/ui/Button.tsx";
import {
  SortableTableHead,
  TableDensityToggle,
  type TableDensity,
} from "@/components/ui/table.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import { useOperationsOverview } from "@/api/operations-overview.ts";
import {
  extractWorkOrderNumberFromNote,
  getEffectiveRequestStatus,
  useInventoryRequisitions,
} from "@/api/inventory-requisitions.ts";
import { cn } from "@/lib/utils.ts";

type WoReqFilter = "has_req" | "pending" | "all";
type ReqSortKey = "number" | "title" | "vessel" | "status" | "total";

export default function RequisitionsPage() {
  const { lang } = useLanguage();
  const navigate = useNavigate();
  const { hasPermission } = useCurrentUser();
  const canReadRequisitions = hasPermission(PERMISSIONS.REQUISITIONS_READ);
  const [reqSort, setReqSort] = useState<{ key: ReqSortKey; dir: "asc" | "desc" }>({
    key: "total",
    dir: "desc",
  });
  const [density, setDensity] = useState<TableDensity>("comfortable");

  const toggleReqSort = (key: ReqSortKey) => {
    setReqSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "total" ? "desc" : "asc" },
    );
  };

  const { workOrders, isLoading: woLoading, isError: woError, refetchAll } = useOperationsOverview();
  const {
    data: requisitions = [],
    isLoading: reqLoading,
    isError: reqError,
    refetch: refetchReqs,
  } = useInventoryRequisitions({
    enabled: canReadRequisitions,
  });

  const [query, setQuery] = useState("");
  const [filterMode, setFilterMode] = useState<WoReqFilter>("has_req");

  const reqStatsByWoNumber = useMemo(() => {
    const map = new Map<string, { total: number; pending: number; approved: number }>();
    for (const req of requisitions) {
      const woNum = extractWorkOrderNumberFromNote(req.note);
      if (!woNum) continue;
      const eff = getEffectiveRequestStatus(req);
      if (eff === "rejected" || eff === "expired") continue;
      const curr = map.get(woNum) ?? { total: 0, pending: 0, approved: 0 };
      curr.total += 1;
      if (eff === "pending") curr.pending += 1;
      else if (eff === "approved") curr.approved += 1;
      map.set(woNum, curr);
    }
    return map;
  }, [requisitions]);

  const enrichedWorkOrders = useMemo(() => {
    return workOrders
      .map((wo) => {
        const key = (wo.number || "").trim().toUpperCase();
        const stats = reqStatsByWoNumber.get(key) ?? { total: 0, pending: 0, approved: 0 };
        return { wo, stats };
      })
      .filter(({ wo, stats }) => wo.status !== "cancelled" || stats.total > 0);
  }, [workOrders, reqStatsByWoNumber]);

  const kpis = useMemo(() => {
    let woWithReqs = 0;
    let totalReqs = 0;
    let pendingReqs = 0;
    let approvedReqs = 0;
    for (const { stats } of enrichedWorkOrders) {
      if (stats.total > 0) woWithReqs += 1;
      totalReqs += stats.total;
      pendingReqs += stats.pending;
      approvedReqs += stats.approved;
    }
    return { woWithReqs, totalReqs, pendingReqs, approvedReqs };
  }, [enrichedWorkOrders]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const mult = reqSort.dir === "asc" ? 1 : -1;
    return enrichedWorkOrders
      .filter(({ wo, stats }) => {
        if (filterMode === "has_req" && stats.total === 0) return false;
        if (filterMode === "pending" && stats.pending === 0) return false;
        if (!q) return true;
        return (
          (wo.number || "").toLowerCase().includes(q) ||
          (wo.title || "").toLowerCase().includes(q) ||
          (wo.vesselName || "").toLowerCase().includes(q) ||
          (wo.projectName || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (reqSort.key === "number") {
          return mult * (a.wo.number || "").localeCompare(b.wo.number || "", undefined, { numeric: true });
        }
        if (reqSort.key === "title") {
          return mult * (a.wo.title || "").localeCompare(b.wo.title || "");
        }
        if (reqSort.key === "vessel") {
          return mult * (a.wo.vesselName || "").localeCompare(b.wo.vesselName || "");
        }
        if (reqSort.key === "status") {
          return mult * (a.wo.status || "").localeCompare(b.wo.status || "");
        }
        if (a.stats.total !== b.stats.total) return mult * (a.stats.total - b.stats.total);
        if (a.stats.pending !== b.stats.pending) return mult * (a.stats.pending - b.stats.pending);
        return (b.wo.number || "").localeCompare(a.wo.number || "");
      });
  }, [enrichedWorkOrders, filterMode, query, reqSort]);

  const isLoading = woLoading || reqLoading;

  const summaryItems: { label: string; value: number; icon: typeof ClipboardList; tone: StatCardTone }[] = [
    {
      label: lang === "th" ? "ใบงานที่มีการเบิก" : "WOs with Requisitions",
      value: kpis.woWithReqs,
      icon: ClipboardList,
      tone: "teal",
    },
    {
      label: lang === "th" ? "ใบขอเบิกทั้งหมด" : "Total Requisitions",
      value: kpis.totalReqs,
      icon: Package,
      tone: "sky",
    },
    {
      label: lang === "th" ? "รออนุมัติเบิก" : "Pending Issue",
      value: kpis.pendingReqs,
      icon: Clock,
      tone: "amber",
    },
    {
      label: lang === "th" ? "จ่ายของแล้ว" : "Approved / Issued",
      value: kpis.approvedReqs,
      icon: CheckCircle2,
      tone: "emerald",
    },
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
      <PageHeader
        title={lang === "th" ? "เบิก–คืนอะไหล่ตามใบสั่งงาน" : "Parts Requisitions by Work Order"}
        description={
          lang === "th"
            ? "เลือกใบสั่งงาน (Work Order) เพื่อดูรายการอะไหล่ที่ขอเบิก ส่งคืน หรือติดตามสถานะจากคลัง"
            : "Select a work order to view requisitioned parts, submit returns, or track approvals."
        }
        leading={<Package className="h-5 w-5 text-accent" />}
        className="mb-0"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summaryItems.map((item, idx) => (
          <StatCard
            key={item.label}
            index={idx}
            label={item.label}
            value={item.value}
            icon={item.icon}
            tone={item.tone}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === "th"
                ? "ค้นหาเลข WO, ชื่องาน, ชื่อเรือ, โครงการ..."
                : "Search WO number, title, vessel, project..."
            }
            className="w-full rounded-lg border border-line bg-surface py-2 pl-9 pr-3 text-[13px] text-ink outline-none focus:border-accent"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-chrome/70 p-1 text-[12.5px]">
            {(
              [
                { value: "has_req", label: lang === "th" ? "มีรายการเบิก" : "Has Requisitions" },
                { value: "pending", label: lang === "th" ? "รออนุมัติเบิก" : "Pending Issue" },
                { value: "all", label: lang === "th" ? "ใบงานทั้งหมด" : "All Work Orders" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFilterMode(opt.value)}
                className={cn(
                  "cursor-pointer rounded-md px-3 py-1 font-medium transition",
                  filterMode === opt.value
                    ? "bg-surface text-ink shadow-2xs"
                    : "text-ink-muted hover:text-ink",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <TableDensityToggle value={density} onChange={setDensity} lang={lang} />
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-xl border border-line bg-surface px-6 py-10 text-center text-xs text-ink-muted">
          {lang === "th" ? "กำลังโหลดรายการใบสั่งงาน..." : "Loading work orders..."}
        </div>
      ) : (woError && workOrders.length === 0) || (reqError && requisitions.length === 0) ? (
        <EmptyState
          icon={AlertTriangle}
          title={lang === "th" ? "โหลดข้อมูลไม่สำเร็จ" : "Failed to load data"}
          description={
            lang === "th"
              ? "กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่อีกครั้ง"
              : "Please check your connection and try again."
          }
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                refetchAll();
                void refetchReqs();
              }}
            >
              {lang === "th" ? "ลองใหม่" : "Retry"}
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Package}
          title={
            lang === "th"
              ? "ไม่พบใบสั่งงานในหมวดนี้"
              : "No work orders found in this view"
          }
          description={
            filterMode !== "all"
              ? lang === "th"
                ? "ลองสลับไปดู 'ใบงานทั้งหมด' เพื่อเลือกใบสั่งงานและขอเบิกอะไหล่ใหม่"
                : "Switch to 'All Work Orders' to select a work order and request parts."
              : undefined
          }
          action={
            filterMode !== "all" ? (
              <Button size="sm" variant="secondary" onClick={() => setFilterMode("all")}>
                {lang === "th" ? "ดูใบงานทั้งหมด" : "Show All Work Orders"}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="max-h-[68vh] overflow-auto rounded-xl border border-line bg-surface shadow-2xs">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead className="sticky top-0 z-10 border-b border-line bg-canvas/95 backdrop-blur-xs">
              <tr>
                <SortableTableHead
                  active={reqSort.key === "number"}
                  direction={reqSort.dir}
                  onSort={() => toggleReqSort("number")}
                  className="px-3.5"
                >
                  {lang === "th" ? "เลขใบสั่งงาน" : "Work Order"}
                </SortableTableHead>
                <SortableTableHead
                  active={reqSort.key === "title"}
                  direction={reqSort.dir}
                  onSort={() => toggleReqSort("title")}
                  className="px-3.5"
                >
                  {lang === "th" ? "ชื่องาน" : "Title"}
                </SortableTableHead>
                <SortableTableHead
                  active={reqSort.key === "vessel"}
                  direction={reqSort.dir}
                  onSort={() => toggleReqSort("vessel")}
                  className="px-3.5"
                >
                  {lang === "th" ? "เรือ / โครงการ" : "Vessel / Project"}
                </SortableTableHead>
                <SortableTableHead
                  active={reqSort.key === "status"}
                  direction={reqSort.dir}
                  onSort={() => toggleReqSort("status")}
                  className="px-3.5"
                >
                  {lang === "th" ? "สถานะใบงาน" : "WO Status"}
                </SortableTableHead>
                <SortableTableHead
                  active={reqSort.key === "total"}
                  direction={reqSort.dir}
                  onSort={() => toggleReqSort("total")}
                  className="px-3.5"
                >
                  {lang === "th" ? "สรุปใบเบิก" : "Requisitions"}
                </SortableTableHead>
                <th className="px-3.5 py-2.5 text-right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {filtered.map(({ wo, stats }) => {
                const cellPad = density === "compact" ? "py-1.5" : "py-2.5";
                return (
                <tr
                  key={wo.id}
                  onClick={() => navigate(`/requisitions/${wo.id}`)}
                  className="cursor-pointer hover:bg-canvas/80 transition"
                >
                  <td className={cn("px-3.5 font-mono text-xs font-bold text-accent", cellPad)}>
                    {wo.number || "—"}
                  </td>
                  <td className={cn("px-3.5 font-semibold text-ink", cellPad)}>{wo.title}</td>
                  <td className={cn("px-3.5 text-xs text-ink-muted", cellPad)}>
                    <div className="font-medium text-ink">{wo.vesselName || "—"}</div>
                    <div>{wo.projectName || "—"}</div>
                  </td>
                  <td className={cn("px-3.5", cellPad)}>
                    <StatusTag value={wo.status} />
                  </td>
                  <td className={cn("px-3.5", cellPad)}>
                    {stats.total === 0 ? (
                      <span className="text-xs text-ink-faint">
                        {lang === "th" ? "ยังไม่เบิก" : "None"}
                      </span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1 text-[11.5px]">
                        <span className="rounded-full border border-line bg-canvas px-2 py-0.5 font-semibold text-ink">
                          {stats.total} {lang === "th" ? "ใบ" : "reqs"}
                        </span>
                        {stats.pending > 0 && (
                          <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
                            {lang === "th" ? `รออนุมัติ ${stats.pending}` : `${stats.pending} pending`}
                          </span>
                        )}
                        {stats.approved > 0 && (
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800">
                            {lang === "th" ? `จ่ายแล้ว ${stats.approved}` : `${stats.approved} issued`}
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className={cn("px-3.5 text-right", cellPad)}>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
                      <span>{lang === "th" ? "ดูของที่เบิก" : "View Parts"}</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
