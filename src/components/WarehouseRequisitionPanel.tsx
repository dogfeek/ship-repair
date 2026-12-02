import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Minus,
  Package,
  Plus,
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
  useCreateInventoryRequisition,
  useInventoryCatalog,
  useInventoryRequisitionDetail,
  useInventoryRequisitions,
  type InventoryCatalogPart,
} from "@/api/inventory-requisitions.ts";
import { cn } from "@/lib/utils.ts";

type ReqStatusFilter = "all" | "pending" | "approved" | "closed";
type CatalogTab = "in_stock" | "selected" | "all";
const CATALOG_PAGE_SIZE = 10;

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function RequisitionExpandedLines({
  requisitionId,
  catalogById,
}: {
  requisitionId: string;
  catalogById: Map<string, InventoryCatalogPart>;
}) {
  const { lang } = useLanguage();
  const { data: detail, isLoading } = useInventoryRequisitionDetail(requisitionId);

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

  return (
    <div className="border-t border-line bg-canvas/60 px-5 py-3 space-y-2">
      <div className="divide-y divide-line/60 rounded-lg border border-line bg-surface px-3">
        {detail.lines.map((line) => {
          const part = catalogById.get(line.partId.toLowerCase());
          return (
            <div key={line.id} className="flex items-center justify-between gap-3 py-2 text-[12.5px]">
              <div className="min-w-0">
                <div className="font-medium text-ink truncate">
                  {part?.description || line.partId}
                </div>
                {part?.partCode && (
                  <div className="font-mono text-[11px] text-ink-faint">{part.partCode}</div>
                )}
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
      <div className="flex justify-end text-[12px] text-ink-muted">
        <span>
          {lang === "th" ? "รวมมูลค่าใบขอเบิก:" : "Requisition Total:"}{" "}
          <strong className="font-mono text-ink">฿{totalValue.toLocaleString()}</strong>
        </span>
      </div>
    </div>
  );
}

export function WarehouseRequisitionPanel() {
  const { lang } = useLanguage();
  const { hasPermission } = useCurrentUser();
  const canReadCatalog = hasPermission(PERMISSIONS.INVENTORY_READ);
  const canReadRequisitions =
    hasPermission(PERMISSIONS.REQUISITIONS_READ) || hasPermission(PERMISSIONS.INVENTORY_READ);
  const canCreateRequisition =
    hasPermission(PERMISSIONS.REQUISITIONS_CREATE) || hasPermission(PERMISSIONS.INVENTORY_CREATE);

  const { data: catalog = [] } = useInventoryCatalog({ enabled: canReadCatalog });
  const { data: requisitions = [], isLoading: reqsLoading } = useInventoryRequisitions({
    enabled: canReadRequisitions,
  });
  const createRequisition = useCreateInventoryRequisition();
  const cancelRequisition = useCancelInventoryRequisition();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [catalogTab, setCatalogTab] = useState<CatalogTab>("in_stock");
  const [catalogPage, setCatalogPage] = useState(1);
  const [selectedQtyMap, setSelectedQtyMap] = useState<Record<string, number>>({});
  const [statusFilter, setStatusFilter] = useState<ReqStatusFilter>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);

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
    const clamped = Math.max(0, Math.min(part.available, Math.round(nextQty)));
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
          ? "ส่งใบขอเบิกไปยังคลังสินค้าเรียบร้อย (จองสต็อก FIFO รอคลังอนุมัติ)"
          : "Requisition submitted to Warehouse (FIFO stock reserved)",
      );
      setSelectedQtyMap({});
      setSearch("");
      setDrawerOpen(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to submit requisition");
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-line bg-surface p-5 shadow-2xs">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0B1F3A] text-[#40E0D0]">
            <Package className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display text-[17px] font-bold text-ink">
                {lang === "th" ? "เบิกอะไหล่จากคลังสินค้า" : "Warehouse Parts Requisition"}
              </h3>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-800">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Live · FIFO
              </span>
            </div>
            <p className="mt-0.5 text-[12.5px] text-ink-muted">
              {lang === "th"
                ? "ดูสต็อกคงเหลือจริงและส่งใบขอเบิกไปยังระบบคลังสินค้าเพื่อรออนุมัติจ่ายของ"
                : "Browse live stock balances and submit FIFO requisitions to the Warehouse team"}
            </p>
          </div>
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

      {/* 3 Compact KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[12px] font-medium text-ink-muted">
            <span>{lang === "th" ? "รายการพร้อมเบิกในคลัง" : "In-Stock Catalog Parts"}</span>
            <Package className="h-4 w-4 text-accent" />
          </div>
          <div className="mt-1.5 font-display text-[22px] font-bold text-ink">
            {inStockCount}{" "}
            <span className="text-[12px] font-normal text-ink-muted">
              / {catalog.length} {lang === "th" ? "รายการ" : "items"}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[12px] font-medium text-ink-muted">
            <span>{lang === "th" ? "รอคลังอนุมัติ" : "Pending Approval"}</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-1.5 font-display text-[22px] font-bold text-amber-700">
            {pendingCount}{" "}
            <span className="text-[12px] font-normal text-ink-muted">
              {lang === "th" ? "ใบขอเบิก" : "requests"}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[12px] font-medium text-ink-muted">
            <span>{lang === "th" ? "อนุมัติจ่ายแล้ว" : "Approved & Issued"}</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 font-display text-[22px] font-bold text-emerald-700">
            {approvedCount}{" "}
            <span className="text-[12px] font-normal text-ink-muted">
              {lang === "th" ? "ใบขอเบิก" : "requests"}
            </span>
          </div>
        </div>
      </div>

      {/* Requisitions List Card */}
      <div className="rounded-xl border border-line bg-surface overflow-hidden shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas/50 px-4 py-3">
          <span className="text-[13px] font-semibold text-ink">
            {lang === "th" ? "รายการใบขอเบิกจากคลังสินค้า" : "Warehouse Requisitions"}
          </span>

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
                onClick={() => setStatusFilter(tab.id)}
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
        </div>

        {reqsLoading ? (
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
                ? "กดปุ่ม 'ขอเบิกอะไหล่' ด้านบนเพื่อเลือกสินค้าจากคลังและจองสต็อกส่งไปให้ฝ่ายคลังอนุมัติ"
                : "Click 'Request Parts' to pick catalog items and reserve FIFO stock for warehouse approval."}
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
          <div className="divide-y divide-line">
            {filteredRequisitions.slice(0, 20).map((req) => {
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
                        {req.reviewedByName ? ` · Reviewed by ${req.reviewedByName}` : ""}
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      {req.status === "pending" && canCreateRequisition && (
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
                              : `Cancel REQ-${req.id.slice(0, 8).toUpperCase()} and release its reserved FIFO stock?`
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
                    <RequisitionExpandedLines requisitionId={req.id} catalogById={catalogById} />
                  )}
                </div>
              );
            })}
          </div>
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
            ? "เลือกอะไหล่และระบุจำนวนที่ต้องการ — ระบบจะจองสต็อก FIFO รอคลังอนุมัติทันที"
            : "Pick items and quantities — reserves FIFO stock for warehouse approval"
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
                  onClick={() => setSelectedQtyMap({})}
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
                      {qty === 0 ? (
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
                            min={1}
                            max={part.available}
                            value={qty}
                            onChange={(e) => setPartQty(part, Number(e.target.value))}
                            className="h-7 w-11 border-x border-line text-center font-mono text-[12px] font-semibold text-ink outline-none"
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
                  onClick={() => setCatalogPage((p) => Math.max(1, p - 1))}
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
                  onClick={() => setCatalogPage((p) => Math.min(totalCatalogPages, p + 1))}
                  className="cursor-pointer flex h-7 w-7 items-center justify-center rounded border border-line bg-surface hover:bg-chrome disabled:opacity-40"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </Drawer>
    </div>
  );
}
