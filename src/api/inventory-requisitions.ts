import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiClient, BASE_URL, getAuthToken } from "./client.ts";

export interface InventoryCatalogPart {
  id: string;
  partCode: string;
  description: string;
  unit: string;
  unitPrice: number;
  balance: number;
  reserved: number;
  available: number;
  returnPolicy: string;
  isActive: boolean;
}

export interface InventoryRequisition {
  id: string;
  requestedBy: string;
  requestedByName: string | null;
  status: "pending" | "approved" | "rejected" | "expired" | string;
  expectedReturnDate: string | null;
  evidenceImagePath: string | null;
  createdAt: string;
  expiresAt: string | null;
  reviewedBy: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
}

export interface InventoryRequisitionLine {
  id: string;
  requisitionId: string;
  partId: string;
  quantity: number;
  unitPriceSnapshot: number;
}

export interface InventoryRequisitionDetail extends InventoryRequisition {
  lines: InventoryRequisitionLine[];
}

export interface InventoryReturn {
  id: string;
  returnedBy: string;
  returnedByName: string | null;
  status: "pending" | "approved" | "rejected" | "expired" | string;
  evidenceImagePath: string | null;
  createdAt: string;
  expiresAt: string | null;
  reviewedBy: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
}

export interface InventoryReturnLine {
  id: string;
  returnId: string;
  requisitionLineId: string;
  quantity: number;
}

export interface InventoryReturnDetail extends InventoryReturn {
  lines: InventoryReturnLine[];
}

export interface ReturnLineSummary {
  approved: number;
  pending: number;
}

function unwrapArray(res: unknown): Record<string, unknown>[] {
  if (Array.isArray(res)) {
    return res.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"));
  }
  if (res && typeof res === "object") {
    const body = res as Record<string, unknown>;
    const inner = body.data ?? body.items ?? body.value ?? body.requisitions ?? [];
    if (Array.isArray(inner)) {
      return inner.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"));
    }
  }
  return [];
}

function num(val: unknown): number {
  const n = Number(val ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function normalizeRequisition(raw: Record<string, unknown>): InventoryRequisition {
  return {
    id: String(raw.id ?? ""),
    requestedBy: String(raw.requestedBy ?? raw.requested_by ?? ""),
    requestedByName:
      raw.requestedByName || raw.requested_by_name
        ? String(raw.requestedByName ?? raw.requested_by_name)
        : null,
    status: String(raw.status ?? "pending").toLowerCase(),
    expectedReturnDate:
      raw.expectedReturnDate || raw.expected_return_date
        ? String(raw.expectedReturnDate ?? raw.expected_return_date)
        : null,
    evidenceImagePath:
      raw.evidenceImagePath || raw.evidence_image_path
        ? String(raw.evidenceImagePath ?? raw.evidence_image_path)
        : null,
    createdAt: String(raw.createdAt ?? raw.created_at ?? ""),
    expiresAt: raw.expiresAt || raw.expires_at ? String(raw.expiresAt ?? raw.expires_at) : null,
    reviewedBy: raw.reviewedBy || raw.reviewed_by ? String(raw.reviewedBy ?? raw.reviewed_by) : null,
    reviewedByName:
      raw.reviewedByName || raw.reviewed_by_name
        ? String(raw.reviewedByName ?? raw.reviewed_by_name)
        : null,
    reviewedAt: raw.reviewedAt || raw.reviewed_at ? String(raw.reviewedAt ?? raw.reviewed_at) : null,
  };
}

const REQUEST_EXPIRY_MS = 24 * 60 * 60 * 1000;

export function isInventoryRequestExpired(rec: {
  status: string;
  expiresAt?: string | null;
  createdAt?: string | null;
}): boolean {
  const status = rec.status.toLowerCase();
  if (status === "expired") return true;
  if (status !== "pending") return false;
  if (rec.expiresAt) {
    const expMs = new Date(rec.expiresAt).getTime();
    if (!Number.isNaN(expMs)) return Date.now() >= expMs;
  }
  if (rec.createdAt) {
    const createdMs = new Date(rec.createdAt).getTime();
    if (!Number.isNaN(createdMs)) return Date.now() - createdMs >= REQUEST_EXPIRY_MS;
  }
  return false;
}

export function getEffectiveRequestStatus(rec: {
  status: string;
  expiresAt?: string | null;
  createdAt?: string | null;
}): string {
  return isInventoryRequestExpired(rec) ? "expired" : rec.status.toLowerCase();
}

const inventoryImageUrlCache = new Map<string, string>();

export async function uploadInventoryImage(file: File): Promise<{ storageKey: string }> {
  if (!file.type.startsWith("image/")) {
    throw new Error("กรุณาเลือกไฟล์รูปภาพเท่านั้น");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("ขนาดไฟล์รูปภาพต้องไม่เกิน 10 MB");
  }

  const token = getAuthToken();
  const formData = new FormData();
  formData.append("file", file);

  const headers = new Headers();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${BASE_URL}/inventory/uploads`, {
    method: "POST",
    headers,
    body: formData,
  });

  if (!response.ok) {
    let message = `Upload failed (${response.status})`;
    try {
      const err = (await response.json()) as { message?: string | string[] };
      if (err?.message) {
        message = Array.isArray(err.message) ? err.message.join(", ") : String(err.message);
      }
    } catch {
      // Ignore non-JSON error responses
    }
    throw new ApiError(response.status, message, "Upload Error");
  }

  const data = (await response.json()) as { storageKey?: string };
  if (!data?.storageKey) {
    throw new Error("ไม่พบ storageKey จากการอัปโหลดรูปภาพ");
  }
  return { storageKey: data.storageKey };
}

export async function fetchInventoryImageUrl(storageKey: string): Promise<string> {
  if (!storageKey) return "";
  if (/^https?:\/\//i.test(storageKey)) {
    if (storageKey.startsWith("https://api.cirrusmarine.site/")) return storageKey;
    throw new Error("Untrusted image URL origin");
  }

  const cleanKey = storageKey.replace(/^\/+/, "");
  if (cleanKey.includes("..") || !cleanKey.startsWith("inventory/")) {
    throw new Error("Invalid inventory image key");
  }

  const cached = inventoryImageUrlCache.get(cleanKey);
  if (cached) return cached;

  const token = getAuthToken();
  const headers = new Headers();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${BASE_URL}/inventory/uploads/${cleanKey}`, { headers });
  if (!response.ok) {
    throw new ApiError(response.status, `Failed to load image (${response.status})`, "Image Load Error");
  }
  const blob = await response.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  inventoryImageUrlCache.set(cleanKey, objectUrl);
  return objectUrl;
}

function normalizeReturn(raw: Record<string, unknown>): InventoryReturn {
  return {
    id: String(raw.id ?? ""),
    returnedBy: String(raw.returnedBy ?? raw.returned_by ?? ""),
    returnedByName:
      raw.returnedByName || raw.returned_by_name
        ? String(raw.returnedByName ?? raw.returned_by_name)
        : null,
    status: String(raw.status ?? "pending").toLowerCase(),
    evidenceImagePath:
      raw.evidenceImagePath || raw.evidence_image_path
        ? String(raw.evidenceImagePath ?? raw.evidence_image_path)
        : null,
    createdAt: String(raw.createdAt ?? raw.created_at ?? ""),
    expiresAt: raw.expiresAt || raw.expires_at ? String(raw.expiresAt ?? raw.expires_at) : null,
    reviewedBy: raw.reviewedBy || raw.reviewed_by ? String(raw.reviewedBy ?? raw.reviewed_by) : null,
    reviewedByName:
      raw.reviewedByName || raw.reviewed_by_name
        ? String(raw.reviewedByName ?? raw.reviewed_by_name)
        : null,
    reviewedAt: raw.reviewedAt || raw.reviewed_at ? String(raw.reviewedAt ?? raw.reviewed_at) : null,
  };
}

function normalizeReturnLine(raw: Record<string, unknown>, fallbackReturnId: string): InventoryReturnLine {
  return {
    id: String(raw.id ?? ""),
    returnId: String(raw.returnId ?? raw.return_id ?? fallbackReturnId),
    requisitionLineId: String(raw.requisitionLineId ?? raw.requisition_line_id ?? ""),
    quantity: num(raw.quantity),
  };
}

export function useInventoryCatalog(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ["inventory", "catalog"],
    queryFn: async (): Promise<InventoryCatalogPart[]> => {
      const [itemsRes, balancesRes] = await Promise.all([
        apiClient.get<unknown>("/inventory/items").catch(() => []),
        apiClient.get<unknown>("/inventory/stock-balances").catch(() => []),
      ]);

      const items = unwrapArray(itemsRes);
      const balances = unwrapArray(balancesRes);
      const balMap = new Map<string, Record<string, unknown>>();
      for (const b of balances) {
        const pid = String(b.partId ?? b.part_id ?? b.itemId ?? b.id ?? "").trim();
        if (pid) balMap.set(pid.toLowerCase(), b);
      }

      return items
        .map((item): InventoryCatalogPart | null => {
          const id = String(item.id ?? "").trim();
          if (!id) return null;
          const bal = balMap.get(id.toLowerCase());
          const unitObj =
            item.unit && typeof item.unit === "object"
              ? (item.unit as Record<string, unknown>)
              : null;
          const unitName = String(
            unitObj?.abbreviation ?? unitObj?.name ?? item.unitName ?? item.unit ?? "pcs",
          );
          const balance = bal ? num(bal.balance ?? bal.onHand ?? bal.quantity) : 0;
          const reserved = bal ? num(bal.reserved) : 0;
          const available = bal
            ? num(bal.available ?? Math.max(0, balance - reserved))
            : 0;

          return {
            id,
            partCode: String(item.partCode ?? item.part_code ?? item.stockCode ?? item.partNo ?? ""),
            description: String(item.description ?? item.partName ?? item.name ?? id),
            unit: unitName,
            unitPrice: num(item.unitPrice ?? item.unit_price ?? item.unitSellPrice ?? 0),
            balance,
            reserved,
            available,
            returnPolicy: String(item.returnPolicy ?? item.return_policy ?? "none"),
            isActive: item.isActive !== false && item.is_active !== false,
          };
        })
        .filter((x): x is InventoryCatalogPart => x !== null)
        .sort((a, b) => a.description.localeCompare(b.description));
    },
    enabled: options?.enabled ?? true,
  });
}

export function useInventoryRequisitions(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ["inventory", "requisitions"],
    queryFn: async (): Promise<InventoryRequisition[]> => {
      try {
        const res = await apiClient.get<unknown>("/inventory/requisitions");
        return unwrapArray(res)
          .map(normalizeRequisition)
          .filter((r) => Boolean(r.id));
      } catch (err) {
        if (err instanceof ApiError && (err.statusCode === 403 || err.statusCode === 404)) {
          return [];
        }
        throw err;
      }
    },
    enabled: options?.enabled ?? true,
  });
}

export function useInventoryRequisitionDetail(id: string | undefined) {
  return useQuery({
    queryKey: ["inventory", "requisitions", "detail", id],
    queryFn: async (): Promise<InventoryRequisitionDetail | null> => {
      if (!id) return null;
      const res = await apiClient.get<Record<string, unknown>>(`/inventory/requisitions/${id}`);
      const reqObj =
        res.requisition && typeof res.requisition === "object"
          ? (res.requisition as Record<string, unknown>)
          : res;
      const base = normalizeRequisition(reqObj);
      const rawLines = Array.isArray(res.lines) ? res.lines : [];
      const lines: InventoryRequisitionLine[] = rawLines
        .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === "object"))
        .map((l) => ({
          id: String(l.id ?? ""),
          requisitionId: String(l.requisitionId ?? l.requisition_id ?? base.id),
          partId: String(l.partId ?? l.part_id ?? ""),
          quantity: num(l.quantity),
          unitPriceSnapshot: num(l.unitPriceSnapshot ?? l.unit_price_snapshot),
        }));
      return { ...base, lines };
    },
    enabled: Boolean(id),
  });
}

export function useCreateInventoryRequisition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      lines: { partId: string; quantity: number }[];
      expectedReturnDate?: string;
      evidenceImagePath?: string;
    }) => {
      if (!input.lines || input.lines.length === 0) {
        throw new Error("กรุณาเลือกอะไหล่อย่างน้อย 1 รายการ");
      }
      for (const l of input.lines) {
        if (!Number.isFinite(l.quantity) || l.quantity < 0.001) {
          throw new Error("จำนวนขอเบิกต้องมากกว่าหรือเท่ากับ 0.001");
        }
      }
      const basePayload = {
        lines: input.lines,
        ...(input.evidenceImagePath ? { evidenceImagePath: input.evidenceImagePath } : {}),
      };
      if (!input.expectedReturnDate) {
        return apiClient.post<unknown>("/inventory/requisitions", basePayload);
      }
      try {
        return await apiClient.post<unknown>("/inventory/requisitions", {
          ...basePayload,
          expectedReturnDate: input.expectedReturnDate,
        });
      } catch (err) {
        if (err instanceof ApiError && err.statusCode === 400 && /expectedReturnDate/i.test(err.message)) {
          return apiClient.post<unknown>("/inventory/requisitions", basePayload);
        }
        throw err;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["inventory", "requisitions"] });
      qc.invalidateQueries({ queryKey: ["inventory", "catalog"] });
    },
  });
}

export function useCancelInventoryRequisition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      return apiClient.post<unknown>(`/inventory/requisitions/${id}/reject`, {});
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["inventory", "requisitions"] });
      qc.invalidateQueries({ queryKey: ["inventory", "catalog"] });
    },
  });
}

export function useInventoryReturns(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ["inventory", "returns"],
    queryFn: async (): Promise<InventoryReturn[]> => {
      try {
        const res = await apiClient.get<unknown>("/inventory/returns");
        return unwrapArray(res)
          .map(normalizeReturn)
          .filter((r) => Boolean(r.id));
      } catch (err) {
        if (err instanceof ApiError && (err.statusCode === 403 || err.statusCode === 404 || err.statusCode === 405)) {
          return [];
        }
        throw err;
      }
    },
    enabled: options?.enabled ?? true,
  });
}

export function useInventoryReturnDetail(id: string | null | undefined) {
  return useQuery({
    queryKey: ["inventory", "returns", "detail", id],
    queryFn: async (): Promise<InventoryReturnDetail | null> => {
      if (!id) return null;
      const res = await apiClient.get<Record<string, unknown>>(`/inventory/returns/${id}`);
      const retObj =
        res.return && typeof res.return === "object"
          ? (res.return as Record<string, unknown>)
          : res;
      const base = normalizeReturn(retObj);
      const rawLines = Array.isArray(res.lines) ? res.lines : [];
      const lines = rawLines
        .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === "object"))
        .map((l) => normalizeReturnLine(l, base.id));
      return { ...base, lines };
    },
    enabled: Boolean(id),
  });
}

export function useInventoryReturnLineTotals(
  returns: InventoryReturn[],
  options?: { enabled?: boolean },
) {
  const activeReturns = returns.filter(
    (r) => r.status === "approved" || r.status === "pending",
  );
  const activeKey = activeReturns.map((r) => `${r.id}:${r.status}`).join(",");

  return useQuery({
    queryKey: ["inventory", "returns", "line-totals", activeKey],
    queryFn: async (): Promise<Record<string, ReturnLineSummary>> => {
      const totals: Record<string, ReturnLineSummary> = {};
      if (activeReturns.length === 0) return totals;

      const details = await Promise.all(
        activeReturns.map((r) =>
          apiClient.get<Record<string, unknown>>(`/inventory/returns/${r.id}`).catch(() => null),
        ),
      );

      for (let i = 0; i < details.length; i++) {
        const res = details[i];
        const status = activeReturns[i].status;
        if (!res) continue;
        const rawLines = Array.isArray(res.lines) ? res.lines : [];
        for (const rawLine of rawLines) {
          if (!rawLine || typeof rawLine !== "object") continue;
          const line = normalizeReturnLine(rawLine as Record<string, unknown>, activeReturns[i].id);
          const key = line.requisitionLineId.toLowerCase();
          if (!key) continue;
          if (!totals[key]) {
            totals[key] = { approved: 0, pending: 0 };
          }
          if (status === "approved") {
            totals[key].approved += line.quantity;
          } else if (status === "pending") {
            totals[key].pending += line.quantity;
          }
        }
      }
      return totals;
    },
    enabled: (options?.enabled ?? true) && activeReturns.length > 0,
  });
}

export function useCreateInventoryReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      lines: { requisitionLineId: string; quantity: number }[];
      evidenceImagePath?: string;
    }) => {
      if (!input.lines || input.lines.length === 0) {
        throw new Error("กรุณาเลือกรายการอะไหล่ที่ต้องการคืนอย่างน้อย 1 รายการ");
      }
      for (const l of input.lines) {
        if (!Number.isFinite(l.quantity) || l.quantity < 0.001) {
          throw new Error("จำนวนส่งคืนต้องมากกว่าหรือเท่ากับ 0.001");
        }
      }
      return apiClient.post<unknown>("/inventory/returns", input);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["inventory", "returns"] });
      qc.invalidateQueries({ queryKey: ["inventory", "requisitions"] });
      qc.invalidateQueries({ queryKey: ["inventory", "catalog"] });
    },
  });
}

export function useCancelInventoryReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (returnId: string) => {
      return apiClient.post<unknown>(`/inventory/returns/${returnId}/reject`, {});
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["inventory", "returns"] });
      qc.invalidateQueries({ queryKey: ["inventory", "requisitions"] });
      qc.invalidateQueries({ queryKey: ["inventory", "catalog"] });
    },
  });
}
