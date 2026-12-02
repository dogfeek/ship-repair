import { useState, useMemo } from "react";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { Input } from "@/components/ui/Input.tsx";
import {
  Clock,
  Search,
  Sunrise,
  Sunset,
  Sun,
  Moon,
  User,
  Wrench,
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
  const [statusFilter, setStatusFilter] = useState("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dispatches.filter((d) => {
      const matchQuery =
        !q ||
        (d.technicianName || "").toLowerCase().includes(q) ||
        (d.taskDescription || "").toLowerCase().includes(q) ||
        (d.date || "").includes(q);

      const matchStatus =
        statusFilter === "all" || d.status === statusFilter;

      return matchQuery && matchStatus;
    });
  }, [dispatches, search, statusFilter]);

  const activeCount = dispatches.filter(
    (d) => d.status === "in_progress" || d.status === "scheduled",
  ).length;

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
          ? `ภาพรวมกะงานที่มอบหมายให้ช่างเทคนิคทุกใบสั่งงาน (กำลังปฏิบัติงาน ${activeCount} รายการ)`
          : `Active shifts scheduled across all work orders (${activeCount} currently on task)`
      }
      width="540px"
      footer={({ requestClose }) => (
        <Button variant="ghost" onClick={requestClose}>
          {lang === "th" ? "ปิดหน้าต่าง" : "Close"}
        </Button>
      )}
    >
      <div className="space-y-4">
        {/* Working Shift Standard Banner */}
        <div className="rounded-(--radius-md) border border-accent/20 bg-accent-tint/30 p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-ink-muted">
            <span className="flex items-center gap-1 text-accent">
              <Sunrise className="h-3.5 w-3.5" /> 08:00 น. เริ่มงาน
            </span>
            <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-amber-600 font-mono">
              12:00 - 13:00 พักเที่ยง
            </span>
            <span className="flex items-center gap-1 text-rose-500">
              <Sunset className="h-3.5 w-3.5" /> 17:00 น. เลิกงาน
            </span>
          </div>
        </div>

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

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className={cn(
                "rounded px-2.5 py-1 text-[11px] font-medium transition",
                statusFilter === "all"
                  ? "bg-accent text-white"
                  : "bg-surface text-ink-muted hover:bg-chrome border border-line",
              )}
            >
              {lang === "th" ? "ทั้งหมด" : "All"} ({dispatches.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("in_progress")}
              className={cn(
                "rounded px-2.5 py-1 text-[11px] font-medium transition",
                statusFilter === "in_progress"
                  ? "bg-accent text-white"
                  : "bg-surface text-ink-muted hover:bg-chrome border border-line",
              )}
            >
              {lang === "th" ? "กำลังทำ" : "Active"}
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("scheduled")}
              className={cn(
                "rounded px-2.5 py-1 text-[11px] font-medium transition",
                statusFilter === "scheduled"
                  ? "bg-accent text-white"
                  : "bg-surface text-ink-muted hover:bg-chrome border border-line",
              )}
            >
              {lang === "th" ? "ตามแผน" : "Scheduled"}
            </button>
          </div>
        </div>

        {/* Dispatches List */}
        {filtered.length === 0 ? (
          <div className="rounded-(--radius-lg) border border-dashed border-line bg-surface/50 p-8 text-center text-ink-muted">
            <Clock className="mx-auto h-8 w-8 text-ink-faint" />
            <p className="mt-2 text-[13px] font-medium text-ink">
              {lang === "th"
                ? "ไม่พบกะงานที่ตรงกับเงื่อนไข"
                : "No matching dispatches found"}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-faint">
              {lang === "th"
                ? "ลองเปลี่ยนคำค้นหา หรือกระจายงานในใบสั่งงาน"
                : "Try adjusting filters or dispatch from a work order"}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((disp) => {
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
                  className="rounded-(--radius-md) border border-line bg-surface p-3.5 shadow-2xs hover:border-accent/40 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-7 px-2 shrink-0 items-center justify-center rounded border border-line bg-chrome text-ink font-mono text-[11px] font-semibold">
                        <User className="h-3 w-3 mr-1 text-accent" />
                        <span>{disp.technicianName}</span>
                      </div>
                      <span className="text-[11px] font-medium text-ink-muted">
                        · {roleLabel}
                      </span>
                    </div>

                    <span
                      className={cn(
                        "rounded px-2 py-0.5 text-[10px] font-semibold border",
                        statusInfo.color,
                      )}
                    >
                      {statusInfo[lang]}
                    </span>
                  </div>

                  {/* Task Instructions */}
                  <p className="mt-2 text-[12px] font-medium text-ink leading-relaxed">
                    {disp.taskDescription}
                  </p>

                  {/* Shift Time & Date */}
                  <div className="mt-2.5 flex items-center justify-between border-t border-line/60 pt-2 text-[11px]">
                    <div className="flex items-center gap-1.5 text-ink-muted">
                      <Calendar className="h-3 w-3 text-ink-faint" />
                      <span className="font-mono">{disp.date}</span>
                    </div>

                    <div className="inline-flex items-center gap-1 rounded bg-chrome px-2 py-0.5 font-mono text-[11px] font-semibold text-ink">
                      {disp.slotType === "morning" && (
                        <Sunrise className="h-3 w-3 text-blue-500" />
                      )}
                      {disp.slotType === "afternoon" && (
                        <Sunset className="h-3 w-3 text-emerald-500" />
                      )}
                      {disp.slotType === "full_day" && (
                        <Sun className="h-3 w-3 text-amber-500" />
                      )}
                      {(disp.slotType === "custom" || disp.endTime > "17:00" || disp.startTime < "08:00") && (
                        <Moon className="h-3 w-3 text-purple-500" />
                      )}
                      <span>
                        {disp.startTime} - {disp.endTime}{lang === "th" ? " น." : ""}
                      </span>
                      <span className="text-ink-faint font-normal">
                        ({disp.hours} {t.common.hours})
                      </span>
                    </div>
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
