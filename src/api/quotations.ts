import { useQuery } from "@tanstack/react-query";
import { ApiError, apiClient } from "./client.ts";

export interface VesselQuotation {
  id: string;
  number: string;
  status: string;
  issueDate: string;
  validUntil: string | null;
  subtotal: number;
  total: number;
  currency: string;
  clientId: string | null;
  customerName: string | null;
  customerCompany: string | null;
  projectId: string | null;
  projectName: string | null;
  vesselId: string | null;
  vesselName: string | null;
  description: string | null;
  createdByName: string | null;
}

function normalizeQuotations(response: unknown): VesselQuotation[] {
  let rawList: unknown = response;
  if (response && typeof response === "object" && !Array.isArray(response)) {
    const body = response as Record<string, unknown>;
    rawList = body.data ?? body.items ?? body.quotations ?? [];
  }
  if (!Array.isArray(rawList)) return [];

  const result: VesselQuotation[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const id = String(raw.id ?? "").trim();
    if (!id) continue;

    const subtotal = Number(raw.subtotal ?? 0);
    const totalRaw = raw.total ?? raw.subtotal ?? 0;
    const total = Number(totalRaw);

    result.push({
      id,
      number: String(raw.number ?? "QT-—"),
      status: String(raw.status ?? "draft").toLowerCase(),
      issueDate: String(raw.issueDate ?? raw.issue_date ?? "").slice(0, 10),
      validUntil: raw.validUntil || raw.valid_until ? String(raw.validUntil ?? raw.valid_until).slice(0, 10) : null,
      subtotal: Number.isFinite(subtotal) ? subtotal : 0,
      total: Number.isFinite(total) ? total : 0,
      currency: String(raw.currency ?? "THB").trim() || "THB",
      clientId: (raw.clientId ?? raw.client_id ?? null) as string | null,
      customerName: raw.customerName ? String(raw.customerName) : null,
      customerCompany: raw.customerCompany ? String(raw.customerCompany) : null,
      projectId: (raw.projectId ?? raw.project_id ?? null) as string | null,
      projectName: raw.projectName ? String(raw.projectName) : null,
      vesselId: (raw.vesselId ?? raw.vessel_id ?? null) as string | null,
      vesselName: raw.vesselName ? String(raw.vesselName) : null,
      description: raw.description ? String(raw.description) : null,
      createdByName: raw.created_by_name ? String(raw.created_by_name) : null,
    });
  }
  return result;
}

export function useVesselQuotations(
  vesselId: string | undefined,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: ["sales", "quotations", "vessel", vesselId],
    queryFn: async () => {
      if (!vesselId) return [];
      try {
        const res = await apiClient.get<unknown>("/sales/quotations");
        return normalizeQuotations(res).filter(
          (q) => q.vesselId && q.vesselId.toLowerCase() === vesselId.toLowerCase(),
        );
      } catch (err) {
        if (err instanceof ApiError && (err.statusCode === 403 || err.statusCode === 404)) {
          return [];
        }
        throw err;
      }
    },
    enabled: Boolean(vesselId) && (options?.enabled ?? true),
  });
}

export interface QuotationLineItem {
  id: string;
  description: string;
  quantity: number;
  unit: string | null;
  unitPrice: number;
  total: number;
  partCode: string | null;
  lineType?: string | null;
}

export interface QuotationDetail {
  id: string;
  number: string;
  status: string;
  issueDate: string;
  validUntil: string | null;
  currency: string;
  subtotal: number;
  partsSubtotal?: number;
  shippingTotal?: number;
  importTaxTotal?: number;
  ctlTotal?: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
  description: string | null;
  notes: string | null;
  terms: string | null;
  location: string | null;
  customerName: string | null;
  customerCompany: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  projectName: string | null;
  vesselName: string | null;
  lines: QuotationLineItem[];
}

function normalizeQuotationDetail(res: unknown): QuotationDetail | null {
  if (!res || typeof res !== "object") return null;
  const body = res as Record<string, unknown>;
  const q = ((body.quotation && typeof body.quotation === "object" ? body.quotation : body) ??
    {}) as Record<string, unknown>;
  const id = String(q.id ?? "").trim();
  if (!id) return null;

  const customer = (body.customer && typeof body.customer === "object" ? body.customer : {}) as Record<string, unknown>;
  const project = (body.project && typeof body.project === "object" ? body.project : {}) as Record<string, unknown>;
  const vessel = (body.vessel && typeof body.vessel === "object" ? body.vessel : {}) as Record<string, unknown>;

  const rawLines = Array.isArray(body.lines) ? body.lines : [];
  const rawExtParts = Array.isArray(body.externalParts) ? body.externalParts : [];
  const linkedExtIds = new Set(
    rawLines
      .map((row) => {
        if (!row || typeof row !== "object") return null;
        const r = row as Record<string, unknown>;
        return r.external_part_id ?? r.externalPartId ?? null;
      })
      .filter((id): id is string => typeof id === "string" && id.trim().length > 0),
  );
  const unlinkedExtParts = rawExtParts.filter((row) => {
    if (!row || typeof row !== "object") return false;
    const id = (row as Record<string, unknown>).id;
    return typeof id !== "string" || !linkedExtIds.has(id);
  });
  const sourceRows = [...rawLines, ...unlinkedExtParts];

  const lines: QuotationLineItem[] = [];
  for (const row of sourceRows) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const qty = Number(r.quantity ?? r.qty ?? 1);
    const unitPrice = Number(r.unit_price ?? r.unitPrice ?? r.sell_price ?? r.sellPrice ?? 0);
    const lineTotal = Number(r.total ?? r.line_total ?? r.lineTotal ?? qty * unitPrice);
    lines.push({
      id: String(
        r.id ??
          (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `line-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`),
      ),
      description: String(r.description ?? r.name ?? r.part_name ?? r.partName ?? "—"),
      quantity: Number.isFinite(qty) ? qty : 1,
      unit: r.unit ? String(r.unit) : null,
      unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
      total: Number.isFinite(lineTotal) ? lineTotal : 0,
      partCode:
        r.part_no || r.partNo || r.part_code || r.partCode || r.sku
          ? String(r.part_no ?? r.partNo ?? r.part_code ?? r.partCode ?? r.sku)
          : null,
      lineType: r.line_type || r.lineType ? String(r.line_type ?? r.lineType) : null,
    });
  }

  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const rawCustomerName = q.customer_name ?? q.customerName ?? customer.name;

  return {
    id,
    number: String(q.number ?? "QT-—"),
    status: String(q.status ?? "draft").toLowerCase(),
    issueDate: String(q.issue_date ?? q.issueDate ?? "").slice(0, 10),
    validUntil: q.valid_until || q.validUntil ? String(q.valid_until ?? q.validUntil).slice(0, 10) : null,
    currency: String(q.currency ?? "THB").trim() || "THB",
    subtotal: num(q.subtotal),
    partsSubtotal: num(q.parts_subtotal ?? q.partsSubtotal ?? q.subtotal),
    shippingTotal: num(q.shipping_total ?? q.shippingTotal),
    importTaxTotal: num(q.import_tax_total ?? q.importTaxTotal),
    ctlTotal: num(q.ctl_total ?? q.ctlTotal),
    discountAmount: num(q.discount_amount ?? q.discountAmount),
    taxAmount: num(q.tax_amount ?? q.taxAmount),
    total: num(q.total ?? q.subtotal),
    description: q.description ? String(q.description) : null,
    notes: q.notes ? String(q.notes) : null,
    terms: q.terms ? String(q.terms) : null,
    location: q.location ? String(q.location) : null,
    customerName: rawCustomerName ? String(rawCustomerName) : null,
    customerCompany: customer.company_name || customer.companyName ? String(customer.company_name ?? customer.companyName) : null,
    customerEmail: customer.email ? String(customer.email) : null,
    customerPhone: customer.phone ? String(customer.phone) : null,
    projectName: project.name ? String(project.name) : null,
    vesselName: vessel.name ? String(vessel.name) : null,
    lines,
  };
}

export function useQuotationDetail(quotationId: string | undefined) {
  return useQuery({
    queryKey: ["sales", "quotations", "detail", quotationId],
    queryFn: async () => {
      if (!quotationId) return null;
      const res = await apiClient.get<unknown>(`/sales/quotations/${quotationId}`);
      return normalizeQuotationDetail(res);
    },
    enabled: Boolean(quotationId),
  });
}
