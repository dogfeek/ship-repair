import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Minus,
  Package,
  Plus,
  RotateCcw,
  Search,
  Send,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/Button.tsx";
import { ConfirmPopover } from "@/components/ui/ConfirmPopover.tsx";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import { ApiError } from "@/api/client.ts";
import {
  useCancelInventoryRequisition,
  useCancelInventoryReturn,
  useCreateInventoryRequisition,
  useCreateInventoryReturn,
  useInventoryCatalog,
  useInventoryRequisitionDetail,
  useInventoryRequisitions,
  useInventoryReturnDetail,
  useInventoryReturnLineTotals,
  useInventoryReturns,
  type InventoryCatalogPart,
  type InventoryRequisition,
  type InventoryRequisitionLine,
  type ReturnLineSummary,
} from "@/api/inventory-requisitions.ts";
import { cn } from "@/lib/utils.ts";

type PanelView = "requisitions" | "returns";
type ReqStatusFilter = "all" | "pending" | "approved" | "closed";
type CatalogTab = "in_stock" | "selected" | "all";
const CATALOG_PAGE_SIZE = 10;
const LIST_PAGE_SIZE = 20;
const roundQty = (n: number) => Math.round(n * 1000) / 1000;

function getReturnPolicyBadge(policy: string | undefined, lang: "th" | "en") {
  const normalized = (policy ?? "none").toLowerCase();
  if (normalized === "full") {
    return {
      label: lang === "th" ? "ต้องคืนครบ" : "Full Return",
      className: "border-indigo-200 bg-indigo-50 text-indigo-700",
    };
  }
  if (normalized === "partial") {
    return {
      label: lang === "th" ? "วัสดุเหลือคืน" : "Returnable",
      className: "border-amber-200 bg-amber-50 text-amber-800",
    };
  }
  return {
    label: lang === "th" ? "ใช้แล้วหมดไป" : "Consumable",
    className: "border-line bg-canvas text-ink-faint",
  };
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function RequisitionExpandedLines({
  requisition,
  catalogById,
  returnTotalsByLineId,
  canCreateReturn,
  currentUserId,
  onOpenReturnDrawer,
}: {
  requisition: InventoryRequisition;
  catalogById: Map<string, InventoryCatalogPart>;
  returnTotalsByLineId: Record<string, ReturnLineSummary>;
  canCreateReturn: boolean;
  currentUserId: string | null;
  onOpenReturnDrawer: (req: InventoryRequisition, lines: InventoryRequisitionLine[]) => void;
}) {
  const { lang } = useLanguage();
  const { data: detail, isLoading } = useInventoryRequisitionDetail(requisition.id);

  if (isLoading) {
    return (
      <div className="border-t border-line bg-canvas/50 px-5 py-3 text-[12px] text-ink-muted">
        {lang === "th" ? "กำลังโหลดรายการอะไหล่..." : "Loading requisition lines..."}
      </div>
    );
  }

  if (!detail || detail.lines.length === 0) {
    return (
      <div className="border-t border-line bg-canvas/50 px-5 py-3 text-[12px] text-ink-faint">
        {lang === "th" ? "ไม่มีรายการอะไหล่" : "No line items."}
      </div>
    );
  }

  const totalValue = detail.lines.reduce(
    (sum, l) => sum + l.quantity * l.unitPriceSnapshot,
    0,
  );

  const isApproved = requisition.status === "approved";
  const hasReturnableLeft =
    isApproved &&
    detail.lines.some((line) => {
      const part = catalogById.get(line.partId.toLowerCase());
      const policy = part ? (part.returnPolicy ?? "none").toLowerCase() : "partial";
      if (policy === "none") return false;
      const summary = returnTotalsByLineId[line.id.toLowerCase()];
      const used = (summary?.approved ?? 0) + (summary?.pending ?? 0);
      return roundQty(line.quantity - used) > 0;
    });

  const isOwner =
    !currentUserId ||
    !requisition.requestedBy ||
    requisition.requestedBy.toLowerCase() === currentUserId.toLowerCase();

  return (
    <div className="border-t border-line bg-canvas/60 px-5 py-3 space-y-2.5">
      <div className="divide-y divide-line/60 rounded-lg border border-line bg-surface px-3">
        {detail.lines.map((line) => {
          const part = catalogById.get(line.partId.toLowerCase());
          const policy = part ? (part.returnPolicy ?? "none").toLowerCase() : "partial";
          const badge = getReturnPolicyBadge(policy, lang);
          const summary = returnTotalsByLineId[line.id.toLowerCase()];
          const returnedQty = summary?.approved ?? 0;
          const pendingReturnQty = summary?.pending ?? 0;
          const remainingQty = Math.max(0, roundQty(line.quantity - returnedQty - pendingReturnQty));

          return (
            <div key={line.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-[12.5px]">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-ink truncate">
                    {part?.description || line.partId}
                  </span>
                  <span
                    className={cn(
                      "rounded-full border px-1.5 py-0.2 text-[10px] font-semibold",
                      badge.className,
                    )}
                  >
                    {badge.label}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-faint">
                  {part?.partCode && <span className="font-mono">{part.partCode}</span>}
                  {isApproved && policy !== "none" && (
                    <span className="font-mono text-ink-muted">
                      {lang === "th"
                        ? `เบิก ${line.quantity} · คืนแล้ว ${returnedQty} · ค้างคืน ${remainingQty}`
                        : `Issued ${line.quantity} · Returned ${returnedQty} · Left ${remainingQty}`}
                      {pendingReturnQty > 0
                        ? lang === "th"
                          ? ` · รออนุมัติคืน ${pendingReturnQty}`
                          : ` · Pending ${pendingReturnQty}`
                        : ""}
                    </span>
                  )}
                </div>
              </div>
              <div className="shrink-0 text-right font-mono text-[12px]">
                <span className="text-ink-muted">
                  {line.quantity} {part?.unit || ""} × ฿{line.unitPriceSnapshot.toLocaleString()}
                </span>
                <span className="ml-3 font-semibold text-ink">
                  ฿{(line.quantity * line.unitPriceSnapshot).toLocaleString()}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-muted">
        <div>
          {hasReturnableLeft && canCreateReturn && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!isOwner}
              title={
                !isOwner
                  ? lang === "th"
                    ? "ส่งคืนได้เฉพาะผู้ที่ขอเบิกใบนี้เท่านั้น"
                    : "Only the requester can submit a return for this requisition"
                  : undefined
              }
              onClick={() => onOpenReturnDrawer(requisition, detail.lines)}
              className="h-7 gap-1.5 px-2.5 text-[11.5px]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{lang === "th" ? "ส่งคืนอะไหล่" : "Return Parts"}</span>
            </Button>
          )}
        </div>
        <span>
          {lang === "th" ? "รวมมูลค่าใบขอเบิก:" : "Requisition Total:"}{" "}
          <strong className="font-mono text-ink">฿{totalValue.toLocaleString()}</strong>
        </span>
      </div>
    </div>
  );
}

function ReturnExpandedLines({
  returnId,
}: {
  returnId: string;
}) {
  const { lang } = useLanguage();
  const { data: detail, isLoading } = useInventoryReturnDetail(returnId);

  if (isLoading) {
    return (
      <div className="border-t border-line bg-canvas/50 px-5 py-3 text-[12px] text-ink-muted">
        {lang === "th" ? "กำลังโหลดรายการคืน..." : "Loading return lines..."}
      </div>
    );
  }

  if (!detail || detail.lines.length === 0) {
    return (
      <div className="border-t border-line bg-canvas/50 px-5 py-3 text-[12px] text-ink-faint">
        {lang === "th" ? "ไม่มีรายการคืน" : "No return lines."}
      </div>
    );
  }

  return (
    <div className="border-t border-line bg-canvas/60 px-5 py-3">
      <div className="divide-y divide-line/60 rounded-lg border border-line bg-surface px-3">
        {detail.lines.map((line) => (
          <div key={line.id} className="flex items-center justify-between gap-3 py-2 text-[12px]">
            <span className="font-mono text-ink-muted truncate">
              {lang === "th" ? "รายการเบิกอ้างอิง:" : "Req Line:"} {line.requisitionLineId.slice(0, 8).toUpperCase()}
            </span>
            <span className="font-mono font-semibold text-ink">
              {lang === "th" ? `จำนวนคืน ${line.quantity}` : `Qty ${line.quantity}`}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function WarehouseRequisitionPanel() {
  const { lang } = useLanguage();
  const { currentUserId, hasPermission } = useCurrentUser();
  const canReadCatalog = hasPermission(PERMISSIONS.INVENTORY_READ);
  const canReadRequisitions = hasPermission(PERMISSIONS.REQUISITIONS_READ);
  const canCreateRequisition = hasPermission(PERMISSIONS.REQUISITIONS_CREATE);

  const { data: catalog = [] } = useInventoryCatalog({ enabled: canReadCatalog });
  const { data: requisitions = [], isLoading: reqsLoading } = useInventoryRequisitions({
    enabled: canReadRequisitions,
  });
  const { data: returns = [], isLoading: returnsLoading } = useInventoryReturns({
    enabled: canReadRequisitions,
  });
  const { data: returnTotalsByLineId = {} } = useInventoryReturnLineTotals(returns, {
    enabled: canReadRequisitions,
  });

  const createRequisition = useCreateInventoryRequisition();
  const cancelRequisition = useCancelInventoryRequisition();
  const createReturn = useCreateInventoryReturn();
  const cancelReturn = useCancelInventoryReturn();

  const [panelView, setPanelView] = useState<PanelView>("requisitions");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [catalogTab, setCatalogTab] = useState<CatalogTab>("in_stock");
  const [catalogPage, setCatalogPage] = useState(1);
  const [selectedQtyMap, setSelectedQtyMap] = useState<Record<string, number>>({});
  const [qtyDraftText, setQtyDraftText] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<ReqStatusFilter>("all");
  const [reqPage, setReqPage] = useState(1);
  const [retPage, setRetPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedReturnId, setExpandedReturnId] = useState<string | null>(null);
  const [returnTarget, setReturnTarget] = useState<{
    requisition: InventoryRequisition;
    lines: InventoryRequisitionLine[];
  } | null>(null);
  const [returnQtyMap, setReturnQtyMap] = useState<Record<string, number>>({});
  const [returnDraftText, setReturnDraftText] = useState<Record<string, string>>({});

  const catalogById = useMemo(() => {
    const map = new Map<string, InventoryCatalogPart>();
    for (const p of catalog) map.set(p.id.toLowerCase(), p);
    return map;
  }, [catalog]);

  const inStockCount = useMemo(
    () => catalog.filter((p) => p.available > 0).length,
    [catalog],
  );
  const pendingCount = useMemo(
    () => requisitions.filter((r) => r.status === "pending").length,
    [requisitions],
  );
  const approvedCount = useMemo(
    () => requisitions.filter((r) => r.status === "approved").length,
    [requisitions],
  );

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog
      .filter((p) => {
        if (catalogTab === "in_stock" && p.available <= 0) return false;
        if (catalogTab === "selected" && (selectedQtyMap[p.id] ?? 0) <= 0) return false;
        if (!q) return true;
        return (
          p.description.toLowerCase().includes(q) ||
          p.partCode.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aIn = a.available > 0 ? 0 : 1;
        const bIn = b.available > 0 ? 0 : 1;
        if (aIn !== bIn) return aIn - bIn;
        return a.description.localeCompare(b.description);
      });
  }, [catalog, catalogTab, selectedQtyMap, search]);

  const totalCatalogPages = Math.max(1, Math.ceil(filteredCatalog.length / CATALOG_PAGE_SIZE));
  const safeCatalogPage = Math.min(catalogPage, totalCatalogPages);
  const paginatedCatalog = useMemo(() => {
    const start = (safeCatalogPage - 1) * CATALOG_PAGE_SIZE;
    return filteredCatalog.slice(start, start + CATALOG_PAGE_SIZE);
  }, [filteredCatalog, safeCatalogPage]);

  const filteredRequisitions = useMemo(() => {
    return requisitions.filter((r) => {
      if (statusFilter === "pending") return r.status === "pending";
      if (statusFilter === "approved") return r.status === "approved";
      if (statusFilter === "closed") return r.status === "rejected" || r.status === "expired";
      return true;
    });
  }, [requisitions, statusFilter]);

  const draftEntries = useMemo(() => {
    return Object.entries(selectedQtyMap)
      .filter(([, qty]) => qty > 0)
      .map(([partId, quantity]) => ({
        partId,
        quantity,
        part: catalogById.get(partId.toLowerCase()),
      }));
  }, [selectedQtyMap, catalogById]);

  const draftTotalValue = useMemo(
    () => draftEntries.reduce((sum, item) => sum + (item.part?.unitPrice ?? 0) * item.quantity, 0),
    [draftEntries],
  );

  const setPartQty = (part: InventoryCatalogPart, nextQty: number) => {
    setQtyDraftText((prev) => {
      if (!(part.id in prev)) return prev;
      const next = { ...prev };
      delete next[part.id];
      return next;
    });
    const rounded = Number.isFinite(nextQty) ? Math.round(nextQty * 1000) / 1000 : 0;
    const clamped = Math.max(0, Math.min(part.available, rounded));
    setSelectedQtyMap((prev) => {
      if (clamped <= 0) {
        const next = { ...prev };
        delete next[part.id];
        return next;
      }
      return { ...prev, [part.id]: clamped };
    });
  };

  const handleSubmit = async () => {
    if (draftEntries.length === 0) return;
    try {
      await createRequisition.mutateAsync({
        lines: draftEntries.map((e) => ({ partId: e.partId, quantity: e.quantity })),
      });
      toast.success(
        lang === "th"
          ? "ส่งใบขอเบิกไปยังคลังสินค้าเรียบร้อย รอคลังอนุมัติ"
          : "Requisition submitted to Warehouse for approval",
      );
      setSelectedQtyMap({});
      setQtyDraftText({});
      setSearch("");
      setDrawerOpen(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to submit requisition");
    }
  };

  const openReturnDrawer = (req: InventoryRequisition, lines: InventoryRequisitionLine[]) => {
    const initialQty: Record<string, number> = {};
    for (const line of lines) {
      const part = catalogById.get(line.partId.toLowerCase());
      const policy = part ? (part.returnPolicy ?? "none").toLowerCase() : "partial";
      if (policy === "none") continue;
      const summary = returnTotalsByLineId[line.id.toLowerCase()];
      const remaining = Math.max(
        0,
        roundQty(line.quantity - (summary?.approved ?? 0) - (summary?.pending ?? 0)),
      );
      if (remaining > 0) {
        initialQty[line.id] = remaining;
      }
    }
    setReturnQtyMap(initialQty);
    setReturnDraftText({});
    setReturnTarget({ requisition: req, lines });
  };

  const returnableRows = useMemo(() => {
    if (!returnTarget) return [];
    return returnTarget.lines
      .map((line) => {
        const part = catalogById.get(line.partId.toLowerCase());
        const policy = part ? (part.returnPolicy ?? "none").toLowerCase() : "partial";
        const summary = returnTotalsByLineId[line.id.toLowerCase()];
        const remaining = Math.max(
          0,
          roundQty(line.quantity - (summary?.approved ?? 0) - (summary?.pending ?? 0)),
        );
        return { line, part, policy, remaining };
      })
      .filter((r) => r.policy !== "none" && r.remaining > 0);
  }, [returnTarget, catalogById, returnTotalsByLineId]);

  const selectedReturnLines = useMemo(
    () =>
      returnableRows
        .map((r) => ({
          requisitionLineId: r.line.id,
          quantity: returnQtyMap[r.line.id] ?? 0,
        }))
        .filter((r) => r.quantity > 0),
    [returnableRows, returnQtyMap],
  );

  const handleSubmitReturn = async () => {
    if (selectedReturnLines.length === 0) return;
    try {
      await createReturn.mutateAsync({ lines: selectedReturnLines });
      toast.success(
        lang === "th"
          ? "ส่งคำขอคืนอะไหล่ไปยังคลังสินค้าเรียบร้อย รอคลังตรวจสอบรับคืน"
          : "Return request submitted for warehouse approval",
      );
      setReturnQtyMap({});
      setReturnTarget(null);
      setPanelView("returns");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to submit return request");
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-5 py-4 shadow-2xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0B1F3A] text-[#40E0D0]">
            <Package className="h-4.5 w-4.5" />
          </div>
          <h3 className="font-display text-[17px] font-bold text-ink truncate">
            {lang === "th" ? "เบิกอะไหล่จากคลังสินค้า" : "Warehouse Parts Requisition"}
          </h3>
        </div>

        {canCreateRequisition && (
          <Button
            size="sm"
            variant="primary"
            onClick={() => setDrawerOpen(true)}
            className="gap-1.5 shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>{lang === "th" ? "ขอเบิกอะไหล่" : "Request Parts"}</span>
          </Button>
        )}
      </div>

      {/* Requisitions & Returns List Card */}
      <div className="rounded-xl border border-line bg-surface overflow-hidden shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas/50 px-4 py-3">
          <div className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface p-0.5">
            <button
              type="button"
              onClick={() => setPanelView("requisitions")}
              className={cn(
                "cursor-pointer rounded-[6px] px-3 py-1 text-[12px] font-semibold transition",
                panelView === "requisitions"
                  ? "bg-[#0B1F3A] text-white"
                  : "text-ink-muted hover:text-ink",
              )}
            >
              {lang === "th"
                ? `ใบขอเบิก (${requisitions.length})`
                : `Requisitions (${requisitions.length})`}
            </button>
            <button
              type="button"
              onClick={() => setPanelView("returns")}
              className={cn(
                "cursor-pointer rounded-[6px] px-3 py-1 text-[12px] font-semibold transition",
                panelView === "returns"
                  ? "bg-[#0B1F3A] text-white"
                  : "text-ink-muted hover:text-ink",
              )}
            >
              {lang === "th"
                ? `ใบแจ้งคืน (${returns.length})`
                : `Returns (${returns.length})`}
            </button>
          </div>

          {panelView === "requisitions" && (
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: "all", labelTh: `ทั้งหมด (${requisitions.length})`, labelEn: `All (${requisitions.length})` },
                  { id: "pending", labelTh: `รออนุมัติ (${pendingCount})`, labelEn: `Pending (${pendingCount})` },
                  { id: "approved", labelTh: `อนุมัติแล้ว (${approvedCount})`, labelEn: `Approved (${approvedCount})` },
                  { id: "closed", labelTh: "ปฏิเสธ/หมดอายุ", labelEn: "Closed" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.id);
                    setReqPage(1);
                  }}
                  className={cn(
                    "cursor-pointer rounded-[6px] px-2.5 py-1 text-[11.5px] font-semibold transition",
                    statusFilter === tab.id
                      ? "bg-[#0B1F3A] text-white"
                      : "bg-surface text-ink-muted hover:text-ink border border-line",
                  )}
                >
                  {lang === "th" ? tab.labelTh : tab.labelEn}
                </button>
              ))}
            </div>
          )}
        </div>

        {panelView === "returns" ? (
          returnsLoading ? (
            <div className="p-8 text-center text-[13px] text-ink-muted">
              {lang === "th" ? "กำลังโหลดรายการใบแจ้งคืน..." : "Loading return requests..."}
            </div>
          ) : returns.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-chrome text-ink-faint">
                <RotateCcw className="h-5 w-5" />
              </div>
              <p className="text-[14px] font-semibold text-ink">
                {lang === "th" ? "ยังไม่มีใบแจ้งคืนอะไหล่" : "No return requests yet"}
              </p>
              <p className="mx-auto max-w-md text-[12.5px] text-ink-muted">
                {lang === "th"
                  ? "สำหรับอะไหล่ที่มีนโยบายคืนคลัง สามารถกดปุ่ม 'ส่งคืนอะไหล่' จากใบขอเบิกที่อนุมัติแล้วได้เลย"
                  : "For returnable parts, open an approved requisition and click 'Return Parts'."}
              </p>
            </div>
          ) : (
            <>
              <div className="divide-y divide-line">
                {returns
                  .slice((Math.min(retPage, Math.max(1, Math.ceil(returns.length / LIST_PAGE_SIZE))) - 1) * LIST_PAGE_SIZE, Math.min(retPage, Math.max(1, Math.ceil(returns.length / LIST_PAGE_SIZE))) * LIST_PAGE_SIZE)
                  .map((ret) => {
                const isExpanded = expandedReturnId === ret.id;
                return (
                  <div key={ret.id}>
                    <div className="flex w-full items-center justify-between gap-3 px-4 py-3 hover:bg-accent-tint/20 transition">
                      <button
                        type="button"
                        onClick={() => setExpandedReturnId(isExpanded ? null : ret.id)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[12.5px] font-bold text-accent">
                            RET-{ret.id.slice(0, 8).toUpperCase()}
                          </span>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold uppercase",
                              ret.status === "approved"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : ret.status === "rejected" || ret.status === "expired"
                                  ? "border-rose-200 bg-rose-50 text-rose-800"
                                  : "border-amber-200 bg-amber-50 text-amber-800",
                            )}
                          >
                            <span
                              className={cn(
                                "h-1.5 w-1.5 rounded-full",
                                ret.status === "approved"
                                  ? "bg-emerald-500"
                                  : ret.status === "rejected" || ret.status === "expired"
                                    ? "bg-rose-500"
                                    : "bg-amber-500",
                              )}
                            />
                            {ret.status}
                          </span>
                          {ret.returnedByName && (
                            <span className="text-[12.5px] font-medium text-ink">
                              {ret.returnedByName}
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-ink-faint mt-0.5">
                          {formatDateTime(ret.createdAt)}
                          {ret.reviewedByName &&
                          ret.reviewedByName.trim().toLowerCase() !==
                            (ret.returnedByName ?? "").trim().toLowerCase()
                            ? lang === "th"
                              ? ` · ตรวจสอบโดย ${ret.reviewedByName}`
                              : ` · Reviewed by ${ret.reviewedByName}`
                            : ""}
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        {ret.status === "pending" &&
                          canCreateRequisition &&
                          (!currentUserId ||
                            !ret.returnedBy ||
                            ret.returnedBy.toLowerCase() === currentUserId.toLowerCase()) && (
                          <ConfirmPopover
                            trigger={
                              <button
                                type="button"
                                disabled={cancelReturn.isPending}
                                className="cursor-pointer inline-flex items-center gap-1 rounded-[5px] border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 transition disabled:opacity-50"
                              >
                                <XCircle className="h-3 w-3" />
                                <span>{lang === "th" ? "ยกเลิก" : "Cancel"}</span>
                              </button>
                            }
                            title={lang === "th" ? "ยืนยันยกเลิกใบแจ้งคืน?" : "Cancel this return?"}
                            description={
                              lang === "th"
                                ? `ต้องการยกเลิกใบแจ้งคืน RET-${ret.id.slice(0, 8).toUpperCase()} ใช่หรือไม่?`
                                : `Cancel return request RET-${ret.id.slice(0, 8).toUpperCase()}?`
                            }
                            loading={cancelReturn.isPending}
                            onConfirm={async () => {
                              try {
                                await cancelReturn.mutateAsync(ret.id);
                                toast.success(
                                  lang === "th"
                                    ? "ยกเลิกใบแจ้งคืนเรียบร้อย"
                                    : "Return request cancelled",
                                );
                              } catch (err) {
                                toast.error(
                                  err instanceof ApiError ? err.message : "Failed to cancel return",
                                );
                              }
                            }}
                          />
                        )}

                        <button
                          type="button"
                          onClick={() => setExpandedReturnId(isExpanded ? null : ret.id)}
                          className="cursor-pointer rounded p-1 text-ink-faint hover:bg-chrome hover:text-ink transition"
                          aria-label="Toggle return lines"
                        >
                          <ChevronDown
                            className={cn(
                              "h-4 w-4 transition-transform",
                              isExpanded && "rotate-180 text-ink",
                            )}
                          />
                        </button>
                      </div>
                    </div>

                    {isExpanded && <ReturnExpandedLines returnId={ret.id} />}
                  </div>
                );
              })}
              </div>
              {returns.length > LIST_PAGE_SIZE && (() => {
                const totalRetPages = Math.max(1, Math.ceil(returns.length / LIST_PAGE_SIZE));
                const safeRetPage = Math.min(retPage, totalRetPages);
                return (
                  <div className="flex items-center justify-between border-t border-line bg-canvas/40 px-4 py-2.5 text-[12px] text-ink-muted">
                    <span>
                      {lang === "th"
                        ? `แสดง ${(safeRetPage - 1) * LIST_PAGE_SIZE + 1}–${Math.min(safeRetPage * LIST_PAGE_SIZE, returns.length)} จาก ${returns.length} รายการ`
                        : `${(safeRetPage - 1) * LIST_PAGE_SIZE + 1}–${Math.min(safeRetPage * LIST_PAGE_SIZE, returns.length)} of ${returns.length}`}
                    </span>
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={safeRetPage <= 1}
                        onClick={() => setRetPage(Math.max(1, safeRetPage - 1))}
                        className="cursor-pointer flex h-7 w-7 items-center justify-center rounded border border-line bg-surface hover:bg-chrome disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <span className="px-2 font-mono text-[11.5px] font-semibold text-ink">
                        {safeRetPage} / {totalRetPages}
                      </span>
                      <button
                        type="button"
                        disabled={safeRetPage >= totalRetPages}
                        onClick={() => setRetPage(Math.min(totalRetPages, safeRetPage + 1))}
                        className="cursor-pointer flex h-7 w-7 items-center justify-center rounded border border-line bg-surface hover:bg-chrome disabled:opacity-40"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })()}
            </>
          )
        ) : reqsLoading ? (
          <div className="p-8 text-center text-[13px] text-ink-muted">
            {lang === "th" ? "กำลังโหลดรายการขอเบิก..." : "Loading requisitions..."}
          </div>
        ) : filteredRequisitions.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2.5">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-chrome text-ink-faint">
              <Package className="h-5 w-5" />
            </div>
            <p className="text-[14px] font-semibold text-ink">
              {lang === "th" ? "ยังไม่มีใบขอเบิกในหมวดนี้" : "No warehouse requisitions yet"}
            </p>
            <p className="mx-auto max-w-md text-[12.5px] text-ink-muted">
              {lang === "th"
                ? "กดปุ่ม 'ขอเบิกอะไหล่' ด้านบนเพื่อเลือกสินค้าจากคลังและส่งใบขอเบิกไปให้ฝ่ายคลังอนุมัติ"
                : "Click 'Request Parts' to pick catalog items and submit a requisition for warehouse approval."}
            </p>
            {canCreateRequisition && statusFilter === "all" && (
              <div className="pt-1">
                <Button size="sm" variant="primary" onClick={() => setDrawerOpen(true)} className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  <span>{lang === "th" ? "ขอเบิกอะไหล่" : "Request Parts"}</span>
                </Button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="divide-y divide-line">
              {filteredRequisitions
                .slice((Math.min(reqPage, Math.max(1, Math.ceil(filteredRequisitions.length / LIST_PAGE_SIZE))) - 1) * LIST_PAGE_SIZE, Math.min(reqPage, Math.max(1, Math.ceil(filteredRequisitions.length / LIST_PAGE_SIZE))) * LIST_PAGE_SIZE)
                .map((req) => {
              const isExpanded = expandedId === req.id;
              return (
                <div key={req.id}>
                  <div className="flex w-full items-center justify-between gap-3 px-4 py-3 hover:bg-accent-tint/20 transition">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : req.id)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[12.5px] font-bold text-accent">
                          REQ-{req.id.slice(0, 8).toUpperCase()}
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold uppercase",
                            req.status === "approved"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : req.status === "rejected" || req.status === "expired"
                                ? "border-rose-200 bg-rose-50 text-rose-800"
                                : "border-amber-200 bg-amber-50 text-amber-800",
                          )}
                        >
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              req.status === "approved"
                                ? "bg-emerald-500"
                                : req.status === "rejected" || req.status === "expired"
                                  ? "bg-rose-500"
                                  : "bg-amber-500",
                            )}
                          />
                          {req.status}
                        </span>
                        {req.requestedByName && (
                          <span className="text-[12.5px] font-medium text-ink">
                            {req.requestedByName}
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-ink-faint mt-0.5">
                        {formatDateTime(req.createdAt)}
                        {req.reviewedByName &&
                        req.reviewedByName.trim().toLowerCase() !==
                          (req.requestedByName ?? "").trim().toLowerCase()
                          ? lang === "th"
                            ? ` · ตรวจสอบโดย ${req.reviewedByName}`
                            : ` · Reviewed by ${req.reviewedByName}`
                          : ""}
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      {req.status === "pending" &&
                        canCreateRequisition &&
                        (!currentUserId ||
                          !req.requestedBy ||
                          req.requestedBy.toLowerCase() === currentUserId.toLowerCase()) && (
                        <ConfirmPopover
                          trigger={
                            <button
                              type="button"
                              disabled={cancelRequisition.isPending}
                              className="cursor-pointer inline-flex items-center gap-1 rounded-[5px] border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 transition disabled:opacity-50"
                            >
                              <XCircle className="h-3 w-3" />
                              <span>{lang === "th" ? "ยกเลิก" : "Cancel"}</span>
                            </button>
                          }
                          title={lang === "th" ? "ยืนยันยกเลิกใบขอเบิก?" : "Cancel this requisition?"}
                          description={
                            lang === "th"
                              ? `ต้องการยกเลิกใบขอเบิก REQ-${req.id.slice(0, 8).toUpperCase()} และคืนสต็อกที่จองไว้กลับเข้าคลังใช่หรือไม่?`
                              : `Cancel REQ-${req.id.slice(0, 8).toUpperCase()} and release its reserved stock?`
                          }
                          loading={cancelRequisition.isPending}
                          onConfirm={async () => {
                            try {
                              await cancelRequisition.mutateAsync(req.id);
                              toast.success(
                                lang === "th"
                                  ? "ยกเลิกใบขอเบิกและคืนสต็อกที่จองไว้เรียบร้อย"
                                  : "Requisition cancelled and reserved stock released",
                              );
                            } catch (err) {
                              toast.error(
                                err instanceof ApiError ? err.message : "Failed to cancel requisition",
                              );
                            }
                          }}
                        />
                      )}

                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : req.id)}
                        className="cursor-pointer rounded p-1 text-ink-faint hover:bg-chrome hover:text-ink transition"
                        aria-label="Toggle requisition lines"
                      >
                        <ChevronDown
                          className={cn(
                            "h-4 w-4 transition-transform",
                            isExpanded && "rotate-180 text-ink",
                          )}
                        />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <RequisitionExpandedLines
                      requisition={req}
                      catalogById={catalogById}
                      returnTotalsByLineId={returnTotalsByLineId}
                      canCreateReturn={canCreateRequisition}
                      currentUserId={currentUserId}
                      onOpenReturnDrawer={openReturnDrawer}
                    />
                  )}
                </div>
              );
            })}
            </div>
            {filteredRequisitions.length > LIST_PAGE_SIZE && (() => {
              const totalReqPages = Math.max(1, Math.ceil(filteredRequisitions.length / LIST_PAGE_SIZE));
              const safeReqPage = Math.min(reqPage, totalReqPages);
              return (
                <div className="flex items-center justify-between border-t border-line bg-canvas/40 px-4 py-2.5 text-[12px] text-ink-muted">
                  <span>
                    {lang === "th"
                      ? `แสดง ${(safeReqPage - 1) * LIST_PAGE_SIZE + 1}–${Math.min(safeReqPage * LIST_PAGE_SIZE, filteredRequisitions.length)} จาก ${filteredRequisitions.length} รายการ`
                      : `${(safeReqPage - 1) * LIST_PAGE_SIZE + 1}–${Math.min(safeReqPage * LIST_PAGE_SIZE, filteredRequisitions.length)} of ${filteredRequisitions.length}`}
                  </span>
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      disabled={safeReqPage <= 1}
                      onClick={() => setReqPage(Math.max(1, safeReqPage - 1))}
                      className="cursor-pointer flex h-7 w-7 items-center justify-center rounded border border-line bg-surface hover:bg-chrome disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-2 font-mono text-[11.5px] font-semibold text-ink">
                      {safeReqPage} / {totalReqPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeReqPage >= totalReqPages}
                      onClick={() => setReqPage(Math.min(totalReqPages, safeReqPage + 1))}
                      className="cursor-pointer flex h-7 w-7 items-center justify-center rounded border border-line bg-surface hover:bg-chrome disabled:opacity-40"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })()}
          </>
        )}
      </div>

      {/* Visual Catalog Picker Drawer */}
      <Drawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        width="560px"
        title={lang === "th" ? "ขอเบิกอะไหล่จากคลังสินค้า" : "Request Parts from Warehouse"}
        subtitle={
          lang === "th"
            ? "เลือกอะไหล่และระบุจำนวนที่ต้องการเพื่อส่งใบขอเบิกให้คลังอนุมัติ"
            : "Pick items and quantities to submit for warehouse approval"
        }
        footer={({ requestClose }) => (
          <div className="flex w-full items-center justify-between gap-3">
            <div className="text-[12.5px] text-ink-muted">
              {draftEntries.length > 0 ? (
                <>
                  <strong className="text-ink">{draftEntries.length}</strong>{" "}
                  {lang === "th" ? "รายการ · รวม" : "items ·"}
                  <strong className="ml-1 font-mono text-accent">
                    ฿{draftTotalValue.toLocaleString()}
                  </strong>
                </>
              ) : (
                <span>{lang === "th" ? "ยังไม่ได้เลือกอะไหล่" : "No items selected"}</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={requestClose} disabled={createRequisition.isPending}>
                {lang === "th" ? "ยกเลิก" : "Cancel"}
              </Button>
              <Button
                variant="primary"
                disabled={draftEntries.length === 0 || createRequisition.isPending}
                onClick={() => void handleSubmit()}
                className="gap-1.5"
              >
                <Send className="h-3.5 w-3.5" />
                <span>
                  {createRequisition.isPending
                    ? lang === "th"
                      ? "กำลังส่ง..."
                      : "Submitting..."
                    : lang === "th"
                      ? "ส่งใบขอเบิกไปคลัง"
                      : "Submit Requisition"}
                </span>
              </Button>
            </div>
          </div>
        )}
      >
        <div className="space-y-3">
          {/* Sticky Search & Filter Bar */}
          <div className="sticky top-0 z-10 -mx-1 bg-surface px-1 pb-2.5 pt-0.5 space-y-2.5 border-b border-line/70">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCatalogPage(1);
                }}
                placeholder={lang === "th" ? "ค้นหาชื่อสินค้า หรือรหัสสินค้า..." : "Search by part name or code..."}
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {
                      id: "in_stock",
                      labelTh: `พร้อมเบิก (${inStockCount})`,
                      labelEn: `In Stock (${inStockCount})`,
                    },
                    {
                      id: "selected",
                      labelTh: `ที่เลือก (${draftEntries.length})`,
                      labelEn: `Selected (${draftEntries.length})`,
                    },
                    {
                      id: "all",
                      labelTh: `ทั้งหมด (${catalog.length})`,
                      labelEn: `All (${catalog.length})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setCatalogTab(tab.id);
                      setCatalogPage(1);
                    }}
                    className={cn(
                      "cursor-pointer rounded-[6px] px-2.5 py-1 text-[11.5px] font-semibold transition",
                      catalogTab === tab.id
                        ? "bg-[#0B1F3A] text-white"
                        : "bg-chrome text-ink-muted hover:text-ink",
                    )}
                  >
                    {lang === "th" ? tab.labelTh : tab.labelEn}
                  </button>
                ))}
              </div>

              {draftEntries.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedQtyMap({});
                    setQtyDraftText({});
                  }}
                  className="cursor-pointer text-[11.5px] font-medium text-ink-muted hover:text-danger hover:underline"
                >
                  {lang === "th" ? "ล้างที่เลือก" : "Clear all"}
                </button>
              )}
            </div>
          </div>

          {/* Compact 1-Row Catalog List */}
          {paginatedCatalog.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line p-8 text-center text-[13px] text-ink-muted">
              {catalogTab === "selected"
                ? lang === "th"
                  ? "ยังไม่ได้เลือกรายการอะไหล่"
                  : "No parts selected yet."
                : lang === "th"
                  ? "ไม่พบอะไหล่ที่ตรงกับเงื่อนไข"
                  : "No matching catalog parts."}
            </div>
          ) : (
            <div className="divide-y divide-line rounded-lg border border-line bg-surface overflow-hidden">
              {paginatedCatalog.map((part) => {
                const qty = selectedQtyMap[part.id] ?? 0;
                const outOfStock = part.available <= 0;

                return (
                  <div
                    key={part.id}
                    className={cn(
                      "flex items-center justify-between gap-3 px-3.5 py-2.5 transition",
                      qty > 0
                        ? "bg-accent-tint/25"
                        : outOfStock
                          ? "bg-chrome/35 opacity-65"
                          : "hover:bg-chrome/30",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-[13px] text-ink truncate">
                          {part.description}
                        </span>
                        {part.partCode && (
                          <span className="rounded bg-chrome px-1.5 py-0.2 font-mono text-[10.5px] text-ink-muted">
                            {part.partCode}
                          </span>
                        )}
                        {(() => {
                          const badge = getReturnPolicyBadge(part.returnPolicy, lang);
                          return (
                            <span
                              className={cn(
                                "rounded-full border px-1.5 py-0.2 text-[10px] font-semibold",
                                badge.className,
                              )}
                            >
                              {badge.label}
                            </span>
                          );
                        })()}
                      </div>
                      <div className="mt-0.5 flex items-center gap-3 text-[11.5px]">
                        <span
                          className={cn(
                            "font-semibold",
                            outOfStock ? "text-rose-700" : "text-emerald-700",
                          )}
                        >
                          {outOfStock
                            ? lang === "th"
                              ? "หมดสต็อก"
                              : "Out of stock"
                            : lang === "th"
                              ? `พร้อมเบิก ${part.available} ${part.unit}`
                              : `Avail: ${part.available} ${part.unit}`}
                        </span>
                        <span className="font-mono text-ink-muted">
                          ฿{part.unitPrice.toLocaleString()} / {part.unit}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {qty === 0 && !(part.id in qtyDraftText) ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={outOfStock}
                          onClick={() => setPartQty(part, 1)}
                          className="h-7 px-2.5 text-[12px] gap-1"
                        >
                          <Plus className="h-3 w-3" />
                          <span>{lang === "th" ? "เลือก" : "Add"}</span>
                        </Button>
                      ) : (
                        <div className="inline-flex items-center rounded-md border border-accent bg-surface overflow-hidden">
                          <button
                            type="button"
                            onClick={() => setPartQty(part, qty - 1)}
                            className="cursor-pointer flex h-7 w-7 items-center justify-center text-ink-muted hover:bg-chrome"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                            type="number"
                            step="any"
                            min={0.001}
                            max={part.available}
                            value={part.id in qtyDraftText ? qtyDraftText[part.id] : qty}
                            onChange={(e) => {
                              const raw = e.target.value;
                              setQtyDraftText((prev) => ({ ...prev, [part.id]: raw }));
                              const parsed = Number(raw);
                              if (raw !== "" && Number.isFinite(parsed) && parsed >= 0.001) {
                                const clamped = Math.min(part.available, roundQty(parsed));
                                setSelectedQtyMap((prev) => ({ ...prev, [part.id]: clamped }));
                              } else {
                                setSelectedQtyMap((prev) => {
                                  if (!(part.id in prev)) return prev;
                                  const next = { ...prev };
                                  delete next[part.id];
                                  return next;
                                });
                              }
                            }}
                            onBlur={() => {
                              const raw = qtyDraftText[part.id];
                              if (raw === undefined) return;
                              const parsed = Number(raw);
                              if (!raw || !Number.isFinite(parsed) || parsed <= 0) {
                                setPartQty(part, 0);
                              } else if (parsed < 0.001) {
                                toast.error(lang === "th" ? "จำนวนขั้นต่ำคือ 0.001" : "Minimum quantity is 0.001");
                                setPartQty(part, 0);
                              } else {
                                setPartQty(part, parsed);
                              }
                            }}
                            className="h-7 w-12 border-x border-line text-center font-mono text-[12px] font-semibold text-ink outline-none"
                          />
                          <button
                            type="button"
                            disabled={qty >= part.available}
                            onClick={() => setPartQty(part, qty + 1)}
                            className="cursor-pointer flex h-7 w-7 items-center justify-center text-ink-muted hover:bg-chrome disabled:opacity-40"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalCatalogPages > 1 && (
            <div className="flex items-center justify-between pt-1 text-[12px] text-ink-muted">
              <span>
                {lang === "th"
                  ? `แสดง ${(safeCatalogPage - 1) * CATALOG_PAGE_SIZE + 1}–${Math.min(
                      safeCatalogPage * CATALOG_PAGE_SIZE,
                      filteredCatalog.length,
                    )} จาก ${filteredCatalog.length} รายการ`
                  : `${(safeCatalogPage - 1) * CATALOG_PAGE_SIZE + 1}–${Math.min(
                      safeCatalogPage * CATALOG_PAGE_SIZE,
                      filteredCatalog.length,
                    )} of ${filteredCatalog.length}`}
              </span>
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={safeCatalogPage <= 1}
                  onClick={() => setCatalogPage(Math.max(1, safeCatalogPage - 1))}
                  className="cursor-pointer flex h-7 w-7 items-center justify-center rounded border border-line bg-surface hover:bg-chrome disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-2 font-mono text-[11.5px] font-semibold text-ink">
                  {safeCatalogPage} / {totalCatalogPages}
                </span>
                <button
                  type="button"
                  disabled={safeCatalogPage >= totalCatalogPages}
                  onClick={() => setCatalogPage(Math.min(totalCatalogPages, safeCatalogPage + 1))}
                  className="cursor-pointer flex h-7 w-7 items-center justify-center rounded border border-line bg-surface hover:bg-chrome disabled:opacity-40"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </Drawer>

      {/* Return Parts Drawer */}
      <Drawer
        open={Boolean(returnTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setReturnTarget(null);
            setReturnQtyMap({});
          }
        }}
        width="520px"
        title={
          returnTarget
            ? `${lang === "th" ? "ส่งคืนอะไหล่ตามใบเบิก" : "Return Parts"} · REQ-${returnTarget.requisition.id.slice(0, 8).toUpperCase()}`
            : lang === "th"
              ? "ส่งคืนอะไหล่"
              : "Return Parts"
        }
        subtitle={
          lang === "th"
            ? "ระบุจำนวนที่ต้องการส่งคืนคลังสินค้า (รออนุมัติรับคืนจากฝ่ายคลัง)"
            : "Specify quantities to return for warehouse inspection & approval"
        }
        footer={({ requestClose }) => (
          <div className="flex w-full items-center justify-between gap-3">
            <div className="text-[12.5px] text-ink-muted">
              {selectedReturnLines.length > 0 ? (
                <>
                  <strong className="text-ink">{selectedReturnLines.length}</strong>{" "}
                  {lang === "th" ? "รายการที่เลือกคืน" : "lines selected"}
                </>
              ) : (
                <span>{lang === "th" ? "ยังไม่ได้เลือกรายการคืน" : "No return lines selected"}</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={requestClose} disabled={createReturn.isPending}>
                {lang === "th" ? "ยกเลิก" : "Cancel"}
              </Button>
              <Button
                variant="primary"
                onClick={handleSubmitReturn}
                disabled={selectedReturnLines.length === 0 || createReturn.isPending}
                className="gap-1.5"
              >
                <RotateCcw className="h-4 w-4" />
                <span>
                  {createReturn.isPending
                    ? lang === "th"
                      ? "กำลังส่ง..."
                      : "Submitting..."
                    : lang === "th"
                      ? "ยืนยันส่งคืนอะไหล่"
                      : "Submit Return"}
                </span>
              </Button>
            </div>
          </div>
        )}
      >
        <div className="divide-y divide-line rounded-lg border border-line bg-surface overflow-hidden">
          {returnableRows.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-ink-muted">
              {lang === "th" ? "ไม่มีรายการอะไหล่ที่ค้างคืนในใบเบิกนี้" : "No returnable parts remaining."}
            </div>
          ) : (
            returnableRows.map(({ line, part, policy, remaining }) => {
              const qty = returnQtyMap[line.id] ?? 0;
              const badge = getReturnPolicyBadge(policy, lang);
              const isFullOnly = policy === "full";

              return (
                <div key={line.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[13px] text-ink truncate">
                        {part?.description || line.partId}
                      </span>
                      <span
                        className={cn(
                          "rounded-full border px-1.5 py-0.2 text-[10px] font-semibold",
                          badge.className,
                        )}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-ink-muted font-mono">
                      {lang === "th"
                        ? `ค้างคืน ${remaining} ${part?.unit || ""}`
                        : `Remaining ${remaining} ${part?.unit || ""}`}
                      {isFullOnly
                        ? lang === "th"
                          ? " · ต้องคืนครบจำนวน"
                          : " · Must return full"
                        : ""}
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    {isFullOnly ? (
                      <button
                        type="button"
                        onClick={() =>
                          setReturnQtyMap((prev) => ({
                            ...prev,
                            [line.id]: qty > 0 ? 0 : remaining,
                          }))
                        }
                        className={cn(
                          "cursor-pointer rounded-md border px-2.5 py-1 text-[12px] font-semibold transition",
                          qty > 0
                            ? "border-accent bg-accent text-white"
                            : "border-line bg-chrome text-ink-muted hover:text-ink",
                        )}
                      >
                        {qty > 0
                          ? lang === "th"
                            ? `คืนครบ ${remaining}`
                            : `Return ${remaining}`
                          : lang === "th"
                            ? "เลือกคืนครบ"
                            : "Select Full"}
                      </button>
                    ) : (
                      <>
                        <div className="inline-flex items-center rounded-md border border-line bg-surface overflow-hidden">
                          <button
                            type="button"
                            onClick={() => {
                              setReturnDraftText((prev) => {
                                if (!(line.id in prev)) return prev;
                                const next = { ...prev };
                                delete next[line.id];
                                return next;
                              });
                              setReturnQtyMap((prev) => ({
                                ...prev,
                                [line.id]: Math.max(0, roundQty(qty - 1)),
                              }));
                            }}
                            className="cursor-pointer flex h-7 w-7 items-center justify-center text-ink-muted hover:bg-chrome"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                            type="number"
                            step="any"
                            min={0}
                            max={remaining}
                            value={line.id in returnDraftText ? returnDraftText[line.id] : qty}
                            onChange={(e) => {
                              const raw = e.target.value;
                              setReturnDraftText((prev) => ({ ...prev, [line.id]: raw }));
                              const parsed = Number(raw);
                              if (raw === "" || !Number.isFinite(parsed) || parsed <= 0) {
                                setReturnQtyMap((prev) => ({ ...prev, [line.id]: 0 }));
                              } else if (parsed >= 0.001) {
                                const next = Math.min(remaining, roundQty(parsed));
                                setReturnQtyMap((prev) => ({ ...prev, [line.id]: next }));
                              } else {
                                setReturnQtyMap((prev) => ({ ...prev, [line.id]: 0 }));
                              }
                            }}
                            onBlur={() => {
                              const raw = returnDraftText[line.id];
                              if (raw === undefined) return;
                              const parsed = Number(raw);
                              setReturnDraftText((prev) => {
                                const next = { ...prev };
                                delete next[line.id];
                                return next;
                              });
                              if (!raw || !Number.isFinite(parsed) || parsed <= 0) {
                                setReturnQtyMap((prev) => ({ ...prev, [line.id]: 0 }));
                              } else if (parsed < 0.001) {
                                toast.error(lang === "th" ? "จำนวนขั้นต่ำคือ 0.001" : "Minimum quantity is 0.001");
                                setReturnQtyMap((prev) => ({ ...prev, [line.id]: 0 }));
                              } else {
                                setReturnQtyMap((prev) => ({
                                  ...prev,
                                  [line.id]: Math.min(remaining, roundQty(parsed)),
                                }));
                              }
                            }}
                            className="h-7 w-12 border-x border-line text-center font-mono text-[12px] font-semibold text-ink outline-none"
                          />
                          <button
                            type="button"
                            disabled={qty >= remaining}
                            onClick={() => {
                              setReturnDraftText((prev) => {
                                if (!(line.id in prev)) return prev;
                                const next = { ...prev };
                                delete next[line.id];
                                return next;
                              });
                              setReturnQtyMap((prev) => ({
                                ...prev,
                                [line.id]: Math.min(remaining, roundQty(qty + 1)),
                              }));
                            }}
                            className="cursor-pointer flex h-7 w-7 items-center justify-center text-ink-muted hover:bg-chrome disabled:opacity-40"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setReturnDraftText((prev) => {
                              if (!(line.id in prev)) return prev;
                              const next = { ...prev };
                              delete next[line.id];
                              return next;
                            });
                            setReturnQtyMap((prev) => ({ ...prev, [line.id]: remaining }));
                          }}
                          className="cursor-pointer rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          {lang === "th" ? "ทั้งหมด" : "Max"}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Drawer>
    </div>
  );
}
