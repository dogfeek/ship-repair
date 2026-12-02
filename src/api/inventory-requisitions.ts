import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiClient } from "./client.ts";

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
}

export interface InventoryRequisition {
  id: string;
  requestedBy: string;
  requestedByName: string | null;
  status: "pending" | "approved" | "rejected" | "expired" | string;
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
    mutationFn: async (input: { lines: { partId: string; quantity: number }[] }) => {
      return apiClient.post<unknown>("/inventory/requisitions", {
        lines: input.lines,
      });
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
