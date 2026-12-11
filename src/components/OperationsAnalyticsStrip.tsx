import { useMemo } from "react";
import { motion } from "motion/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { OverviewWorkOrder } from "@/api/operations-overview.ts";
import type { Vessel } from "@/api/vessels.ts";
import type { Language } from "@/lib/i18n.ts";

type WoFilterTarget = "all" | "in_progress" | "open" | "on_hold" | "completed";

export function OperationsAnalyticsStrip({
  workOrders,
  vessels,
  lang,
  onSelectStatusFilter,
}: {
  workOrders: OverviewWorkOrder[];
  vessels: Vessel[];
  lang: Language;
  onSelectStatusFilter: (filter: WoFilterTarget) => void;
}) {
  const nonCancelled = useMemo(
    () => workOrders.filter((w) => w.status !== "cancelled"),
    [workOrders],
  );

  const statusData = useMemo(() => {
    const counts = {
      open: 0,
      in_progress: 0,
      on_hold: 0,
      completed: 0,
    };
    for (const wo of nonCancelled) {
      if (wo.status === "open") counts.open += 1;
      else if (wo.status === "in_progress") counts.in_progress += 1;
      else if (wo.status === "on_hold") counts.on_hold += 1;
      else if (wo.status === "completed") counts.completed += 1;
    }
    return [
      {
        key: "open" as const,
        filter: "open" as WoFilterTarget,
        name: lang === "th" ? "เปิดงาน" : "Open",
        value: counts.open,
        color: "#1d4ed8",
      },
      {
        key: "in_progress" as const,
        filter: "in_progress" as WoFilterTarget,
        name: lang === "th" ? "กำลังดำเนินการ" : "In Progress",
        value: counts.in_progress,
        color: "#0d9488",
      },
      {
        key: "on_hold" as const,
        filter: "on_hold" as WoFilterTarget,
        name: lang === "th" ? "พักงาน" : "On Hold",
        value: counts.on_hold,
        color: "#b45309",
      },
      {
        key: "completed" as const,
        filter: "completed" as WoFilterTarget,
        name: lang === "th" ? "เสร็จสิ้น" : "Completed",
        value: counts.completed,
        color: "#047857",
      },
    ];
  }, [nonCancelled, lang]);

  const totalWo = nonCancelled.length;
  const completedWo = statusData.find((s) => s.key === "completed")?.value ?? 0;
  const completionPct = totalWo > 0 ? Math.round((completedWo / totalWo) * 100) : 0;

  const pieSegments = useMemo(
    () => statusData.filter((s) => s.value > 0),
    [statusData],
  );

  const vesselBarData = useMemo(() => {
    const vesselNameMap = new Map(vessels.map((v) => [v.id, v.name]));
    const byVessel = new Map<
      string,
      { name: string; active: number; completed: number; total: number }
    >();

    for (const wo of nonCancelled) {
      const vid = wo.vesselId || wo.vesselName || "unknown";
      const fullName =
        wo.vesselName || vesselNameMap.get(wo.vesselId) || (lang === "th" ? "ไม่ระบุเรือ" : "Unknown");
      const shortName = fullName.length > 14 ? `${fullName.slice(0, 13)}…` : fullName;
      const curr = byVessel.get(vid) ?? {
        name: shortName,
        active: 0,
        completed: 0,
        total: 0,
      };
      if (wo.status === "completed") curr.completed += 1;
      else curr.active += 1;
      curr.total += 1;
      byVessel.set(vid, curr);
    }

    return Array.from(byVessel.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
  }, [nonCancelled, vessels, lang]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Work Order Status Donut */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="lg:col-span-5 rounded-[10px] border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(11,31,58,0.04)]"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[14.5px] font-bold text-ink">
              {lang === "th" ? "สัดส่วนสถานะใบสั่งงาน" : "Work Order Status Mix"}
            </h2>
            <p className="text-[11.5px] text-ink-faint">
              {lang === "th"
                ? "คลิกที่รายการเพื่อกรองตารางด้านล่าง"
                : "Click a status row to filter below"}
            </p>
          </div>
          <span className="rounded-full border border-accent/25 bg-accent-tint px-2.5 py-0.5 font-mono text-[11px] font-semibold text-accent-hover">
            {totalWo} WO
          </span>
        </div>

        {totalWo === 0 ? (
          <div className="flex h-44 items-center justify-center text-xs text-ink-faint">
            {lang === "th" ? "ยังไม่มีข้อมูลใบสั่งงาน" : "No work orders yet"}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <div className="relative h-44 w-44 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieSegments}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={70}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {pieSegments.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0b1f3a",
                      border: "1px solid #1e3a5f",
                      borderRadius: "8px",
                      color: "#ffffff",
                      fontSize: "12px",
                      boxShadow: "0 10px 24px -6px rgba(11,31,58,0.35)",
                    }}
                    itemStyle={{ color: "#e2e8f0" }}
                    labelStyle={{ color: "#94a3b8", fontWeight: 600 }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-xl font-bold leading-none text-ink tabular-nums">
                  {completionPct}%
                </span>
                <span className="mt-1 text-[10px] font-medium text-ink-faint">
                  {lang === "th" ? "เสร็จสิ้น" : "Completed"}
                </span>
              </div>
            </div>

            <div className="w-full flex-1 space-y-1.5">
              {statusData.map((item) => {
                const pct = totalWo > 0 ? Math.round((item.value / totalWo) * 100) : 0;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onSelectStatusFilter(item.filter)}
                    className="cursor-pointer flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-chrome/70 transition"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate font-medium text-ink-muted">{item.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11.5px] font-semibold text-ink tabular-nums">
                      {item.value}{" "}
                      <span className="font-normal text-ink-faint">({pct}%)</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </motion.div>

      {/* Right: Workload by Vessel BarChart */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
        className="lg:col-span-7 rounded-[10px] border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(11,31,58,0.04)]"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[14.5px] font-bold text-ink">
              {lang === "th" ? "ปริมาณงานซ่อมแยกตามเรือ (Top 6)" : "Work Order Load by Vessel (Top 6)"}
            </h2>
            <p className="text-[11.5px] text-ink-faint">
              {lang === "th"
                ? "เปรียบเทียบงานที่กำลังดำเนินการกับงานที่เสร็จสิ้นแล้ว"
                : "Active vs completed work orders across top vessels"}
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-medium text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#0d9488]" />
              {lang === "th" ? "กำลังซ่อม" : "Active"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#0b1f3a]" />
              {lang === "th" ? "เสร็จสิ้น" : "Completed"}
            </span>
          </div>
        </div>

        {vesselBarData.length === 0 ? (
          <div className="flex h-44 items-center justify-center text-xs text-ink-faint">
            {lang === "th" ? "ยังไม่มีข้อมูลงานแยกตามเรือ" : "No vessel workload data"}
          </div>
        ) : (
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={vesselBarData} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: "#475569" }}
                  axisLine={{ stroke: "#e2e8f0" }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(241, 245, 249, 0.7)" }}
                  contentStyle={{
                    backgroundColor: "#0b1f3a",
                    border: "1px solid #1e3a5f",
                    borderRadius: "8px",
                    color: "#ffffff",
                    fontSize: "12px",
                    boxShadow: "0 10px 24px -6px rgba(11,31,58,0.35)",
                  }}
                  itemStyle={{ color: "#e2e8f0" }}
                  labelStyle={{ color: "#94a3b8", fontWeight: 600 }}
                />
                <Bar
                  dataKey="active"
                  name={lang === "th" ? "กำลังซ่อม" : "Active"}
                  fill="#0d9488"
                  radius={[4, 4, 0, 0]}
                  barSize={18}
                />
                <Bar
                  dataKey="completed"
                  name={lang === "th" ? "เสร็จสิ้น" : "Completed"}
                  fill="#0b1f3a"
                  radius={[4, 4, 0, 0]}
                  barSize={18}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </motion.div>
    </div>
  );
}
