import { useMemo } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiClient, BASE_URL, getAuthToken } from "./client.ts";

export interface InventoryCatalogPart {
  id: string;
  partCode: string;
  description: string;
  unit: string;
  unitCost: number;
  unitPrice: number;
  balance: number;
  reserved: number;
  available: number;
  returnPolicy: string;
  isActive: boolean;
}

export type ReturnCondition = "good" | "damaged" | "lost";

export interface InventoryRequisition {
  id: string;
  requestedBy: string;
  requestedByName: string | null;
  borrowerName: string | null;
  note: string | null;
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
  returnerName: string | null;
  actualReturnDate: string | null;
  note: string | null;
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
  condition: ReturnCondition | string;
  remark: string | null;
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
    borrowerName:
      raw.borrowerName || raw.borrower_name
        ? String(raw.borrowerName ?? raw.borrower_name)
        : null,
    note: raw.note ? String(raw.note) : null,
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

const MAX_IMAGE_CACHE_SIZE = 60;
const inventoryImageUrlCache = new Map<string, string>();

export function clearInventoryImageUrlCache(): void {
  for (const url of inventoryImageUrlCache.values()) {
    try {
      window.URL.revokeObjectURL(url);
    } catch {
      // Ignore revoke errors
    }
  }
  inventoryImageUrlCache.clear();
}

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
  if (inventoryImageUrlCache.size >= MAX_IMAGE_CACHE_SIZE) {
    const oldestKey = inventoryImageUrlCache.keys().next().value;
    if (oldestKey !== undefined) {
      const oldestUrl = inventoryImageUrlCache.get(oldestKey);
      if (oldestUrl) {
        try {
          window.URL.revokeObjectURL(oldestUrl);
        } catch {
          // Ignore revoke errors
        }
      }
      inventoryImageUrlCache.delete(oldestKey);
    }
  }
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
    returnerName:
      raw.returnerName || raw.returner_name
        ? String(raw.returnerName ?? raw.returner_name)
        : null,
    actualReturnDate:
      raw.actualReturnDate || raw.actual_return_date
        ? String(raw.actualReturnDate ?? raw.actual_return_date).slice(0, 10)
        : null,
    note: raw.note ? String(raw.note) : null,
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
  const rawCond = String(raw.condition ?? "good").toLowerCase();
  const condition: ReturnCondition | string =
    rawCond === "damaged" || rawCond === "lost" || rawCond === "good" ? rawCond : rawCond || "good";
  return {
    id: String(raw.id ?? ""),
    returnId: String(raw.returnId ?? raw.return_id ?? fallbackReturnId),
    requisitionLineId: String(raw.requisitionLineId ?? raw.requisition_line_id ?? ""),
    quantity: num(raw.quantity),
    condition,
    remark: raw.remark ? String(raw.remark) : null,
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
            unitCost: num(item.unitCost ?? item.unit_cost ?? 0),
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

export async function fetchRequisitionDetail(id: string): Promise<InventoryRequisitionDetail> {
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
}

export function useInventoryRequisitionDetail(id: string | undefined) {
  return useQuery({
    queryKey: ["inventory", "requisitions", "detail", id],
    queryFn: async (): Promise<InventoryRequisitionDetail | null> => {
      if (!id) return null;
      return fetchRequisitionDetail(id);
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
      borrowerName?: string;
      note?: string;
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
        ...(input.borrowerName?.trim() ? { borrowerName: input.borrowerName.trim() } : {}),
        ...(input.note?.trim() ? { note: input.note.trim() } : {}),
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
      return Promise.all([
        qc.invalidateQueries({ queryKey: ["inventory", "requisitions"] }),
        qc.invalidateQueries({ queryKey: ["inventory", "catalog"] }),
      ]);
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
      return Promise.all([
        qc.invalidateQueries({ queryKey: ["inventory", "requisitions"] }),
        qc.invalidateQueries({ queryKey: ["inventory", "catalog"] }),
      ]);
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

export async function fetchReturnDetail(id: string): Promise<InventoryReturnDetail> {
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
}

export function useInventoryReturnDetail(id: string | null | undefined) {
  return useQuery({
    queryKey: ["inventory", "returns", "detail", id],
    queryFn: async (): Promise<InventoryReturnDetail | null> => {
      if (!id) return null;
      return fetchReturnDetail(id);
    },
    enabled: Boolean(id),
  });
}

export function useRequisitionLinesLookup(
  requisitionIds: string[],
  options?: { enabled?: boolean },
) {
  const enabled = options?.enabled ?? true;
  const uniqueIds = useMemo(
    () => Array.from(new Set(requisitionIds.map((id) => id.trim()).filter(Boolean))),
    [requisitionIds],
  );

  const queries = useQueries({
    queries: uniqueIds.map((id) => ({
      queryKey: ["inventory", "requisitions", "detail", id] as const,
      queryFn: () => fetchRequisitionDetail(id),
      enabled,
    })),
  });

  const isLoading = queries.some((q) => q.isLoading);

  const { lineIdSet, lineById, detailById } = useMemo(() => {
    const idSet = new Set<string>();
    const map = new Map<string, InventoryRequisitionLine>();
    const dMap = new Map<string, InventoryRequisitionDetail>();
    for (let i = 0; i < uniqueIds.length; i++) {
      const data = queries[i]?.data;
      if (!data) continue;
      dMap.set(uniqueIds[i], data);
      for (const line of data.lines) {
        const lowerId = line.id.toLowerCase();
        if (!lowerId) continue;
        idSet.add(lowerId);
        map.set(lowerId, line);
      }
    }
    return { lineIdSet: idSet, lineById: map, detailById: dMap };
  }, [uniqueIds, queries]);

  return { lineIdSet, lineById, detailById, isLoading };
}

export function useReturnDetailsLookup(
  returnIds: string[],
  options?: { enabled?: boolean },
) {
  const enabled = options?.enabled ?? true;
  const uniqueIds = useMemo(
    () => Array.from(new Set(returnIds.map((id) => id.trim()).filter(Boolean))),
    [returnIds],
  );

  const queries = useQueries({
    queries: uniqueIds.map((id) => ({
      queryKey: ["inventory", "returns", "detail", id] as const,
      queryFn: () => fetchReturnDetail(id),
      enabled,
    })),
  });

  const isLoading = queries.some((q) => q.isLoading);

  const detailById = useMemo(() => {
    const map = new Map<string, InventoryReturnDetail>();
    for (let i = 0; i < uniqueIds.length; i++) {
      const data = queries[i]?.data;
      if (data) {
        map.set(uniqueIds[i], data);
      }
    }
    return map;
  }, [uniqueIds, queries]);

  return { detailById, isLoading };
}

export function useInventoryReturnLineTotals(
  returns: InventoryReturn[],
  options?: { enabled?: boolean },
) {
  const activeReturns = returns
    .map((r) => ({ ret: r, effStatus: getEffectiveRequestStatus(r) }))
    .filter(({ effStatus }) => effStatus === "approved" || effStatus === "pending");
  const activeKey = activeReturns.map(({ ret, effStatus }) => `${ret.id}:${effStatus}`).join(",");

  return useQuery({
    queryKey: ["inventory", "returns", "line-totals", activeKey],
    queryFn: async (): Promise<Record<string, ReturnLineSummary>> => {
      const totals: Record<string, ReturnLineSummary> = {};
      if (activeReturns.length === 0) return totals;

      const details = await Promise.all(
        activeReturns.map(({ ret }) =>
          apiClient.get<Record<string, unknown>>(`/inventory/returns/${ret.id}`).catch(() => null),
        ),
      );

      for (let i = 0; i < details.length; i++) {
        const res = details[i];
        const status = activeReturns[i].effStatus;
        if (!res) continue;
        const rawLines = Array.isArray(res.lines) ? res.lines : [];
        for (const rawLine of rawLines) {
          if (!rawLine || typeof rawLine !== "object") continue;
          const line = normalizeReturnLine(rawLine as Record<string, unknown>, activeReturns[i].ret.id);
          const key = line.requisitionLineId.toLowerCase();
          if (!key) continue;
          if (!totals[key]) {
            totals[key] = { approved: 0, pending: 0 };
          }
          if (status === "approved") {
            totals[key].approved = Math.round((totals[key].approved + line.quantity) * 1000) / 1000;
          } else if (status === "pending") {
            totals[key].pending = Math.round((totals[key].pending + line.quantity) * 1000) / 1000;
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
      lines: {
        requisitionLineId: string;
        quantity: number;
        condition?: ReturnCondition;
        remark?: string;
      }[];
      evidenceImagePath?: string;
      returnerName?: string;
      actualReturnDate?: string;
      note?: string;
    }) => {
      if (!input.lines || input.lines.length === 0) {
        throw new Error("กรุณาเลือกรายการอะไหล่ที่ต้องการคืนอย่างน้อย 1 รายการ");
      }
      const cleanLines = input.lines.map((l) => {
        if (!Number.isFinite(l.quantity) || l.quantity < 0.001) {
          throw new Error("จำนวนส่งคืนต้องมากกว่าหรือเท่ากับ 0.001");
        }
        const condition: ReturnCondition = l.condition ?? "good";
        const trimmedRemark = l.remark?.trim();
        if (condition === "damaged" && !trimmedRemark) {
          throw new Error("กรุณาระบุหมายเหตุอาการชำรุดสำหรับรายการที่เลือกสถานะ 'ชำรุด'");
        }
        if (condition === "lost" && !trimmedRemark) {
          throw new Error("กรุณาระบุหมายเหตุการสูญหายสำหรับรายการที่เลือกสถานะ 'สูญหาย'");
        }
        return {
          requisitionLineId: l.requisitionLineId,
          quantity: l.quantity,
          condition,
          ...(trimmedRemark ? { remark: trimmedRemark } : {}),
        };
      });

      const cleanDate = input.actualReturnDate?.trim().slice(0, 10);
      if (cleanDate && !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
        throw new Error("รูปแบบวันที่คืนจริงต้องเป็น YYYY-MM-DD");
      }

      return apiClient.post<unknown>("/inventory/returns", {
        lines: cleanLines,
        ...(input.evidenceImagePath ? { evidenceImagePath: input.evidenceImagePath } : {}),
        ...(input.returnerName?.trim() ? { returnerName: input.returnerName.trim() } : {}),
        ...(cleanDate ? { actualReturnDate: cleanDate } : {}),
        ...(input.note?.trim() ? { note: input.note.trim() } : {}),
      });
    },
    onSuccess: () => {
      return Promise.all([
        qc.invalidateQueries({ queryKey: ["inventory", "returns"] }),
        qc.invalidateQueries({ queryKey: ["inventory", "requisitions"] }),
        qc.invalidateQueries({ queryKey: ["inventory", "catalog"] }),
      ]);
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
      return Promise.all([
        qc.invalidateQueries({ queryKey: ["inventory", "returns"] }),
        qc.invalidateQueries({ queryKey: ["inventory", "requisitions"] }),
        qc.invalidateQueries({ queryKey: ["inventory", "catalog"] }),
      ]);
    },
  });
}

export function extractWorkOrderNumberFromNote(note: string | null | undefined): string | null {
  if (!note) return null;
  const match = /\b(WO-\d+)\b/i.exec(note);
  return match ? match[1].toUpperCase() : null;
}

export function matchesWorkOrderNote(
  note: string | null | undefined,
  workOrderNumber: string | null | undefined,
): boolean {
  const normalized = workOrderNumber?.trim().toUpperCase();
  if (!normalized) return false;
  return extractWorkOrderNumberFromNote(note) === normalized;
}

export function ensureWorkOrderNoteTag(
  note: string | null | undefined,
  workOrderNumber: string | null | undefined,
): string | undefined {
  const trimmedNote = note?.trim() ?? "";
  const normalizedWo = workOrderNumber?.trim().toUpperCase();
  if (!normalizedWo) {
    return trimmedNote || undefined;
  }
  if (matchesWorkOrderNote(trimmedNote, normalizedWo)) {
    return trimmedNote || undefined;
  }
  return trimmedNote ? `${normalizedWo} · ${trimmedNote}` : normalizedWo;
}

/**
 * Computes net approved requisition parts cost (at catalog unitCost, falling back to snapshot price)
 * grouped by uppercase Work Order number (e.g. "WO-000018") matched from requisition `note`.
 */
export function useApprovedRequisitionCostByWorkOrder(
  workOrderNumbers: string[],
  options?: { enabled?: boolean },
): Record<string, number> {
  const enabled = options?.enabled ?? true;
  const woNumberSet = useMemo(() => {
    const set = new Set<string>();
    for (const numStr of workOrderNumbers) {
      const trimmed = numStr.trim().toUpperCase();
      if (trimmed) set.add(trimmed);
    }
    return set;
  }, [workOrderNumbers]);

  const { data: catalog = [] } = useInventoryCatalog({ enabled: enabled && woNumberSet.size > 0 });
  const { data: requisitions = [] } = useInventoryRequisitions({ enabled: enabled && woNumberSet.size > 0 });
  const { data: returns = [] } = useInventoryReturns({ enabled: enabled && woNumberSet.size > 0 });
  const { data: returnTotals = {} } = useInventoryReturnLineTotals(returns, {
    enabled: enabled && woNumberSet.size > 0,
  });

  const matchedReqs = useMemo(() => {
    if (woNumberSet.size === 0) return [] as Array<{ id: string; woNumber: string }>;
    const list: Array<{ id: string; woNumber: string }> = [];
    for (const req of requisitions) {
      if (req.status.toLowerCase() !== "approved") continue;
      const woNumber = extractWorkOrderNumberFromNote(req.note);
      if (woNumber && woNumberSet.has(woNumber)) {
        list.push({ id: req.id, woNumber });
      }
    }
    return list;
  }, [requisitions, woNumberSet]);

  const catalogById = useMemo(() => {
    const map = new Map<string, InventoryCatalogPart>();
    for (const part of catalog) map.set(part.id.toLowerCase(), part);
    return map;
  }, [catalog]);

  const reqIdsKey = matchedReqs.map((r) => r.id).sort().join(",");

  const { data: detailsById = {} } = useQuery({
    queryKey: ["inventory", "requisitions", "cost-details", reqIdsKey],
    queryFn: async (): Promise<Record<string, InventoryRequisitionLine[]>> => {
      const responses = await Promise.all(
        matchedReqs.map((r) =>
          apiClient.get<Record<string, unknown>>(`/inventory/requisitions/${r.id}`).catch(() => null),
        ),
      );
      const map: Record<string, InventoryRequisitionLine[]> = {};
      for (let i = 0; i < matchedReqs.length; i++) {
        const res = responses[i];
        if (!res) continue;
        const rawLines = Array.isArray(res.lines) ? res.lines : [];
        map[matchedReqs[i].id] = rawLines
          .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === "object"))
          .map((l) => ({
            id: String(l.id ?? ""),
            requisitionId: String(l.requisitionId ?? l.requisition_id ?? matchedReqs[i].id),
            partId: String(l.partId ?? l.part_id ?? ""),
            quantity: num(l.quantity),
            unitPriceSnapshot: num(l.unitPriceSnapshot ?? l.unit_price_snapshot),
          }));
      }
      return map;
    },
    enabled: enabled && matchedReqs.length > 0,
  });

  return useMemo(() => {
    const costByWo: Record<string, number> = {};
    for (const req of matchedReqs) {
      const lines = detailsById[req.id];
      if (!lines) continue;
      let reqTotal = 0;
      for (const line of lines) {
        const approvedReturned = returnTotals[line.id.toLowerCase()]?.approved ?? 0;
        const netQty = Math.max(0, line.quantity - approvedReturned);
        if (netQty <= 0) continue;
        const part = catalogById.get(line.partId.toLowerCase());
        const unitCost = part && part.unitCost > 0 ? part.unitCost : line.unitPriceSnapshot;
        reqTotal += netQty * unitCost;
      }
      if (reqTotal > 0) {
        costByWo[req.woNumber] = Math.round(((costByWo[req.woNumber] ?? 0) + reqTotal) * 100) / 100;
      }
    }
    return costByWo;
  }, [matchedReqs, detailsById, returnTotals, catalogById]);
}
