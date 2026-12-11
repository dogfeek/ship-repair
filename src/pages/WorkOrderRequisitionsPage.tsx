import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, ExternalLink, Package } from "lucide-react";
import { Button } from "@/components/ui/Button.tsx";
import { StatusTag } from "@/components/ui/Tag.tsx";
import { EmptyState } from "@/components/ui/EmptyState.tsx";
import { WarehouseRequisitionPanel } from "@/components/WarehouseRequisitionPanel.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { useOperationsOverview } from "@/api/operations-overview.ts";

export default function WorkOrderRequisitionsPage() {
  const { workOrderId } = useParams<{ workOrderId: string }>();
  const [searchParams] = useSearchParams();
  const initialRequisitionId = searchParams.get("req") ?? undefined;
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const { workOrders, isLoading, isError, refetchAll } = useOperationsOverview();

  const wo = workOrders.find((w) => w.id === workOrderId);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        <div className="rounded-xl border border-line bg-surface px-6 py-10 text-center text-xs text-ink-muted">
          {lang === "th" ? "กำลังโหลดข้อมูลใบสั่งงาน..." : "Loading work order..."}
        </div>
      </div>
    );
  }

  if (isError && !wo) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        <EmptyState
          icon={AlertTriangle}
          title={lang === "th" ? "โหลดข้อมูลไม่สำเร็จ" : "Failed to load work order"}
          description={
            lang === "th"
              ? "กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่อีกครั้ง"
              : "Please check your connection and try again."
          }
          action={
            <Button size="sm" variant="secondary" onClick={refetchAll}>
              {lang === "th" ? "ลองใหม่" : "Retry"}
            </Button>
          }
        />
      </div>
    );
  }

  if (!wo) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        <EmptyState
          icon={Package}
          title={lang === "th" ? "ไม่พบใบสั่งงานนี้" : "Work order not found"}
          action={
            <Button size="sm" variant="secondary" onClick={() => navigate("/requisitions")}>
              <ArrowLeft className="h-4 w-4" />
              <span>{lang === "th" ? "กลับหน้ารายการใบสั่งงาน" : "Back to Work Orders"}</span>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-2xs">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => navigate("/requisitions")}
            className="shrink-0 gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{lang === "th" ? "ย้อนกลับ" : "Back"}</span>
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-accent">{wo.number}</span>
              <StatusTag value={wo.status} />
              <span className="truncate text-xs text-ink-muted">
                {wo.vesselName || "—"} {wo.projectName ? `· ${wo.projectName}` : ""}
              </span>
            </div>
            <h1 className="mt-0.5 truncate font-display text-base font-bold text-ink">
              {wo.title}
            </h1>
          </div>
        </div>

        <Link
          to={`/vessels/${wo.vesselId}/projects/${wo.projectId}/work-orders/${wo.id}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 py-1.5 text-xs font-semibold text-ink hover:bg-chrome transition"
        >
          <ExternalLink className="h-3.5 w-3.5 text-accent" />
          <span>{lang === "th" ? "เปิดใบสั่งงานเต็ม" : "Open Full Work Order"}</span>
        </Link>
      </div>

      <WarehouseRequisitionPanel
        workOrderNumber={wo.number}
        defaultNote={`[${wo.number}] ${wo.title}`}
        assignedTechnicians={(wo.technicians ?? []).map((t) => t.name)}
        initialRequisitionId={initialRequisitionId}
      />
    </div>
  );
}
