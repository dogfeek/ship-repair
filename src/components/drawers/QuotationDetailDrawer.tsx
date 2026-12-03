import { Calendar, FileText, Mail, MapPin, Phone, User } from "lucide-react";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { useQuotationDetail } from "@/api/quotations.ts";
import { useLanguage } from "@/contexts/language.tsx";

function formatMoney(amount: number, currency: string): string {
  const prefix = currency === "THB" ? "฿" : `${currency} `;
  return `${prefix}${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function QuotationDetailDrawer({
  quotationId,
  open,
  onOpenChange,
}: {
  quotationId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { lang } = useLanguage();
  const { data: detail, isLoading, isError } = useQuotationDetail(
    open && quotationId ? quotationId : undefined,
  );

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      width="560px"
      title={detail?.number || (lang === "th" ? "รายละเอียดใบเสนอราคา" : "Quotation Details")}
      subtitle={
        detail
          ? [detail.vesselName, detail.projectName].filter(Boolean).join(" · ") || undefined
          : undefined
      }
    >
      {isLoading ? (
        <div className="space-y-3">
          <div className="h-24 animate-pulse rounded-lg bg-chrome" />
          <div className="h-40 animate-pulse rounded-lg bg-chrome" />
        </div>
      ) : isError || !detail ? (
        <div className="rounded-lg border border-line bg-canvas p-6 text-center text-[13px] text-ink-muted">
          {lang === "th" ? "ไม่สามารถโหลดรายละเอียดใบเสนอราคาได้" : "Could not load quotation details."}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Status + Dates + Location */}
          <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                  detail.status === "approved" || detail.status === "accepted" || detail.status === "converted"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : detail.status === "sent"
                      ? "border-sky-200 bg-sky-50 text-sky-800"
                      : detail.status === "rejected" || detail.status === "expired"
                        ? "border-rose-200 bg-rose-50 text-rose-800"
                        : "border-slate-200 bg-slate-100 text-slate-700"
                }`}
              >
                {detail.status}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[12px] text-ink-muted">
                <Calendar className="h-3.5 w-3.5 text-ink-faint" />
                {detail.issueDate || "—"}
                {detail.validUntil ? ` → ${detail.validUntil}` : ""}
              </span>
            </div>

            {(detail.customerCompany || detail.customerName) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-ink">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <User className="h-3.5 w-3.5 text-accent" />
                  {detail.customerCompany || detail.customerName}
                </span>
                {detail.customerPhone && (
                  <span className="inline-flex items-center gap-1 text-[12px] text-ink-muted">
                    <Phone className="h-3 w-3" />
                    {detail.customerPhone}
                  </span>
                )}
                {detail.customerEmail && (
                  <span className="inline-flex items-center gap-1 text-[12px] text-ink-muted">
                    <Mail className="h-3 w-3" />
                    {detail.customerEmail}
                  </span>
                )}
              </div>
            )}

            {detail.location && (
              <div className="inline-flex items-center gap-1.5 text-[12px] text-ink-muted">
                <MapPin className="h-3.5 w-3.5 text-accent" />
                <span>{detail.location}</span>
              </div>
            )}

            {detail.description && (
              <p className="border-t border-line pt-2 text-[12.5px] text-ink-muted whitespace-pre-wrap">
                {detail.description}
              </p>
            )}
          </div>

          {/* Line Items */}
          <div className="rounded-lg border border-line bg-surface overflow-hidden">
            <div className="flex items-center justify-between border-b border-line bg-canvas/60 px-3.5 py-2.5">
              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
                <FileText className="h-3.5 w-3.5 text-accent" />
                {lang === "th" ? "รายการในใบเสนอราคา" : "Quotation Items"}
              </span>
              <span className="font-mono text-[11px] text-ink-muted">
                {detail.lines.length} {lang === "th" ? "รายการ" : "items"}
              </span>
            </div>

            {detail.lines.length === 0 ? (
              <p className="p-4 text-center text-[12.5px] text-ink-faint">
                {lang === "th" ? "ไม่มีรายการย่อยในใบเสนอราคานี้" : "No line items in this quotation."}
              </p>
            ) : (
              <div className="divide-y divide-line">
                {detail.lines.map((line, idx) => (
                  <div key={line.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-[12.5px]">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-ink">
                        <span className="mr-1.5 font-mono text-[11px] text-ink-faint">{idx + 1}.</span>
                        {line.description}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-ink-faint">
                        {line.partCode ? `${line.partCode} · ` : ""}
                        {line.quantity} {line.unit || ""} × {formatMoney(line.unitPrice, detail.currency)}
                      </div>
                    </div>
                    <div className="shrink-0 font-mono font-semibold text-ink">
                      {formatMoney(line.total, detail.currency)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Financial Summary */}
          <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-1.5 text-[12.5px]">
            <div className="flex justify-between text-ink-muted">
              <span>{lang === "th" ? "รวมเป็นเงิน (Subtotal)" : "Subtotal"}</span>
              <span className="font-mono">{formatMoney(detail.subtotal, detail.currency)}</span>
            </div>
            {detail.discountAmount > 0 && (
              <div className="flex justify-between text-rose-700">
                <span>{lang === "th" ? "ส่วนลด (Discount)" : "Discount"}</span>
                <span className="font-mono">-{formatMoney(detail.discountAmount, detail.currency)}</span>
              </div>
            )}
            {detail.taxAmount > 0 && (
              <div className="flex justify-between text-ink-muted">
                <span>{lang === "th" ? "ภาษี (Tax/VAT)" : "Tax / VAT"}</span>
                <span className="font-mono">{formatMoney(detail.taxAmount, detail.currency)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-line pt-2 text-[14px] font-bold text-ink">
              <span>{lang === "th" ? "ยอดรวมสุทธิ (Total)" : "Grand Total"}</span>
              <span className="font-mono text-accent">{formatMoney(detail.total, detail.currency)}</span>
            </div>
          </div>

          {/* Notes & Terms */}
          {(detail.notes || detail.terms) && (
            <div className="space-y-2 rounded-lg border border-line bg-surface p-3.5 text-[12px] text-ink-muted">
              {detail.notes && (
                <div>
                  <span className="font-semibold text-ink">{lang === "th" ? "หมายเหตุ:" : "Notes:"}</span>{" "}
                  <span className="whitespace-pre-wrap">{detail.notes}</span>
                </div>
              )}
              {detail.terms && (
                <div>
                  <span className="font-semibold text-ink">{lang === "th" ? "เงื่อนไข:" : "Terms:"}</span>{" "}
                  <span className="whitespace-pre-wrap">{detail.terms}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}
