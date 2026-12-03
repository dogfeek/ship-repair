import { useState, useMemo } from "react";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { SegmentedControl } from "@/components/ui/SegmentedControl.tsx";
import {
  Clock,
  Search,
  Sunrise,
  Sunset,
  Sun,
  Moon,
  User,
  X,
  Calendar,
} from "lucide-react";
import {
  type TechnicianDispatch,
  DISPATCH_STATUS_LABELS,
  DISPATCH_ROLE_LABELS,
  type DispatchRole,
} from "@/api/technician-dispatches.ts";
import { useLanguage } from "@/contexts/language.tsx";
import { cn } from "@/lib/utils.ts";

type StatusFilter = "active" | "completed" | "all";

const STATUS_PRIORITY: Record<string, number> = {
  in_progress: 0,
  scheduled: 1,
  completed: 2,
};

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function AllDispatchesDrawer({
  open,
  onOpenChange,
  dispatches = [],
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dispatches: TechnicianDispatch[];
}) {
  const { lang, t } = useLanguage();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");

  const todayIso = useMemo(() => getTodayIso(), []);

  const activeCount = useMemo(
    () =>
      dispatches.filter(
        (d) => d.status === "in_progress" || d.status === "scheduled",
      ).length,
    [dispatches],
  );

  const completedCount = useMemo(
    () => dispatches.filter((d) => d.status === "completed").length,
    [dispatches],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dispatches.filter((d) => {
      const matchQuery =
        !q ||
        (d.technicianName || "").toLowerCase().includes(q) ||
        (d.taskDescription || "").toLowerCase().includes(q) ||
        (d.date || "").includes(q);

      const matchStatus =
        statusFilter === "all" ||
        (statusFilter === "active" &&
          (d.status === "in_progress" || d.status === "scheduled")) ||
        (statusFilter === "completed" && d.status === "completed");

      return matchQuery && matchStatus;
    });
  }, [dispatches, search, statusFilter]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, TechnicianDispatch[]>();
    for (const disp of filtered) {
      const key = disp.date || "—";
      const list = map.get(key);
      if (list) {
        list.push(disp);
      } else {
        map.set(key, [disp]);
      }
    }

    const entries = Array.from(map.entries()).sort(([a], [b]) =>
      statusFilter === "active" ? a.localeCompare(b) : b.localeCompare(a),
    );

    for (const [, items] of entries) {
      items.sort((a, b) => {
        const pa = STATUS_PRIORITY[a.status] ?? 9;
        const pb = STATUS_PRIORITY[b.status] ?? 9;
        if (pa !== pb) return pa - pb;
        return (a.startTime || "").localeCompare(b.startTime || "");
      });
    }

    return entries;
  }, [filtered, statusFilter]);

  const filterTabs: { id: StatusFilter; label: string; count: number }[] = [
    {
      id: "active",
      label: lang === "th" ? "กำลังทำ/ตามแผน" : "Active",
      count: activeCount,
    },
    {
      id: "completed",
      label: lang === "th" ? "เสร็จสิ้น" : "Completed",
      count: completedCount,
    },
    {
      id: "all",
      label: lang === "th" ? "ทั้งหมด" : "All",
      count: dispatches.length,
    },
  ];

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={
        lang === "th"
          ? "ตารางเวลาการกระจายงานช่างทั้งหมด"
          : "All Active Dispatches Schedule"
      }
      subtitle={
        lang === "th"
          ? `กะงานที่กำลังทำหรือตามแผน ${activeCount} รายการ จากทั้งหมด ${dispatches.length} รายการ`
          : `${activeCount} active or scheduled shifts across ${dispatches.length} total dispatches`
      }
      width="560px"
      footer={({ requestClose }) => (
        <Button variant="ghost" onClick={requestClose}>
          {lang === "th" ? "ปิดหน้าต่าง" : "Close"}
        </Button>
      )}
    >
      <div className="space-y-4">
        {/* Search & Filter Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                lang === "th"
                  ? "ค้นหาชื่อช่าง, ชื่องาน, หรือวันที่…"
                  : "Search technician, task, date…"
              }
              className="h-8 pl-8 pr-7 text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <SegmentedControl
            size="sm"
            ariaLabel={lang === "th" ? "กรองสถานะกะงาน" : "Filter dispatch status"}
            value={statusFilter}
            onChange={setStatusFilter}
            options={filterTabs.map((tab) => ({
              value: tab.id,
              label: tab.label,
              count: tab.count,
            }))}
          />
        </div>

        {/* Dispatches List Grouped by Date */}
        {groupedByDate.length === 0 ? (
          <div className="rounded-(--radius-lg) border border-dashed border-line bg-surface/50 p-8 text-center text-ink-muted">
            <Clock className="mx-auto h-8 w-8 text-ink-faint" />
            <p className="mt-2 text-[13px] font-medium text-ink">
              {statusFilter === "active" && dispatches.length > 0
                ? lang === "th"
                  ? "ไม่มีกะงานที่กำลังทำหรือตามแผน"
                  : "No active or scheduled dispatches"
                : lang === "th"
                  ? "ไม่พบกะงานที่ตรงกับเงื่อนไข"
                  : "No matching dispatches found"}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-faint">
              {statusFilter === "active" && dispatches.length > 0
                ? lang === "th"
                  ? `มีประวัติงานที่เสร็จแล้ว ${completedCount} รายการ`
                  : `There are ${completedCount} completed dispatches in history`
                : lang === "th"
                  ? "ลองเปลี่ยนคำค้นหา หรือกระจายงานในใบสั่งงาน"
                  : "Try adjusting filters or dispatch from a work order"}
            </p>
            {statusFilter === "active" && dispatches.length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                className="mt-3"
                onClick={() => setStatusFilter("all")}
              >
                {lang === "th"
                  ? `ดูทั้งหมด (${dispatches.length})`
                  : `View All (${dispatches.length})`}
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {groupedByDate.map(([dateKey, items]) => {
              const isToday = dateKey === todayIso;
              return (
                <div key={dateKey} className="space-y-1.5">
                  <div className="flex items-center justify-between px-0.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
                      <Calendar className="h-3.5 w-3.5 text-accent" />
                      <span className="font-mono">{dateKey}</span>
                      {isToday && (
                        <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                          {lang === "th" ? "วันนี้" : "Today"}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-ink-faint">
                      {items.length}{" "}
                      {lang === "th" ? "รายการ" : items.length === 1 ? "shift" : "shifts"}
                    </span>
                  </div>

                  <div className="divide-y divide-line/70 overflow-hidden rounded-(--radius-md) border border-line bg-surface">
                    {items.map((disp) => {
                      const roleKey = disp.role as DispatchRole;
                      const roleLabel = DISPATCH_ROLE_LABELS[roleKey]
                        ? DISPATCH_ROLE_LABELS[roleKey][lang]
                        : disp.role;
                      const statusInfo =
                        DISPATCH_STATUS_LABELS[disp.status] ??
                        DISPATCH_STATUS_LABELS.scheduled;

                      return (
                        <div
                          key={disp.id}
                          className="px-3 py-2.5 transition hover:bg-chrome/50"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="inline-flex items-center gap-1 rounded bg-chrome px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink">
                                {disp.slotType === "morning" && (
                                  <Sunrise className="h-3 w-3 text-blue-500" />
                                )}
                                {disp.slotType === "afternoon" && (
                                  <Sunset className="h-3 w-3 text-emerald-500" />
                                )}
                                {disp.slotType === "full_day" && (
                                  <Sun className="h-3 w-3 text-amber-500" />
                                )}
                                {(disp.slotType === "custom" ||
                                  disp.endTime > "17:00" ||
                                  disp.startTime < "08:00") && (
                                  <Moon className="h-3 w-3 text-purple-500" />
                                )}
                                <span>
                                  {disp.startTime}–{disp.endTime}
                                </span>
                                <span className="text-ink-faint font-normal">
                                  ({disp.hours} {t.common.hours})
                                </span>
                              </span>

                              <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-ink">
                                <User className="h-3 w-3 text-accent" />
                                {disp.technicianName}
                              </span>
                              <span className="text-[11px] text-ink-muted">
                                · {roleLabel}
                              </span>
                            </div>

                            <span
                              className={cn(
                                "shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold",
                                statusInfo.color,
                              )}
                            >
                              {statusInfo[lang]}
                            </span>
                          </div>

                          <p
                            title={disp.taskDescription}
                            className="mt-1 line-clamp-2 text-[12px] leading-snug text-ink-muted"
                          >
                            {disp.taskDescription}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Drawer>
  );
}
