import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Calendar,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  Loader2,
  Minus,
  Package,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/Button.tsx";
import { ConfirmPopover } from "@/components/ui/ConfirmPopover.tsx";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import {
  ensureWorkOrderNoteTag,
  extractWorkOrderNumberFromNote,
  fetchInventoryImageUrl,
  getEffectiveRequestStatus,
  matchesWorkOrderNote,
  uploadInventoryImage,
  useCancelInventoryRequisition,
  useCancelInventoryReturn,
  useCreateInventoryRequisition,
  useCreateInventoryReturn,
  useInventoryCatalog,
  useInventoryRequisitionDetail,
  useInventoryRequisitions,
  useInventoryReturnLineTotals,
  useInventoryReturns,
  useRequisitionLinesLookup,
  useReturnDetailsLookup,
  type InventoryCatalogPart,
  type InventoryRequisition,
  type InventoryRequisitionLine,
  type InventoryReturn,
  type InventoryReturnDetail,
  type ReturnCondition,
  type ReturnLineSummary,
} from "@/api/inventory-requisitions.ts";
import { cn } from "@/lib/utils.ts";

type ReqStatusFilter = "all" | "pending_issue" | "outstanding" | "pending_return" | "returned";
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
  if (normalized === "container_only") {
    return {
      label: lang === "th" ? "คืนภาชนะครบ" : "Container Return",
      className: "border-cyan-200 bg-cyan-50 text-cyan-800",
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

type StatusTone = "amber" | "emerald" | "indigo" | "rose" | "neutral";

function getIssueStatusBadge(
  effectiveStatus: string,
  lang: "th" | "en",
): { label: string; tone: StatusTone } {
  const s = effectiveStatus.toLowerCase();
  if (s === "pending") {
    return { label: lang === "th" ? "รออนุมัติเบิก" : "Pending Issue", tone: "amber" };
  }
  if (s === "approved") {
    return { label: lang === "th" ? "จ่ายของแล้ว" : "Issued", tone: "emerald" };
  }
  if (s === "rejected") {
    return { label: lang === "th" ? "ปฏิเสธ / ยกเลิกเบิก" : "Rejected", tone: "rose" };
  }
  if (s === "expired") {
    return { label: lang === "th" ? "ใบเบิกหมดอายุ" : "Expired", tone: "rose" };
  }
  return { label: effectiveStatus, tone: "neutral" };
}

function getReturnColumnStatus(
  params: {
    effectiveStatus: string;
    hasDetail: boolean;
    isConsumableOnly: boolean;
    remainingCount: number;
    hasPendingReturn: boolean;
  },
  lang: "th" | "en",
): { label: string; tone: StatusTone } | null {
  if (params.effectiveStatus.toLowerCase() !== "approved") return null;
  if (!params.hasDetail) return null;
  if (params.isConsumableOnly) {
    return { label: lang === "th" ? "ไม่ต้องคืน" : "No Return", tone: "neutral" };
  }
  if (params.remainingCount > 0) {
    return {
      label: lang === "th" ? `ค้างคืน ${params.remainingCount} รายการ` : `${params.remainingCount} to return`,
      tone: "amber",
    };
  }
  if (params.hasPendingReturn) {
    return { label: lang === "th" ? "รอคลังรับคืน" : "Pending Return", tone: "indigo" };
  }
  return { label: lang === "th" ? "คืนครบแล้ว" : "Fully Returned", tone: "emerald" };
}

function getToneClasses(tone: StatusTone) {
  if (tone === "emerald") {
    return {
      pill: "border-emerald-200 bg-emerald-50 text-emerald-800",
      dot: "bg-emerald-500",
    };
  }
  if (tone === "indigo") {
    return {
      pill: "border-indigo-200 bg-indigo-50 text-indigo-800",
      dot: "bg-indigo-500",
    };
  }
  if (tone === "rose") {
    return {
      pill: "border-rose-200 bg-rose-50 text-rose-800",
      dot: "bg-rose-500",
    };
  }
  if (tone === "neutral") {
    return {
      pill: "border-line bg-canvas text-ink-muted",
      dot: "bg-ink-faint",
    };
  }
  return {
    pill: "border-amber-200 bg-amber-50 text-amber-800",
    dot: "bg-amber-500",
  };
}

function getReturnStatusLabel(status: string, lang: "th" | "en"): string {
  const s = status.toLowerCase();
  if (s === "pending") return lang === "th" ? "รอคลังตรวจรับคืน" : "Pending Return";
  if (s === "approved") return lang === "th" ? "รับคืนเข้าคลังแล้ว" : "Returned";
  if (s === "rejected") return lang === "th" ? "ปฏิเสธรับคืน / ยกเลิก" : "Return Rejected";
  if (s === "expired") return lang === "th" ? "ใบคืนหมดอายุ" : "Expired";
  return status;
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getCurrentLocalDateYmd(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function formatLocalDateTime(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${getCurrentLocalDateYmd(now)} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function isExpectedReturnOverdue(expectedReturnDate?: string | null): boolean {
  if (!expectedReturnDate) return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(expectedReturnDate.trim());
  const due = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    : new Date(expectedReturnDate);
  if (Number.isNaN(due.getTime())) return false;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return due.getTime() < today.getTime();
}

function EvidencePhotoPicker({
  storageKey,
  previewUrl,
  uploading,
  onUploaded,
  onClear,
  onUploadingChange,
  lang,
}: {
  storageKey: string | null;
  previewUrl: string | null;
  uploading: boolean;
  onUploaded: (storageKey: string, previewUrl: string) => void;
  onClear: () => void;
  onUploadingChange: (uploading: boolean) => void;
  lang: "th" | "en";
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);
  const uploadSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      uploadSeqRef.current += 1;
    };
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const seq = ++uploadSeqRef.current;
    onUploadingChange(true);
    try {
      const { storageKey: key } = await uploadInventoryImage(file);
      if (!mountedRef.current || uploadSeqRef.current !== seq) return;
      const localUrl = URL.createObjectURL(file);
      onUploaded(key, localUrl);
    } catch (err) {
      if (!mountedRef.current || uploadSeqRef.current !== seq) return;
      toast.error(
        err instanceof Error
          ? err.message
          : lang === "th"
            ? "อัปโหลดรูปภาพไม่สำเร็จ"
            : "Failed to upload image",
      );
    } finally {
      if (mountedRef.current && uploadSeqRef.current === seq) {
        onUploadingChange(false);
      }
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-medium text-ink-muted">
          {lang === "th" ? "รูปหลักฐาน (ไม่บังคับ)" : "Evidence Photo (Optional)"}
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />
        {!storageKey ? (
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 text-[11.5px] font-medium text-ink hover:bg-chrome transition disabled:opacity-50"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
            ) : (
              <Camera className="h-3.5 w-3.5 text-ink-muted" />
            )}
            <span>
              {uploading
                ? lang === "th"
                  ? "กำลังอัปโหลด..."
                  : "Uploading..."
                : lang === "th"
                  ? "แนบรูปภาพ"
                  : "Attach Photo"}
            </span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            {previewUrl && (
              <img
                src={previewUrl}
                alt="Evidence preview"
                className="h-9 w-9 rounded border border-line object-cover"
              />
            )}
            <span className="text-[11px] font-medium text-emerald-700">
              {lang === "th" ? "แนบรูปแล้ว" : "Attached"}
            </span>
            <button
              type="button"
              onClick={onClear}
              className="cursor-pointer rounded p-1 text-ink-faint hover:bg-rose-50 hover:text-rose-700 transition"
              title={lang === "th" ? "ลบรูป" : "Remove photo"}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function EvidenceImagePreview({
  storageKey,
  lang,
}: {
  storageKey: string;
  lang: "th" | "en";
}) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeKeyRef = useRef(storageKey);

  useEffect(() => {
    activeKeyRef.current = storageKey;
    setOpen(false);
    setUrl(null);
    setLoading(false);
    setError(null);
  }, [storageKey]);

  const handleToggle = async () => {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (url || loading) return;
    const fetchedKey = storageKey;
    setLoading(true);
    setError(null);
    try {
      const resolved = await fetchInventoryImageUrl(fetchedKey);
      if (activeKeyRef.current === fetchedKey) {
        setUrl(resolved);
      }
    } catch (err) {
      if (activeKeyRef.current === fetchedKey) {
        setError(err instanceof Error ? err.message : "Failed to load image");
      }
    } finally {
      if (activeKeyRef.current === fetchedKey) {
        setLoading(false);
      }
    }
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => void handleToggle()}
        className="cursor-pointer inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 text-[11.5px] font-medium text-ink-muted hover:bg-chrome hover:text-ink transition"
      >
        <ImageIcon className="h-3.5 w-3.5 text-accent" />
        <span>
          {open
            ? lang === "th"
              ? "ซ่อนรูปหลักฐาน"
              : "Hide Evidence Photo"
            : lang === "th"
              ? "ดูรูปหลักฐาน"
              : "View Evidence Photo"}
        </span>
      </button>
      {open && (
        <div className="rounded-lg border border-line bg-surface p-2">
          {loading ? (
            <div className="flex items-center gap-2 py-3 px-2 text-[12px] text-ink-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{lang === "th" ? "กำลังโหลดรูปภาพ..." : "Loading image..."}</span>
            </div>
          ) : error ? (
            <div className="py-2 px-2 text-[12px] text-rose-700">{error}</div>
          ) : url ? (
            <img
              src={url}
              alt="Evidence"
              className="max-h-56 rounded border border-line object-contain"
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

function RequisitionExpandedLines({
  requisition,
  catalogById,
  lineById,
  returnTotalsByLineId,
  linkedReturns,
  returnDetailById,
  canCreateReturn,
  canCancelReturn,
  cancelReturnPending,
  currentUserId,
  onOpenReturnDrawer,
  onCancelReturn,
}: {
  requisition: InventoryRequisition;
  catalogById: Map<string, InventoryCatalogPart>;
  lineById: Map<string, InventoryRequisitionLine>;
  returnTotalsByLineId: Record<string, ReturnLineSummary>;
  linkedReturns: InventoryReturn[];
  returnDetailById: Map<string, InventoryReturnDetail>;
  canCreateReturn: boolean;
  canCancelReturn: boolean;
  cancelReturnPending: boolean;
  currentUserId: string | null;
  onOpenReturnDrawer: (req: InventoryRequisition, lines: InventoryRequisitionLine[]) => void;
  onCancelReturn: (returnId: string) => Promise<void>;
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
    <div className="border-t border-line bg-canvas/60 px-5 py-4 space-y-4 text-[12px]">
      {/* Section 1: Borrowed items */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
            <Package className="h-3.5 w-3.5 text-accent" />
            <span>
              {lang === "th"
                ? `รายการอะไหล่ที่เบิก (REQ-${requisition.id.slice(0, 8).toUpperCase()})`
                : `Requisition Items (REQ-${requisition.id.slice(0, 8).toUpperCase()})`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
            {(detail.evidenceImagePath || requisition.evidenceImagePath) && (
              <EvidenceImagePreview
                storageKey={(detail.evidenceImagePath || requisition.evidenceImagePath)!}
                lang={lang}
              />
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-[12px]">
            <thead className="border-b border-line bg-chrome/60 text-[11px] font-semibold text-ink-muted">
              <tr>
                <th className="px-3 py-2">{lang === "th" ? "รายการอะไหล่" : "Part"}</th>
                <th className="px-3 py-2">{lang === "th" ? "เงื่อนไขการคืน" : "Return Policy"}</th>
                <th className="px-3 py-2">{lang === "th" ? "เบิก / คืนแล้ว / ค้างคืน" : "Issued / Ret / Left"}</th>
                <th className="px-3 py-2 text-right">{lang === "th" ? "มูลค่า" : "Amount"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {detail.lines.map((line) => {
                const part = catalogById.get(line.partId.toLowerCase());
                const policy = part ? (part.returnPolicy ?? "none").toLowerCase() : "partial";
                const policyBadge = getReturnPolicyBadge(policy, lang);
                const summary = returnTotalsByLineId[line.id.toLowerCase()];
                const returnedQty = summary?.approved ?? 0;
                const pendingReturnQty = summary?.pending ?? 0;
                const remainingQty = Math.max(
                  0,
                  roundQty(line.quantity - returnedQty - pendingReturnQty),
                );

                return (
                  <tr key={line.id}>
                    <td className="px-3 py-2">
                      <div className="font-medium text-ink">{part?.description || line.partId}</div>
                      {part?.partCode && (
                        <div className="font-mono text-[10.5px] text-ink-faint">{part.partCode}</div>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={cn(
                          "inline-block rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                          policyBadge.className,
                        )}
                      >
                        {policyBadge.label}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-ink-muted">
                      {isApproved && policy !== "none" ? (
                        <span>
                          {line.quantity} / {returnedQty} /{" "}
                          <strong className={remainingQty > 0 ? "text-amber-700" : "text-emerald-700"}>
                            {remainingQty}
                          </strong>
                          {pendingReturnQty > 0 && (
                            <span className="ml-1.5 text-indigo-700">
                              ({lang === "th" ? `รอรับ ${pendingReturnQty}` : `pending ${pendingReturnQty}`})
                            </span>
                          )}
                        </span>
                      ) : (
                        <span>
                          {line.quantity} {part?.unit || ""}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      <span className="text-ink-faint">
                        {line.quantity} × ฿{line.unitPriceSnapshot.toLocaleString()} ={" "}
                      </span>
                      <strong className="text-ink">
                        ฿{(line.quantity * line.unitPriceSnapshot).toLocaleString()}
                      </strong>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="text-right text-[11.5px] text-ink-muted">
          {lang === "th" ? "รวมมูลค่าใบขอเบิก:" : "Requisition Total:"}{" "}
          <strong className="font-mono text-ink">฿{totalValue.toLocaleString()}</strong>
        </div>
      </div>

      {/* Section 2: Return history */}
      {linkedReturns.length > 0 && (
        <div className="space-y-2 border-t border-line pt-3">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-indigo-800">
            <RotateCcw className="h-3.5 w-3.5 text-indigo-600" />
            <span>
              {lang === "th"
                ? `ประวัติการส่งคืน (${linkedReturns.length})`
                : `Return History (${linkedReturns.length})`}
            </span>
          </div>

          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full text-left text-[12px]">
              <thead className="border-b border-line bg-chrome/60 text-[11px] font-semibold text-ink-muted">
                <tr>
                  <th className="px-3 py-2">{lang === "th" ? "เลขใบคืน" : "Return ID"}</th>
                  <th className="px-3 py-2">{lang === "th" ? "วันที่คืนจริง" : "Return Date"}</th>
                  <th className="px-3 py-2">{lang === "th" ? "รายการ & สภาพของ" : "Items & Condition"}</th>
                  <th className="px-3 py-2">{lang === "th" ? "สถานะรับคืน" : "Return Status"}</th>
                  <th className="px-3 py-2 text-right">{lang === "th" ? "จัดการ" : "Actions"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {linkedReturns.map((ret) => {
                  const effectiveRetStatus = getEffectiveRequestStatus(ret);
                  const retDetail = returnDetailById.get(ret.id);
                  const isRetOwner =
                    !currentUserId ||
                    !ret.returnedBy ||
                    ret.returnedBy.toLowerCase() === currentUserId.toLowerCase();
                  const retDateLabel =
                    ret.actualReturnDate || formatDateTime(ret.createdAt).slice(0, 10);

                  return (
                    <tr key={ret.id} className="align-top">
                      <td className="px-3 py-2 font-mono font-semibold text-indigo-700 whitespace-nowrap">
                        RET-{ret.id.slice(0, 8).toUpperCase()}
                      </td>
                      <td className="px-3 py-2 font-mono text-ink-muted whitespace-nowrap">
                        <div>{retDateLabel}</div>
                        {(ret.returnerName || ret.returnedByName) && (
                          <div className="font-sans text-[11px] text-ink-faint">
                            {ret.returnerName || ret.returnedByName}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 space-y-1">
                        {retDetail && retDetail.lines.length > 0 ? (
                          retDetail.lines.map((rLine) => {
                            const reqLine =
                              lineById.get(rLine.requisitionLineId.toLowerCase()) ??
                              detail.lines.find(
                                (dl) =>
                                  dl.id.toLowerCase() === rLine.requisitionLineId.toLowerCase(),
                              );
                            const part = reqLine
                              ? catalogById.get(reqLine.partId.toLowerCase())
                              : undefined;
                            const cond = (rLine.condition ?? "good").toLowerCase();
                            const condBadge =
                              cond === "damaged"
                                ? {
                                    label: lang === "th" ? "ชำรุด" : "Damaged",
                                    className: "border-rose-200 bg-rose-50 text-rose-700",
                                  }
                                : cond === "lost"
                                  ? {
                                      label: lang === "th" ? "สูญหาย" : "Lost",
                                      className: "border-slate-300 bg-slate-100 text-slate-700",
                                    }
                                  : {
                                      label: lang === "th" ? "สภาพดี" : "Good",
                                      className: "border-emerald-200 bg-emerald-50 text-emerald-700",
                                    };
                            return (
                              <div key={rLine.id} className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-medium text-ink">
                                    {part?.description || rLine.requisitionLineId.slice(0, 8)}
                                  </span>
                                  <span className="font-mono text-ink-muted">
                                    × {rLine.quantity}
                                    {part?.unit ? ` ${part.unit}` : ""}
                                  </span>
                                  <span
                                    className={cn(
                                      "rounded-full border px-1.5 py-0.2 text-[10px] font-semibold",
                                      condBadge.className,
                                    )}
                                  >
                                    {condBadge.label}
                                  </span>
                                </div>
                                {rLine.remark && (
                                  <div className="text-[11px] text-ink-muted">
                                    {lang === "th" ? `หมายเหตุ: ${rLine.remark}` : `Remark: ${rLine.remark}`}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        ) : (
                          <span className="text-ink-faint">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                            effectiveRetStatus === "approved"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : effectiveRetStatus === "rejected" || effectiveRetStatus === "expired"
                                ? "border-rose-200 bg-rose-50 text-rose-800"
                                : "border-amber-200 bg-amber-50 text-amber-800",
                          )}
                        >
                          {getReturnStatusLabel(effectiveRetStatus, lang)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {effectiveRetStatus === "pending" && canCancelReturn && isRetOwner && (
                            <ConfirmPopover
                              trigger={
                                <button
                                  type="button"
                                  disabled={cancelReturnPending}
                                  className="cursor-pointer rounded-[5px] border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 transition disabled:opacity-50"
                                >
                                  {lang === "th" ? "ยกเลิกคืน" : "Cancel Return"}
                                </button>
                              }
                              title={lang === "th" ? "ยืนยันยกเลิกใบแจ้งคืน?" : "Cancel this return?"}
                              description={
                                lang === "th"
                                  ? `ต้องการยกเลิกใบแจ้งคืน RET-${ret.id.slice(0, 8).toUpperCase()} ใช่หรือไม่?`
                                  : `Cancel return request RET-${ret.id.slice(0, 8).toUpperCase()}?`
                              }
                              loading={cancelReturnPending}
                              onConfirm={() => onCancelReturn(ret.id)}
                            />
                          )}
                          {retDetail?.evidenceImagePath && (
                            <EvidenceImagePreview
                              storageKey={retDetail.evidenceImagePath}
                              lang={lang}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function QuickTechPicker({
  names,
  value,
  onChange,
  lang,
}: {
  names: string[];
  value: string;
  onChange: (next: string) => void;
  lang: "th" | "en";
}) {
  if (names.length === 0) return null;
  const normalizedValue = value.trim().toLowerCase();
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] font-medium text-ink-muted">
        {lang === "th" ? "เลือกจากช่างในใบงาน:" : "Assigned crew:"}
      </span>
      {names.map((name) => {
        const isActive = normalizedValue === name.toLowerCase();
        return (
          <button
            key={name}
            type="button"
            onClick={() => onChange(isActive ? "" : name)}
            className={cn(
              "cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition",
              isActive
                ? "border-accent bg-accent text-white"
                : "border-line bg-surface text-ink hover:border-accent/50 hover:bg-accent-tint/40",
            )}
          >
            {name}
          </button>
        );
      })}
    </div>
  );
}

export function WarehouseRequisitionPanel({
  workOrderNumber,
  defaultNote = "",
  defaultBorrowerName = "",
  assignedTechnicians = [],
  initialRequisitionId,
}: {
  workOrderNumber?: string;
  defaultNote?: string;
  defaultBorrowerName?: string;
  assignedTechnicians?: string[];
  initialRequisitionId?: string;
} = {}) {
  const { lang } = useLanguage();
  const { currentUserId, hasPermission } = useCurrentUser();
  const canReadCatalog = hasPermission(PERMISSIONS.INVENTORY_READ);
  const canReadRequisitions = hasPermission(PERMISSIONS.REQUISITIONS_READ);
  const canCreateRequisition = hasPermission(PERMISSIONS.REQUISITIONS_CREATE);

  const { data: catalog = [] } = useInventoryCatalog({ enabled: canReadCatalog });
  const { data: requisitions = [], isLoading: reqsLoading } = useInventoryRequisitions({
    enabled: canReadRequisitions,
  });
  const { data: returns = [] } = useInventoryReturns({
    enabled: canReadRequisitions,
  });
  const { data: returnTotalsByLineId = {} } = useInventoryReturnLineTotals(returns, {
    enabled: canReadRequisitions,
  });

  const createRequisition = useCreateInventoryRequisition();
  const cancelRequisition = useCancelInventoryRequisition();
  const createReturn = useCreateInventoryReturn();
  const cancelReturn = useCancelInventoryReturn();

  const [scopeFilter, setScopeFilter] = useState<"wo" | "all">(workOrderNumber ? "wo" : "all");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [catalogTab, setCatalogTab] = useState<CatalogTab>("in_stock");
  const [catalogPage, setCatalogPage] = useState(1);
  const [selectedQtyMap, setSelectedQtyMap] = useState<Record<string, number>>({});
  const [qtyDraftText, setQtyDraftText] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<ReqStatusFilter>("all");
  const [reqPage, setReqPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(initialRequisitionId ?? null);

  useEffect(() => {
    if (initialRequisitionId) {
      setExpandedId(initialRequisitionId);
      setStatusFilter("all");
    }
  }, [initialRequisitionId]);
  const [returnTarget, setReturnTarget] = useState<{
    requisition: InventoryRequisition;
    lines: InventoryRequisitionLine[];
  } | null>(null);
  const [returnQtyMap, setReturnQtyMap] = useState<Record<string, number>>({});
  const [returnDraftText, setReturnDraftText] = useState<Record<string, string>>({});
  const [returnConditionMap, setReturnConditionMap] = useState<Record<string, ReturnCondition>>({});
  const [returnRemarkMap, setReturnRemarkMap] = useState<Record<string, string>>({});
  const [expectedReturnDate, setExpectedReturnDate] = useState("");
  const [borrowerName, setBorrowerName] = useState(defaultBorrowerName);
  const [reqNote, setReqNote] = useState(defaultNote);
  const [returnerName, setReturnerName] = useState("");
  const [returnNow, setReturnNow] = useState<Date>(() => new Date());
  const [returnNote, setReturnNote] = useState("");
  const [reqEvidenceKey, setReqEvidenceKey] = useState<string | null>(null);
  const [reqEvidencePreview, setReqEvidencePreview] = useState<string | null>(null);
  const [reqUploading, setReqUploading] = useState(false);
  const [retEvidenceKey, setRetEvidenceKey] = useState<string | null>(null);
  const [retEvidencePreview, setRetEvidencePreview] = useState<string | null>(null);
  const [retUploading, setRetUploading] = useState(false);

  const reqEvidencePreviewRef = useRef<string | null>(null);
  const retEvidencePreviewRef = useRef<string | null>(null);
  const jumpedInitialReqRef = useRef<string | null>(null);
  const submittingReqRef = useRef(false);
  const submittingRetRef = useRef(false);
  const cancellingReqRef = useRef(false);
  const cancellingRetRef = useRef(false);

  useEffect(() => {
    reqEvidencePreviewRef.current = reqEvidencePreview;
  }, [reqEvidencePreview]);

  useEffect(() => {
    retEvidencePreviewRef.current = retEvidencePreview;
  }, [retEvidencePreview]);

  useEffect(() => {
    return () => {
      if (reqEvidencePreviewRef.current) URL.revokeObjectURL(reqEvidencePreviewRef.current);
      if (retEvidencePreviewRef.current) URL.revokeObjectURL(retEvidencePreviewRef.current);
    };
  }, []);

  useEffect(() => {
    setScopeFilter(workOrderNumber ? "wo" : "all");
    setReqPage(1);
  }, [workOrderNumber]);

  useEffect(() => {
    if (!returnTarget) return;
    setReturnNow(new Date());
    const timer = window.setInterval(() => {
      setReturnNow(new Date());
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [returnTarget]);

  const woRequisitions = useMemo(() => {
    if (!workOrderNumber) return requisitions;
    return requisitions.filter((r) => matchesWorkOrderNote(r.note, workOrderNumber));
  }, [requisitions, workOrderNumber]);

  const isWoScoped = Boolean(workOrderNumber) && scopeFilter === "wo";
  const activeRequisitions = isWoScoped ? woRequisitions : requisitions;
  const activeReqIds = useMemo(() => activeRequisitions.map((r) => r.id), [activeRequisitions]);
  const allReturnIds = useMemo(() => returns.map((r) => r.id), [returns]);

  const {
    lineById: activeLineById,
    detailById: reqDetailById,
  } = useRequisitionLinesLookup(activeReqIds, {
    enabled: canReadRequisitions && activeReqIds.length > 0,
  });

  const { detailById: returnDetailById } = useReturnDetailsLookup(
    allReturnIds,
    {
      enabled: canReadRequisitions && allReturnIds.length > 0,
    },
  );

  const returnsByRequisitionId = useMemo(() => {
    const byReq = new Map<string, InventoryReturn[]>();
    const activeReqIdSet = new Set(activeRequisitions.map((r) => r.id));

    for (const ret of returns) {
      const detail = returnDetailById.get(ret.id);
      if (!detail) continue;
      const matchedReqIds = new Set<string>();
      for (const rLine of detail.lines) {
        const reqLine = activeLineById.get(rLine.requisitionLineId.toLowerCase());
        if (reqLine && activeReqIdSet.has(reqLine.requisitionId)) {
          matchedReqIds.add(reqLine.requisitionId);
        }
      }
      for (const reqId of matchedReqIds) {
        const list = byReq.get(reqId) ?? [];
        list.push(ret);
        byReq.set(reqId, list);
      }
    }

    return byReq;
  }, [activeRequisitions, returns, returnDetailById, activeLineById]);

  const quickTechNames = useMemo(() => {
    const seen = new Set<string>();
    const names: string[] = [];
    for (const raw of assignedTechnicians) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      names.push(trimmed);
    }
    return names;
  }, [assignedTechnicians]);

  const activeCatalog = useMemo(
    () => catalog.filter((p) => p.isActive),
    [catalog],
  );

  const catalogById = useMemo(() => {
    const map = new Map<string, InventoryCatalogPart>();
    for (const p of catalog) map.set(p.id.toLowerCase(), p);
    return map;
  }, [catalog]);

  const reqLifecycleMap = useMemo(() => {
    const map = new Map<
      string,
      {
        effectiveStatus: string;
        linkedReturns: InventoryReturn[];
        remainingCount: number;
        hasPendingReturn: boolean;
        isConsumableOnly: boolean;
        isFullyReturned: boolean;
      }
    >();
    for (const req of activeRequisitions) {
      const effectiveStatus = getEffectiveRequestStatus(req);
      const linkedReturns = returnsByRequisitionId.get(req.id) ?? [];
      const hasPendingRetDoc = linkedReturns.some(
        (r) => getEffectiveRequestStatus(r) === "pending",
      );
      const reqDetail = reqDetailById.get(req.id);
      let returnableCount = 0;
      let remainingCount = 0;
      let pendingLineCount = 0;

      if (reqDetail) {
        for (const line of reqDetail.lines) {
          const part = catalogById.get(line.partId.toLowerCase());
          const policy = part ? (part.returnPolicy ?? "none").toLowerCase() : "partial";
          if (policy === "none") continue;
          returnableCount++;
          const summary = returnTotalsByLineId[line.id.toLowerCase()];
          const approved = summary?.approved ?? 0;
          const pending = summary?.pending ?? 0;
          if (pending > 0) pendingLineCount++;
          if (roundQty(line.quantity - approved - pending) > 0) {
            remainingCount++;
          }
        }
      }

      const hasPendingReturn = hasPendingRetDoc || pendingLineCount > 0;
      const isConsumableOnly = Boolean(reqDetail) && returnableCount === 0;
      const isFullyReturned =
        Boolean(reqDetail) &&
        returnableCount > 0 &&
        remainingCount === 0 &&
        !hasPendingReturn;

      map.set(req.id, {
        effectiveStatus,
        linkedReturns,
        remainingCount,
        hasPendingReturn,
        isConsumableOnly,
        isFullyReturned,
      });
    }
    return map;
  }, [activeRequisitions, returnsByRequisitionId, reqDetailById, catalogById, returnTotalsByLineId]);

  const inStockCount = useMemo(
    () => activeCatalog.filter((p) => p.available > 0).length,
    [activeCatalog],
  );
  const pendingIssueCount = useMemo(
    () =>
      activeRequisitions.filter((r) => reqLifecycleMap.get(r.id)?.effectiveStatus === "pending")
        .length,
    [activeRequisitions, reqLifecycleMap],
  );
  const outstandingCount = useMemo(
    () =>
      activeRequisitions.filter((r) => {
        const lc = reqLifecycleMap.get(r.id);
        return lc?.effectiveStatus === "approved" && lc.remainingCount > 0;
      }).length,
    [activeRequisitions, reqLifecycleMap],
  );
  const pendingReturnCount = useMemo(
    () =>
      activeRequisitions.filter((r) => {
        const lc = reqLifecycleMap.get(r.id);
        return lc?.effectiveStatus === "approved" && lc.hasPendingReturn;
      }).length,
    [activeRequisitions, reqLifecycleMap],
  );
  const returnedCount = useMemo(
    () =>
      activeRequisitions.filter((r) => {
        const lc = reqLifecycleMap.get(r.id);
        return lc?.effectiveStatus === "approved" && lc.isFullyReturned;
      }).length,
    [activeRequisitions, reqLifecycleMap],
  );

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeCatalog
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
  }, [activeCatalog, catalogTab, selectedQtyMap, search]);

  const totalCatalogPages = Math.max(1, Math.ceil(filteredCatalog.length / CATALOG_PAGE_SIZE));
  const safeCatalogPage = Math.min(catalogPage, totalCatalogPages);
  const paginatedCatalog = useMemo(() => {
    const start = (safeCatalogPage - 1) * CATALOG_PAGE_SIZE;
    return filteredCatalog.slice(start, start + CATALOG_PAGE_SIZE);
  }, [filteredCatalog, safeCatalogPage]);

  const filteredRequisitions = useMemo(() => {
    return activeRequisitions.filter((r) => {
      const lc = reqLifecycleMap.get(r.id);
      const effective = lc?.effectiveStatus ?? getEffectiveRequestStatus(r);
      if (statusFilter === "pending_issue") {
        return effective === "pending";
      }
      if (statusFilter === "outstanding") {
        return effective === "approved" && (lc?.remainingCount ?? 0) > 0;
      }
      if (statusFilter === "pending_return") {
        return effective === "approved" && Boolean(lc?.hasPendingReturn);
      }
      if (statusFilter === "returned") {
        return effective === "approved" && Boolean(lc?.isFullyReturned);
      }
      return true;
    });
  }, [activeRequisitions, reqLifecycleMap, statusFilter]);

  useEffect(() => {
    if (!initialRequisitionId || jumpedInitialReqRef.current === initialRequisitionId) return;
    const idx = filteredRequisitions.findIndex((r) => r.id === initialRequisitionId);
    if (idx >= 0) {
      jumpedInitialReqRef.current = initialRequisitionId;
      const targetPage = Math.floor(idx / LIST_PAGE_SIZE) + 1;
      setReqPage(targetPage);
    }
  }, [initialRequisitionId, filteredRequisitions]);

  const draftEntries = useMemo(() => {
    return Object.entries(selectedQtyMap)
      .map(([partId, rawQty]) => {
        const part = catalogById.get(partId.toLowerCase());
        if (part && !part.isActive) return null;
        const clampedQty = part ? Math.min(rawQty, part.available) : rawQty;
        const quantity = roundQty(clampedQty);
        if (quantity <= 0) return null;
        return { partId, quantity, part };
      })
      .filter((item): item is { partId: string; quantity: number; part: InventoryCatalogPart | undefined } =>
        Boolean(item),
      );
  }, [selectedQtyMap, catalogById]);

  const hasReturnableDraft = useMemo(
    () => draftEntries.some((e) => (e.part?.returnPolicy ?? "none").toLowerCase() !== "none"),
    [draftEntries],
  );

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

  const openRequisitionDrawer = () => {
    resetReqEvidence();
    setBorrowerName(defaultBorrowerName);
    setReqNote(defaultNote);
    setDrawerOpen(true);
  };

  const resetReqEvidence = () => {
    if (reqEvidencePreview) URL.revokeObjectURL(reqEvidencePreview);
    setReqEvidenceKey(null);
    setReqEvidencePreview(null);
  };

  const resetRetEvidence = () => {
    if (retEvidencePreview) URL.revokeObjectURL(retEvidencePreview);
    setRetEvidenceKey(null);
    setRetEvidencePreview(null);
  };

  const handleSubmit = async () => {
    if (draftEntries.length === 0 || reqUploading || submittingReqRef.current) return;
    submittingReqRef.current = true;
    try {
      await createRequisition.mutateAsync({
        lines: draftEntries.map((e) => ({ partId: e.partId, quantity: e.quantity })),
        expectedReturnDate: expectedReturnDate || undefined,
        evidenceImagePath: reqEvidenceKey || undefined,
        borrowerName: borrowerName.trim() || undefined,
        note: ensureWorkOrderNoteTag(reqNote, workOrderNumber),
      });
      toast.success(
        lang === "th"
          ? "ส่งใบขอเบิกไปยังคลังสินค้าเรียบร้อย รอคลังอนุมัติ"
          : "Requisition submitted to Warehouse for approval",
      );
      setSelectedQtyMap({});
      setQtyDraftText({});
      setExpectedReturnDate("");
      setBorrowerName(defaultBorrowerName);
      setReqNote(defaultNote);
      resetReqEvidence();
      setSearch("");
      setCatalogTab("in_stock");
      setCatalogPage(1);
      setDrawerOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit requisition");
    } finally {
      submittingReqRef.current = false;
    }
  };

  const openReturnDrawer = (req: InventoryRequisition, lines: InventoryRequisitionLine[]) => {
    resetRetEvidence();
    const initialQty: Record<string, number> = {};
    const initialCond: Record<string, ReturnCondition> = {};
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
        initialCond[line.id] = "good";
      }
    }
    setReturnQtyMap(initialQty);
    setReturnDraftText({});
    setReturnConditionMap(initialCond);
    setReturnRemarkMap({});
    setReturnerName(req.borrowerName || "");
    setReturnNow(new Date());
    setReturnNote(req.note || defaultNote);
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
          quantity: roundQty(Math.min(returnQtyMap[r.line.id] ?? 0, r.remaining)),
          condition: returnConditionMap[r.line.id] ?? ("good" as ReturnCondition),
          remark: returnRemarkMap[r.line.id]?.trim() || undefined,
        }))
        .filter((r) => r.quantity > 0),
    [returnableRows, returnQtyMap, returnConditionMap, returnRemarkMap],
  );

  const handleSubmitReturn = async () => {
    if (selectedReturnLines.length === 0 || retUploading || submittingRetRef.current) return;
    const missingRequiredRemark = selectedReturnLines.some(
      (l) => (l.condition === "damaged" || l.condition === "lost") && !l.remark,
    );
    if (missingRequiredRemark) {
      toast.error(
        lang === "th"
          ? "กรุณาระบุหมายเหตุสำหรับรายการที่เลือกสถานะ 'ชำรุด' หรือ 'สูญหาย'"
          : "Please provide a remark for every damaged or lost item",
      );
      return;
    }
    submittingRetRef.current = true;
    try {
      const targetWoNum =
        extractWorkOrderNumberFromNote(returnTarget?.requisition.note) ??
        (scopeFilter === "wo" ? workOrderNumber : undefined);
      await createReturn.mutateAsync({
        lines: selectedReturnLines,
        evidenceImagePath: retEvidenceKey || undefined,
        returnerName: returnerName.trim() || undefined,
        actualReturnDate: getCurrentLocalDateYmd(new Date()),
        note: ensureWorkOrderNoteTag(returnNote, targetWoNum),
      });
      toast.success(
        lang === "th"
          ? "ส่งคำขอคืนอะไหล่ไปยังคลังสินค้าเรียบร้อย รอคลังตรวจสอบรับคืน"
          : "Return request submitted for warehouse approval",
      );
      const targetReqId = returnTarget?.requisition.id ?? null;
      setReturnQtyMap({});
      setReturnConditionMap({});
      setReturnRemarkMap({});
      setReturnerName("");
      setReturnNote("");
      resetRetEvidence();
      setReturnTarget(null);
      if (targetReqId) setExpandedId(targetReqId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit return request");
    } finally {
      submittingRetRef.current = false;
    }
  };

  const handleCancelReturn = async (returnId: string) => {
    if (cancellingRetRef.current) return;
    cancellingRetRef.current = true;
    try {
      await cancelReturn.mutateAsync(returnId);
      toast.success(
        lang === "th" ? "ยกเลิกใบแจ้งคืนเรียบร้อย" : "Return request cancelled",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to cancel return");
    } finally {
      cancellingRetRef.current = false;
    }
  };

  return (
    <div className="space-y-4">
      {/* Main Requisition & Return Table Card */}
      <div className="rounded-xl border border-line bg-surface overflow-hidden shadow-2xs">
        {/* Top Bar: Title + Explicit Filters + Scope Indicator + Request Button */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <h3 className="font-display text-[16px] font-bold text-ink">
              {isWoScoped
                ? lang === "th"
                  ? "ใบเบิก–คืนอะไหล่ในใบงานนี้"
                  : "Work Order Parts & Returns"
                : lang === "th"
                  ? "ใบเบิก–คืนอะไหล่คลังสินค้า"
                  : "Warehouse Parts & Returns"}
            </h3>
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-chrome/70 p-0.5 text-[12px]">
              {(
                [
                  {
                    value: "all",
                    label: lang === "th" ? "ทั้งหมด" : "All",
                    count: activeRequisitions.length,
                  },
                  {
                    value: "pending_issue",
                    label: lang === "th" ? "รออนุมัติเบิก" : "Pending Issue",
                    count: pendingIssueCount,
                  },
                  {
                    value: "outstanding",
                    label: lang === "th" ? "ค้างคืน" : "To Return",
                    count: outstandingCount,
                  },
                  {
                    value: "pending_return",
                    label: lang === "th" ? "รอคลังรับคืน" : "Pending Return",
                    count: pendingReturnCount,
                  },
                  {
                    value: "returned",
                    label: lang === "th" ? "คืนครบแล้ว" : "Fully Returned",
                    count: returnedCount,
                  },
                ] as const
              ).map((opt) => {
                const active = statusFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setStatusFilter(opt.value);
                      setReqPage(1);
                    }}
                    className={cn(
                      "cursor-pointer rounded-md px-2.5 py-1 font-medium transition",
                      active
                        ? "bg-surface text-ink shadow-2xs"
                        : "text-ink-muted hover:text-ink",
                    )}
                  >
                    {opt.label}
                    {opt.count > 0 && (
                      <span className="ml-1 font-mono text-[11px] text-ink-faint">
                        {opt.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {canCreateRequisition && (
            <Button
              size="sm"
              variant="primary"
              onClick={openRequisitionDrawer}
              className="gap-1.5 shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>{lang === "th" ? "ขอเบิกอะไหล่" : "Request Parts"}</span>
            </Button>
          )}
        </div>

        {reqsLoading ? (
          <div className="p-8 text-center text-[13px] text-ink-muted">
            {lang === "th" ? "กำลังโหลดรายการ..." : "Loading..."}
          </div>
        ) : filteredRequisitions.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2.5">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-chrome text-ink-faint">
              <Package className="h-5 w-5" />
            </div>
            <p className="text-[14px] font-semibold text-ink">
              {lang === "th" ? "ยังไม่มีรายการใบเบิกในหมวดนี้" : "No requisitions in this view"}
            </p>
            {canCreateRequisition && statusFilter === "all" && (
              <div className="pt-1">
                <Button size="sm" variant="primary" onClick={openRequisitionDrawer} className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  <span>{lang === "th" ? "ขอเบิกอะไหล่" : "Request Parts"}</span>
                </Button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-[13px]">
                <thead className="border-b border-line bg-chrome/60 text-[11.5px] font-semibold text-ink-muted">
                  <tr>
                    <th className="px-5 py-2.5">
                      {lang === "th" ? "เลขใบเบิก / รายการอะไหล่" : "Requisition / Items"}
                    </th>
                    <th className="px-3 py-2.5 w-[140px]">
                      {lang === "th" ? "ผู้เบิก" : "Borrower"}
                    </th>
                    <th className="px-3 py-2.5 w-[150px]">
                      {lang === "th" ? "สถานะใบเบิก" : "Issue Status"}
                    </th>
                    <th className="px-3 py-2.5 w-[155px]">
                      {lang === "th" ? "สถานะการคืน" : "Return Status"}
                    </th>
                    <th className="px-5 py-2.5 text-right w-[200px]">
                      {lang === "th" ? "จัดการ" : "Actions"}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredRequisitions
                    .slice(
                      (Math.min(reqPage, Math.max(1, Math.ceil(filteredRequisitions.length / LIST_PAGE_SIZE))) - 1) *
                        LIST_PAGE_SIZE,
                      Math.min(reqPage, Math.max(1, Math.ceil(filteredRequisitions.length / LIST_PAGE_SIZE))) *
                        LIST_PAGE_SIZE,
                    )
                    .map((req) => {
                      const isExpanded = expandedId === req.id;
                      const lc = reqLifecycleMap.get(req.id);
                      const effectiveStatus = lc?.effectiveStatus ?? getEffectiveRequestStatus(req);
                      const linkedReturns = lc?.linkedReturns ?? [];
                      const remainingCount = lc?.remainingCount ?? 0;
                      const hasPendingReturn = lc?.hasPendingReturn ?? false;
                      const isConsumableOnly = lc?.isConsumableOnly ?? false;
                      const isOverdue =
                        effectiveStatus === "approved" &&
                        remainingCount > 0 &&
                        isExpectedReturnOverdue(req.expectedReturnDate);
                      const reqDetail = reqDetailById.get(req.id);
                      const firstLine = reqDetail?.lines[0];
                      const firstPart = firstLine
                        ? catalogById.get(firstLine.partId.toLowerCase())
                        : undefined;
                      const extraCount =
                        reqDetail && reqDetail.lines.length > 1 ? reqDetail.lines.length - 1 : 0;
                      const itemSummary = firstLine
                        ? `${firstPart?.description || firstLine.partId} × ${firstLine.quantity}${firstPart?.unit ? ` ${firstPart.unit}` : ""}`
                        : null;

                      const issueBadge = getIssueStatusBadge(effectiveStatus, lang);
                      const issueTone = getToneClasses(issueBadge.tone);
                      const returnCol = getReturnColumnStatus(
                        {
                          effectiveStatus,
                          hasDetail: Boolean(reqDetail),
                          isConsumableOnly,
                          remainingCount,
                          hasPendingReturn,
                        },
                        lang,
                      );
                      const returnTone = returnCol ? getToneClasses(returnCol.tone) : null;

                      const isOwner =
                        !currentUserId ||
                        !req.requestedBy ||
                        req.requestedBy.toLowerCase() === currentUserId.toLowerCase();
                      const primaryBorrower =
                        req.borrowerName?.trim() || req.requestedByName?.trim() || "—";
                      const showSubmitter =
                        Boolean(req.borrowerName?.trim()) &&
                        Boolean(req.requestedByName?.trim()) &&
                        req.borrowerName!.trim().toLowerCase() !==
                          req.requestedByName!.trim().toLowerCase();

                      return (
                        <Fragment key={req.id}>
                          <tr className="hover:bg-accent-tint/20 transition align-middle">
                            <td className="px-5 py-3">
                              <button
                                type="button"
                                onClick={() => setExpandedId(isExpanded ? null : req.id)}
                                className="w-full text-left cursor-pointer space-y-0.5"
                              >
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-mono text-[12px] font-bold text-accent shrink-0">
                                    REQ-{req.id.slice(0, 8).toUpperCase()}
                                  </span>
                                  {itemSummary && (
                                    <span className="font-medium text-[13px] text-ink truncate max-w-[320px]">
                                      {itemSummary}
                                    </span>
                                  )}
                                  {extraCount > 0 && (
                                    <span className="rounded bg-chrome px-1.5 py-0.5 text-[10.5px] font-medium text-ink-muted shrink-0">
                                      {lang === "th" ? `+อีก ${extraCount} รายการ` : `+${extraCount} more`}
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-ink-faint">
                                  <span className="font-mono">
                                    {lang === "th" ? "เบิก" : "Req"} {formatDateTime(req.createdAt)}
                                  </span>
                                  {req.expectedReturnDate && (
                                    <span
                                      className={cn(
                                        "font-mono",
                                        isOverdue ? "font-semibold text-rose-700" : "text-ink-muted",
                                      )}
                                    >
                                      {lang === "th"
                                        ? `· ${isOverdue ? "เกินกำหนดคืน" : "กำหนดคืน"} ${req.expectedReturnDate.slice(0, 10)}`
                                        : `· ${isOverdue ? "Overdue" : "Due"} ${req.expectedReturnDate.slice(0, 10)}`}
                                    </span>
                                  )}
                                  {req.note && (
                                    <span className="truncate max-w-[260px] text-ink-muted">
                                      · {req.note}
                                    </span>
                                  )}
                                </div>
                              </button>
                            </td>

                            <td className="px-3 py-3 text-[12.5px]">
                              <div className="font-medium text-ink truncate">{primaryBorrower}</div>
                              {showSubmitter && (
                                <div className="text-[11px] text-ink-faint truncate">
                                  {lang === "th"
                                    ? `ผู้ทำรายการ: ${req.requestedByName}`
                                    : `By: ${req.requestedByName}`}
                                </div>
                              )}
                            </td>

                            <td className="px-3 py-3 whitespace-nowrap">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                                  issueTone.pill,
                                )}
                              >
                                <span className={cn("h-1.5 w-1.5 rounded-full", issueTone.dot)} />
                                {issueBadge.label}
                              </span>
                            </td>

                            <td className="px-3 py-3 whitespace-nowrap">
                              {returnCol && returnTone ? (
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                                    returnTone.pill,
                                  )}
                                >
                                  <span className={cn("h-1.5 w-1.5 rounded-full", returnTone.dot)} />
                                  {returnCol.label}
                                </span>
                              ) : (
                                <span className="text-[12px] text-ink-faint">
                                  {effectiveStatus === "approved" && !reqDetail ? "…" : "—"}
                                </span>
                              )}
                            </td>

                            <td className="px-5 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {effectiveStatus === "approved" &&
                                  remainingCount > 0 &&
                                  canCreateRequisition &&
                                  isOwner &&
                                  reqDetail && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="secondary"
                                      onClick={() => openReturnDrawer(req, reqDetail.lines)}
                                      className="h-7 gap-1 px-2.5 text-[11.5px]"
                                    >
                                      <RotateCcw className="h-3 w-3" />
                                      <span>{lang === "th" ? "ส่งคืนอะไหล่" : "Return"}</span>
                                    </Button>
                                  )}

                                {effectiveStatus === "pending" && canCreateRequisition && isOwner && (
                                  <ConfirmPopover
                                    trigger={
                                      <button
                                        type="button"
                                        disabled={cancelRequisition.isPending}
                                        className="cursor-pointer inline-flex items-center gap-1 rounded-[5px] border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 transition disabled:opacity-50"
                                      >
                                        <XCircle className="h-3 w-3" />
                                        <span>{lang === "th" ? "ยกเลิกเบิก" : "Cancel"}</span>
                                      </button>
                                    }
                                    title={
                                      lang === "th"
                                        ? "ยืนยันยกเลิกใบขอเบิก?"
                                        : "Cancel this requisition?"
                                    }
                                    description={
                                      lang === "th"
                                        ? `ต้องการยกเลิกใบขอเบิก REQ-${req.id.slice(0, 8).toUpperCase()} และคืนสต็อกที่จองไว้กลับเข้าคลังใช่หรือไม่?`
                                        : `Cancel REQ-${req.id.slice(0, 8).toUpperCase()} and release its reserved stock?`
                                    }
                                    loading={cancelRequisition.isPending}
                                    onConfirm={async () => {
                                      if (cancellingReqRef.current) return;
                                      cancellingReqRef.current = true;
                                      try {
                                        await cancelRequisition.mutateAsync(req.id);
                                        toast.success(
                                          lang === "th"
                                            ? "ยกเลิกใบขอเบิกและคืนสต็อกที่จองไว้เรียบร้อย"
                                            : "Requisition cancelled and reserved stock released",
                                        );
                                      } catch (err) {
                                        toast.error(
                                          err instanceof Error
                                            ? err.message
                                            : "Failed to cancel requisition",
                                        );
                                      } finally {
                                        cancellingReqRef.current = false;
                                      }
                                    }}
                                  />
                                )}

                                <button
                                  type="button"
                                  onClick={() => setExpandedId(isExpanded ? null : req.id)}
                                  className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink-muted hover:bg-chrome hover:text-ink transition"
                                >
                                  <span>{lang === "th" ? "รายละเอียด" : "Details"}</span>
                                  <ChevronDown
                                    className={cn(
                                      "h-3.5 w-3.5 transition-transform",
                                      isExpanded && "rotate-180 text-ink",
                                    )}
                                  />
                                </button>
                              </div>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr>
                              <td colSpan={5} className="p-0">
                                <RequisitionExpandedLines
                                  requisition={req}
                                  catalogById={catalogById}
                                  lineById={activeLineById}
                                  returnTotalsByLineId={returnTotalsByLineId}
                                  linkedReturns={linkedReturns}
                                  returnDetailById={returnDetailById}
                                  canCreateReturn={canCreateRequisition}
                                  canCancelReturn={canCreateRequisition}
                                  cancelReturnPending={cancelReturn.isPending}
                                  currentUserId={currentUserId}
                                  onOpenReturnDrawer={openReturnDrawer}
                                  onCancelReturn={handleCancelReturn}
                                />
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                </tbody>
              </table>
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

        {workOrderNumber && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-canvas/40 px-5 py-2 text-[11.5px] text-ink-muted">
            <span>
              {isWoScoped
                ? lang === "th"
                  ? `แสดงเฉพาะใบงานนี้ (${woRequisitions.length} รายการ)`
                  : `Showing this work order (${woRequisitions.length})`
                : lang === "th"
                  ? `กำลังแสดงทั้งหมดในคลัง (${requisitions.length} รายการ)`
                  : `Showing all warehouse (${requisitions.length})`}
            </span>
            <button
              type="button"
              onClick={() => {
                setScopeFilter(isWoScoped ? "all" : "wo");
                setReqPage(1);
              }}
              className="cursor-pointer font-medium text-accent hover:underline"
            >
              {isWoScoped
                ? lang === "th"
                  ? `ดูทั้งหมดในคลัง (${requisitions.length})`
                  : `View all warehouse (${requisitions.length})`
                : lang === "th"
                  ? `กลับไปดูเฉพาะใบงานนี้ (${woRequisitions.length})`
                  : `Back to this work order (${woRequisitions.length})`}
            </button>
          </div>
        )}
      </div>

      {/* Visual Catalog Picker Drawer */}
      <Drawer
        open={drawerOpen}
        onOpenChange={(open) => {
          setDrawerOpen(open);
          if (open) {
            setBorrowerName(defaultBorrowerName);
            setReqNote(defaultNote);
          } else {
            setSelectedQtyMap({});
            setQtyDraftText({});
            setSearch("");
            setCatalogTab("in_stock");
            setCatalogPage(1);
            setExpectedReturnDate("");
            setBorrowerName(defaultBorrowerName);
            setReqNote(defaultNote);
            resetReqEvidence();
          }
        }}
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
                disabled={draftEntries.length === 0 || createRequisition.isPending || reqUploading}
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
          {/* Document Metadata, Expected Return Date & Evidence Upload */}
          <div className="rounded-lg border border-line bg-canvas/60 px-3.5 py-2.5 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                  {lang === "th" ? "ชื่อผู้เบิก / ช่าง (ถ้ามี)" : "Borrower Name (Optional)"}
                </label>
                <Input
                  value={borrowerName}
                  onChange={(e) => setBorrowerName(e.target.value)}
                  placeholder={lang === "th" ? "เช่น ช่างเอก" : "e.g. Tech Aek"}
                  className="h-8 text-[12px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                  {lang === "th" ? "หมายเหตุ / อ้างอิงใบงาน" : "Note / Work Order Ref"}
                </label>
                <Input
                  value={reqNote}
                  onChange={(e) => setReqNote(e.target.value)}
                  placeholder={lang === "th" ? "เช่น WO-000018" : "e.g. WO-000018"}
                  className="h-8 text-[12px]"
                />
              </div>
            </div>

            <QuickTechPicker
              names={quickTechNames}
              value={borrowerName}
              onChange={setBorrowerName}
              lang={lang}
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="req-expected-return-date"
                className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-ink-muted"
              >
                <Calendar className="h-3.5 w-3.5 text-ink-faint" />
                <span>
                  {lang === "th" ? "วันกำหนดคืน (ถ้ามี)" : "Expected Return Date (Optional)"}
                </span>
                {hasReturnableDraft && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.2 text-[10px] font-semibold text-amber-800">
                    {lang === "th" ? "มีรายการต้องคืน" : "Returnable selected"}
                  </span>
                )}
              </label>
              <input
                id="req-expected-return-date"
                type="date"
                value={expectedReturnDate}
                onChange={(e) => setExpectedReturnDate(e.target.value)}
                className="h-7.5 rounded-md border border-line bg-surface px-2 text-[12px] text-ink outline-none focus:border-accent"
              />
            </div>

            <EvidencePhotoPicker
              storageKey={reqEvidenceKey}
              previewUrl={reqEvidencePreview}
              uploading={reqUploading}
              onUploaded={(key, preview) => {
                if (reqEvidencePreview) URL.revokeObjectURL(reqEvidencePreview);
                setReqEvidenceKey(key);
                setReqEvidencePreview(preview);
              }}
              onClear={resetReqEvidence}
              onUploadingChange={setReqUploading}
              lang={lang}
            />
          </div>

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
                      labelTh: `ทั้งหมด (${activeCatalog.length})`,
                      labelEn: `All (${activeCatalog.length})`,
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
            setReturnDraftText({});
            setReturnConditionMap({});
            setReturnRemarkMap({});
            setReturnerName("");
            setReturnNote("");
            resetRetEvidence();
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
                disabled={selectedReturnLines.length === 0 || createReturn.isPending || retUploading}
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
        <div className="space-y-3">
          <div className="rounded-lg border border-line bg-canvas/60 px-3.5 py-2.5 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                  {lang === "th" ? "ชื่อผู้ส่งคืน (ถ้ามี)" : "Returner Name (Optional)"}
                </label>
                <Input
                  value={returnerName}
                  onChange={(e) => setReturnerName(e.target.value)}
                  placeholder={lang === "th" ? "เช่น ช่างเอก" : "e.g. Tech Aek"}
                  className="h-8 text-[12px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                  {lang === "th" ? "วันเวลาที่คืนจริง (อัตโนมัติ)" : "Return Date & Time (Auto)"}
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
                  <input
                    type="text"
                    readOnly
                    aria-readonly="true"
                    value={formatLocalDateTime(returnNow)}
                    className="h-8 w-full cursor-not-allowed rounded-md border border-line bg-chrome/70 pl-8 pr-2 font-mono text-[12px] text-ink-muted outline-none"
                  />
                </div>
              </div>
            </div>

            <QuickTechPicker
              names={quickTechNames}
              value={returnerName}
              onChange={setReturnerName}
              lang={lang}
            />

            <div>
              <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                {lang === "th" ? "หมายเหตุใบแจ้งคืน (ถ้ามี)" : "Return Note (Optional)"}
              </label>
              <Input
                value={returnNote}
                onChange={(e) => setReturnNote(e.target.value)}
                placeholder={lang === "th" ? "เช่น คืนอะไหล่เหลือจากงานซ่อม" : "e.g. Unused parts from repair"}
                className="h-8 text-[12px]"
              />
            </div>

            <EvidencePhotoPicker
              storageKey={retEvidenceKey}
              previewUrl={retEvidencePreview}
              uploading={retUploading}
              onUploaded={(key, preview) => {
                if (retEvidencePreview) URL.revokeObjectURL(retEvidencePreview);
                setRetEvidenceKey(key);
                setRetEvidencePreview(preview);
              }}
              onClear={resetRetEvidence}
              onUploadingChange={setRetUploading}
              lang={lang}
            />
          </div>

        <div className="divide-y divide-line rounded-lg border border-line bg-surface overflow-hidden">
          {returnableRows.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-ink-muted">
              {lang === "th" ? "ไม่มีรายการอะไหล่ที่ค้างคืนในใบเบิกนี้" : "No returnable parts remaining."}
            </div>
          ) : (
            returnableRows.map(({ line, part, policy, remaining }) => {
              const qty = returnQtyMap[line.id] ?? 0;
              const badge = getReturnPolicyBadge(policy, lang);
              const isContainerOnly = policy === "container_only";
              const isFullOnly = policy === "full" || isContainerOnly;
              const condition = returnConditionMap[line.id] ?? "good";
              const remark = returnRemarkMap[line.id] ?? "";

              return (
                <div key={line.id} className="px-4 py-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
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
                      {isContainerOnly
                        ? lang === "th"
                          ? " · ต้องคืนภาชนะครบจำนวนในครั้งเดียว"
                          : " · Must return containers in full"
                        : isFullOnly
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
                          ? isContainerOnly
                            ? lang === "th"
                              ? `คืนภาชนะ ${remaining}`
                              : `Return ${remaining} (Container)`
                            : lang === "th"
                              ? `คืนครบ ${remaining}`
                              : `Return ${remaining}`
                          : isContainerOnly
                            ? lang === "th"
                              ? "เลือกคืนภาชนะ"
                              : "Select Container"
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

                  {qty > 0 && (
                    <div className="flex flex-wrap items-center gap-2 rounded-md border border-line/70 bg-canvas/60 px-2.5 py-2">
                      <select
                        value={condition}
                        onChange={(e) =>
                          setReturnConditionMap((prev) => ({
                            ...prev,
                            [line.id]: e.target.value as ReturnCondition,
                          }))
                        }
                        className="h-7.5 rounded border border-line bg-surface px-2 text-[11.5px] font-medium text-ink outline-none focus:border-accent"
                      >
                        <option value="good">{lang === "th" ? "สภาพดี (Good)" : "Good"}</option>
                        <option value="damaged">{lang === "th" ? "ชำรุด (Damaged)" : "Damaged"}</option>
                        <option value="lost">{lang === "th" ? "สูญหาย (Lost)" : "Lost"}</option>
                      </select>
                      <Input
                        value={remark}
                        required={condition === "damaged" || condition === "lost"}
                        onChange={(e) =>
                          setReturnRemarkMap((prev) => ({
                            ...prev,
                            [line.id]: e.target.value,
                          }))
                        }
                        placeholder={
                          condition === "damaged"
                            ? lang === "th"
                              ? "ระบุอาการชำรุด * (บังคับ)"
                              : "Damaged remark * (Required)"
                            : condition === "lost"
                              ? lang === "th"
                                ? "ระบุรายละเอียดการสูญหาย * (บังคับ)"
                                : "Lost remark * (Required)"
                              : lang === "th"
                                ? "หมายเหตุรายการ (ไม่บังคับ)"
                                : "Line remark (Optional)"
                        }
                        className={cn(
                          "h-7.5 flex-1 min-w-[160px] text-[11.5px]",
                          (condition === "damaged" || condition === "lost") &&
                            !remark.trim() &&
                            "border-rose-300 focus:border-rose-500",
                        )}
                      />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
        </div>
      </Drawer>
    </div>
  );
}
