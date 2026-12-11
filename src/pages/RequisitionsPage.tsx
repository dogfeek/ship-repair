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
import { StatusTag } from "@/components/ui/Tag.tsx";
import { EmptyState } from "@/components/ui/EmptyState.tsx";
import { Button } from "@/components/ui/Button.tsx";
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

export default function RequisitionsPage() {
  const { lang } = useLanguage();
  const navigate = useNavigate();
  const { hasPermission } = useCurrentUser();
  const canReadRequisitions = hasPermission(PERMISSIONS.REQUISITIONS_READ);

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
        if (b.stats.pending !== a.stats.pending) return b.stats.pending - a.stats.pending;
        if (b.stats.total !== a.stats.total) return b.stats.total - a.stats.total;
        return (b.wo.number || "").localeCompare(a.wo.number || "");
      });
  }, [enrichedWorkOrders, filterMode, query]);

  const isLoading = woLoading || reqLoading;

  const summaryItems = [
    {
      label: lang === "th" ? "ใบงานที่มีการเบิก" : "WOs with Requisitions",
      value: kpis.woWithReqs,
      icon: ClipboardList,
      tone: "text-accent bg-accent-tint",
    },
    {
      label: lang === "th" ? "ใบขอเบิกทั้งหมด" : "Total Requisitions",
      value: kpis.totalReqs,
      icon: Package,
      tone: "text-ink bg-chrome",
    },
    {
      label: lang === "th" ? "รออนุมัติเบิก" : "Pending Issue",
      value: kpis.pendingReqs,
      icon: Clock,
      tone: "text-amber-700 bg-amber-50",
    },
    {
      label: lang === "th" ? "จ่ายของแล้ว" : "Approved / Issued",
      value: kpis.approvedReqs,
      icon: CheckCircle2,
      tone: "text-emerald-700 bg-emerald-50",
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-5 sm:px-6">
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

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {summaryItems.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="flex items-center justify-between gap-2 rounded-(--radius-md) border border-line bg-surface px-3.5 py-2.5 shadow-2xs"
            >
              <div className="min-w-0">
                <div className="truncate text-[11px] font-medium text-ink-muted">{item.label}</div>
                <div className="mt-0.5 font-display text-lg font-bold leading-tight text-ink tabular-nums">
                  {item.value}
                </div>
              </div>
              <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", item.tone)}>
                <Icon className="h-4 w-4" />
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === "th"
                ? "ค้นหาเลข WO, ชื่องาน, ชื่อเรือ, โครงการ..."
                : "Search WO number, title, vessel, project..."
            }
            className="w-full rounded-lg border border-line bg-surface py-1.5 pl-8 pr-3 text-xs text-ink outline-none focus:border-accent"
          />
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-chrome/70 p-0.5 text-xs">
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
                "cursor-pointer rounded-md px-2.5 py-1 font-medium transition",
                filterMode === opt.value
                  ? "bg-surface text-ink shadow-2xs"
                  : "text-ink-muted hover:text-ink",
              )}
            >
              {opt.label}
            </button>
          ))}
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
        <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-2xs">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-line bg-chrome/60 text-[11.5px] font-semibold text-ink-muted">
              <tr>
                <th className="px-3.5 py-2.5">{lang === "th" ? "เลขใบสั่งงาน" : "Work Order"}</th>
                <th className="px-3.5 py-2.5">{lang === "th" ? "ชื่องาน" : "Title"}</th>
                <th className="px-3.5 py-2.5">{lang === "th" ? "เรือ / โครงการ" : "Vessel / Project"}</th>
                <th className="px-3.5 py-2.5">{lang === "th" ? "สถานะใบงาน" : "WO Status"}</th>
                <th className="px-3.5 py-2.5">{lang === "th" ? "สรุปใบเบิก" : "Requisitions"}</th>
                <th className="px-3.5 py-2.5 text-right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {filtered.map(({ wo, stats }) => (
                <tr
                  key={wo.id}
                  onClick={() => navigate(`/requisitions/${wo.id}`)}
                  className="cursor-pointer hover:bg-canvas/80 transition"
                >
                  <td className="px-3.5 py-2.5 font-mono text-xs font-bold text-accent">
                    {wo.number || "—"}
                  </td>
                  <td className="px-3.5 py-2.5 font-semibold text-ink">{wo.title}</td>
                  <td className="px-3.5 py-2.5 text-xs text-ink-muted">
                    <div className="font-medium text-ink">{wo.vesselName || "—"}</div>
                    <div>{wo.projectName || "—"}</div>
                  </td>
                  <td className="px-3.5 py-2.5">
                    <StatusTag value={wo.status} />
                  </td>
                  <td className="px-3.5 py-2.5">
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
                  <td className="px-3.5 py-2.5 text-right">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
                      <span>{lang === "th" ? "ดูของที่เบิก" : "View Parts"}</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
