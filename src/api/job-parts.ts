// Maps to operations.job_parts in ems-backend / database schema
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, ApiError } from "./client.ts";
import { useCurrentUser } from "@/contexts/current-user.tsx";

export const JOB_PART_STATUSES = [
  "planned",
  "requested",
  "issued",
  "used",
  "returned",
  "cancelled",
] as const;
export type JobPartStatus = (typeof JOB_PART_STATUSES)[number];

export const JOB_PART_UNITS = [
  { value: "ชิ้น", th: "ชิ้น", en: "Pcs" },
  { value: "ชุด", th: "ชุด", en: "Set" },
  { value: "ลิตร", th: "ลิตร", en: "Liters" },
  { value: "เมตร", th: "เมตร", en: "Meters" },
  { value: "กิโลกรัม", th: "กิโลกรัม", en: "Kg" },
  { value: "ถัง", th: "ถัง / แกลลอน", en: "Drum / Gal" },
  { value: "ม้วน", th: "ม้วน", en: "Roll" },
  { value: "กล่อง", th: "กล่อง", en: "Box" },
] as const;

export const JOB_PART_SOURCES = [
  { value: "additional", th: "เบิกเพิ่มเติม (Additional)", en: "Additional Requisition" },
  { value: "planned", th: "ตามแผนงานซ่อม (Planned)", en: "Planned Material" },
] as const;
export type JobPartSource = (typeof JOB_PART_SOURCES)[number]["value"];

export function normalizeJobPartSource(rawSource?: string | null): JobPartSource {
  return rawSource === "planned" ? "planned" : "additional";
}

export type WarehouseCatalogItem = {
  id: string;
  partNo: string;
  partNameTh: string;
  partNameEn: string;
  categoryTh: string;
  categoryEn: string;
  unit: string;
  unitCost: number;
  unitSellPrice: number;
  source: string;
  inStock: number;
};

export const WAREHOUSE_CATALOG_ITEMS: WarehouseCatalogItem[] = [
  {
    id: "wh-seal-skf450",
    partNo: "SEAL-SKF-450",
    partNameTh: "ชุดซีลเพลาใบจักร (Propeller Shaft Seal Kit)",
    partNameEn: "Propeller Shaft Seal Kit",
    categoryTh: "ระบบขับเคลื่อน & หางเสือ",
    categoryEn: "Propulsion & Steering",
    unit: "ชุด",
    unitCost: 18500,
    unitSellPrice: 23125,
    source: "คลังสินค้าหลัก",
    inStock: 4,
  },
  {
    id: "wh-flt-cat1r",
    partNo: "FLT-CAT-1R0716",
    partNameTh: "ไส้กรองน้ำมันเครื่องเรือ CAT (Marine Oil Filter)",
    partNameEn: "Marine Oil Filter (Caterpillar)",
    categoryTh: "เครื่องยนต์ใหญ่",
    categoryEn: "Main Engine",
    unit: "ชิ้น",
    unitCost: 2400,
    unitSellPrice: 3000,
    source: "คลังสินค้าหลัก",
    inStock: 18,
  },
  {
    id: "wh-flt-yanfuel",
    partNo: "FLT-YAN-FUEL",
    partNameTh: "ไส้กรองน้ำมันเชื้อเพลิง Yanmar (Fuel Oil Filter)",
    partNameEn: "Fuel Oil Filter (Yanmar)",
    categoryTh: "เครื่องกำเนิดไฟฟ้า & ปั๊ม",
    categoryEn: "Generator & Auxiliary",
    unit: "ชิ้น",
    unitCost: 1650,
    unitSellPrice: 2060,
    source: "คลังสินค้าหลัก",
    inStock: 12,
  },
  {
    id: "wh-oil-mob15w40",
    partNo: "OIL-MOB-15W40",
    partNameTh: "น้ำมันเครื่องเรือ Mobilgard 15W-40 (ถัง 200L)",
    partNameEn: "Mobilgard 15W-40 Marine Engine Oil",
    categoryTh: "สารหล่อลื่น & เคมีภัณฑ์",
    categoryEn: "Lubricants",
    unit: "ลิตร",
    unitCost: 280,
    unitSellPrice: 350,
    source: "คลังสินค้าหลัก",
    inStock: 350,
  },
  {
    id: "wh-oil-shell68",
    partNo: "OIL-SHL-TELLUS68",
    partNameTh: "น้ำมันไฮดรอลิก Shell Tellus S2 V 68 (ถัง 20 ลิตร)",
    partNameEn: "Shell Tellus S2 V 68 Hydraulic Oil",
    categoryTh: "ระบบไฮดรอลิก & หางเสือ",
    categoryEn: "Hydraulics & Steering",
    unit: "ถัง",
    unitCost: 4200,
    unitSellPrice: 5250,
    source: "คลังสินค้าหลัก",
    inStock: 15,
  },
  {
    id: "wh-gsk-yan6ey",
    partNo: "GSK-YAN-6EY18",
    partNameTh: "ปะเก็นฝาสูบเครื่องกำเนิดไฟฟ้า Yanmar 6EY18",
    partNameEn: "Cylinder Head Gasket (Yanmar 6EY18)",
    categoryTh: "เครื่องกำเนิดไฟฟ้า & ปั๊ม",
    categoryEn: "Generator & Auxiliary",
    unit: "ชิ้น",
    unitCost: 6500,
    unitSellPrice: 8125,
    source: "คลังสินค้าหลัก",
    inStock: 6,
  },
  {
    id: "wh-hse-parker2w",
    partNo: "HSE-PKR-2W-12",
    partNameTh: "สายไฮดรอลิกแรงดันสูง 2 ชั้น Parker (3/4 นิ้ว)",
    partNameEn: "High Pressure Hydraulic Hose 2-Wire (Parker)",
    categoryTh: "ระบบไฮดรอลิก & หางเสือ",
    categoryEn: "Hydraulics & Steering",
    unit: "เมตร",
    unitCost: 1250,
    unitSellPrice: 1560,
    source: "คลังสินค้าหลัก",
    inStock: 45,
  },
  {
    id: "wh-vlv-manexh35",
    partNo: "VLV-MAN-EXH-35",
    partNameTh: "วาล์วไอเสียเครื่องยนต์ใหญ่ MAN B&W 35MC",
    partNameEn: "Exhaust Valve Spindle (MAN B&W 35MC)",
    categoryTh: "เครื่องยนต์ใหญ่",
    categoryEn: "Main Engine",
    unit: "ชิ้น",
    unitCost: 32000,
    unitSellPrice: 40000,
    source: "คลังสินค้าหลัก",
    inStock: 2,
  },
  {
    id: "wh-imp-gdf45",
    partNo: "IMP-GDF-CR45",
    partNameTh: "ใบพัดปั๊มน้ำหล่อเย็นทองเหลืองบรอนซ์ (Bronze Impeller)",
    partNameEn: "Cooling Sea Water Pump Bronze Impeller",
    categoryTh: "ระบบทำความเย็น & ปั๊ม",
    categoryEn: "Cooling & Pumps",
    unit: "ชิ้น",
    unitCost: 8900,
    unitSellPrice: 11125,
    source: "คลังสินค้าหลัก",
    inStock: 5,
  },
  {
    id: "wh-znc-anode5k",
    partNo: "ZNC-ANODE-5KG",
    partNameTh: "แท่งสังกะสีกันกร่อนตัวเรือ Zinc Anode 5 กก.",
    partNameEn: "Hull Zinc Sacrificial Anode (5kg)",
    categoryTh: "ตัวเรือ & การผุกร่อน",
    categoryEn: "Hull & Cathodic",
    unit: "ชิ้น",
    unitCost: 1100,
    unitSellPrice: 1375,
    source: "คลังสินค้าหลัก",
    inStock: 60,
  },
  {
    id: "wh-elc-sch63",
    partNo: "ELC-BRK-SCHN63",
    partNameTh: "เบรกเกอร์ไฟฟ้าเรือ Schneider 3P 63A Marine Grade",
    partNameEn: "Schneider 3P 63A Marine Circuit Breaker",
    categoryTh: "ระบบไฟฟ้า & ควบคุม",
    categoryEn: "Electrical & Electronic",
    unit: "ชิ้น",
    unitCost: 3800,
    unitSellPrice: 4750,
    source: "คลังสินค้าหลัก",
    inStock: 8,
  },
  {
    id: "wh-oring-kit",
    partNo: "ORING-NBR-KIT",
    partNameTh: "ชุดกล่องโอริงทนน้ำมัน NBR O-Ring Kit (386 ชิ้น)",
    partNameEn: "NBR Oil-Resistant O-Ring Assortment Kit",
    categoryTh: "ซีล & ปะเก็น",
    categoryEn: "Seals & Gaskets",
    unit: "กล่อง",
    unitCost: 1450,
    unitSellPrice: 1810,
    source: "คลังสินค้าหลัก",
    inStock: 10,
  },
];

export const COMMON_JOB_PART_PRESETS = WAREHOUSE_CATALOG_ITEMS;

export const JOB_PART_STATUS_LABELS: Record<JobPartStatus, { th: string; color: string }> = {
  planned: { th: "วางแผน", color: "bg-slate-500/10 text-slate-700 border-slate-300" },
  requested: { th: "ขอเบิกแล้ว", color: "bg-blue-500/10 text-blue-700 border-blue-300" },
  issued: { th: "จ่ายของแล้ว", color: "bg-amber-500/10 text-amber-800 border-amber-300" },
  used: { th: "ใช้งานแล้ว", color: "bg-emerald-500/10 text-emerald-700 border-emerald-300" },
  returned: { th: "ส่งคืนคลัง", color: "bg-purple-500/10 text-purple-700 border-purple-300" },
  cancelled: { th: "ยกเลิก", color: "bg-rose-500/10 text-rose-700 border-rose-300" },
};

export type JobPart = {
  id: string;
  projectId: string;
  workOrderId?: string | null;
  workOrderNumber?: string | null;
  itemId?: string | null;
  warehouseId?: string | null;
  partName: string;
  partNo: string | null;
  unit: string;
  source: JobPartSource;
  status: JobPartStatus;
  quantityPlanned: number | null;
  quantityRequested: number;
  quantityIssued: number;
  quantityUsed: number;
  quantityReturned: number;
  unitCost: number;
  unitSellPrice: number;
  totalCost: number;
  totalCustomerPrice: number;
  notes?: string | null;
  createdAt: string;
};

export type CreateJobPartInput = {
  projectId: string;
  workOrderId?: string;
  itemId?: string;
  warehouseId?: string;
  partName: string;
  partNo?: string;
  unit: string;
  status?: JobPartStatus;
  quantityRequested: number;
  quantityUsed?: number;
  unitCost: number;
  unitSellPrice?: number;
  source?: JobPartSource;
  notes?: string;
};

const key = (projectId: string) => ["projects", projectId, "job-parts"] as const;

function normalizeJobPart(p: JobPart): JobPart {
  const qtyReq = Number(p.quantityRequested) || 0;
  const qtyIssued = Number(p.quantityIssued) || 0;
  const qtyUsed = Number(p.quantityUsed) || 0;
  const qtyReturned = Number(p.quantityReturned) || 0;
  const unitCost = Number(p.unitCost) || 0;
  const unitSellPrice = Number(p.unitSellPrice) || 0;
  const parsedCost = p.totalCost !== null && p.totalCost !== undefined && (p.totalCost as unknown) !== "" ? Number(p.totalCost) : NaN;
  const parsedSell =
    p.totalCustomerPrice !== null && p.totalCustomerPrice !== undefined && (p.totalCustomerPrice as unknown) !== ""
      ? Number(p.totalCustomerPrice)
      : NaN;
  const parsedPlanned = p.quantityPlanned != null ? Number(p.quantityPlanned) : NaN;
  const totalCost = Number.isFinite(parsedCost) ? parsedCost : qtyReq * unitCost;
  const totalCustomerPrice = Number.isFinite(parsedSell) ? parsedSell : qtyReq * unitSellPrice;
  const source = normalizeJobPartSource(p.source);
  return {
    ...p,
    source,
    quantityPlanned: source === "planned" ? (Number.isFinite(parsedPlanned) ? parsedPlanned : qtyReq) : null,
    quantityRequested: qtyReq,
    quantityIssued: qtyIssued,
    quantityUsed: qtyUsed,
    quantityReturned: qtyReturned,
    unitCost,
    unitSellPrice,
    totalCost,
    totalCustomerPrice,
  };
}

export function useProjectJobParts(projectId: string | undefined, workOrderId?: string) {
  return useQuery({
    queryKey: workOrderId
      ? ["job-parts", "work-order", workOrderId]
      : projectId
        ? key(projectId)
        : ["job-parts"],
    queryFn: async () => {
      if (!projectId && !workOrderId) return [];
      const path = workOrderId ? `/job-parts?workOrderId=${workOrderId}` : "/job-parts";
      const res = await apiClient.get<unknown>(path);
      const rawArr = Array.isArray(res)
        ? res
        : res && typeof res === "object"
          ? ((res as Record<string, unknown>).data ?? (res as Record<string, unknown>).items ?? [])
          : [];
      const list = Array.isArray(rawArr)
        ? rawArr.filter((item): item is JobPart => Boolean(item && typeof item === "object")).map(normalizeJobPart)
        : [];
      if (!workOrderId && projectId) {
        return list.filter((p) => !p.projectId || p.projectId === projectId);
      }
      return list;
    },
    enabled: Boolean(projectId || workOrderId),
    retry: false,
  });
}

export function useCreateJobPart(projectId: string) {
  const queryClient = useQueryClient();
  const { currentUserId } = useCurrentUser();
  return useMutation({
    mutationFn: async (input: CreateJobPartInput) => {
      if (!currentUserId) {
        throw new Error("ไม่พบรหัสผู้ใช้งาน (createdBy) กรุณาเข้าสู่ระบบใหม่");
      }
      const normalizedSource = normalizeJobPartSource(input.source);
      // Strictly match CreateJobPartDto in cirrus_backend (status is derived server-side from source)
      const backendPayload = {
        ...(input.workOrderId ? { workOrderId: input.workOrderId } : {}),
        ...(input.itemId ? { itemId: input.itemId } : {}),
        ...(input.warehouseId ? { warehouseId: input.warehouseId } : {}),
        partName: input.partName,
        ...(input.partNo ? { partNo: input.partNo } : {}),
        unit: input.unit,
        source: normalizedSource,
        ...(normalizedSource === "planned" ? { quantityPlanned: input.quantityRequested } : {}),
        quantityRequested: input.quantityRequested,
        unitCost: input.unitCost,
        unitSellPrice: input.unitSellPrice ?? input.unitCost,
        createdBy: currentUserId,
      };
      const created = await apiClient.post<JobPart>("/job-parts", backendPayload);
      return normalizeJobPart(created);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["job-parts"] });
      queryClient.invalidateQueries({ queryKey: key(projectId) });
      queryClient.invalidateQueries({ queryKey: ["inventory-stock-catalog"] });
    },
  });
}

export type LiveCatalogItem = {
  id: string;
  partNo: string;
  partCode?: string;
  partName: string;
  unit: string;
  unitCost: number;
  unitSellPrice: number;
  balance: number;
  reserved: number;
  available: number;
  brandName?: string | null;
  categoryName?: string | null;
  returnPolicy?: string | null;
};

export type JobPartWarehouse = {
  id: string;
  name: string;
  code: string;
  status: string;
};

type RawStockBalance = {
  partId: string;
  description?: string;
  stockCode?: string;
  balance?: string | number;
  reserved?: string | number;
  available?: string | number;
};

type RawInventoryItem = {
  id: string;
  stockCode?: string;
  partCode?: string;
  partNo?: string;
  description?: string;
  name?: string;
  unit?: string;
  unitName?: string;
  unitAbbreviation?: string | null;
  unitPrice?: string | number;
  costPrice?: string | number;
  unitCost?: string | number;
  sellPrice?: string | number;
  unitSellPrice?: string | number;
  brandName?: string | null;
  categoryName?: string | null;
  returnPolicy?: string | null;
};

export function useInventoryStockCatalog() {
  return useQuery({
    queryKey: ["inventory-stock-catalog"],
    queryFn: async (): Promise<LiveCatalogItem[]> => {
      const [balances, items] = await Promise.all([
        apiClient.get<RawStockBalance[]>("/inventory/stock-balances"),
        apiClient.get<RawInventoryItem[]>("/inventory/items"),
      ]);
      if (!Array.isArray(balances) || !Array.isArray(items)) {
        throw new Error("Inventory API returned an invalid catalog response.");
      }
      const itemMap = new Map(items.map((it) => [it.id, it]));

      if (balances.length > 0) {
        return balances.map((b) => {
          const it = itemMap.get(b.partId);
          const unitCost = Number(it?.unitPrice ?? it?.costPrice ?? it?.unitCost ?? 0) || 0;
          const unitSellPrice = Number(it?.sellPrice ?? it?.unitSellPrice ?? it?.unitPrice ?? unitCost) || unitCost;
          return {
            id: b.partId,
            partNo: b.stockCode || it?.stockCode || it?.partCode || it?.partNo || "",
            partCode: it?.partCode,
            partName: b.description || it?.description || it?.name || b.stockCode || "Unnamed Part",
            unit: it?.unitAbbreviation || it?.unitName || it?.unit || "ชิ้น",
            unitCost,
            unitSellPrice,
            balance: Number(b.balance ?? 0) || 0,
            reserved: Number(b.reserved ?? 0) || 0,
            available: Number(b.available ?? b.balance ?? 0) || 0,
            brandName: it?.brandName ?? null,
            categoryName: it?.categoryName ?? null,
            returnPolicy: it?.returnPolicy ?? null,
          };
        });
      }

      return items.map((it) => {
        const unitCost = Number(it.unitPrice ?? it.costPrice ?? it.unitCost ?? 0) || 0;
        const unitSellPrice = Number(it.sellPrice ?? it.unitSellPrice ?? it.unitPrice ?? unitCost) || unitCost;
        return {
          id: it.id,
          partNo: it.stockCode || it.partCode || it.partNo || "",
          partCode: it.partCode,
          partName: it.description || it.name || it.stockCode || "Unnamed Part",
          unit: it.unitAbbreviation || it.unitName || it.unit || "ชิ้น",
          unitCost,
          unitSellPrice,
          balance: 0,
          reserved: 0,
          available: 0,
          brandName: it.brandName ?? null,
          categoryName: it.categoryName ?? null,
          returnPolicy: it.returnPolicy ?? null,
        };
      });
    },
  });
}

export function useJobPartWarehouses() {
  return useQuery({
    queryKey: ["job-part-warehouses"],
    queryFn: async (): Promise<JobPartWarehouse[]> => {
      try {
        const res = await apiClient.get<JobPartWarehouse[]>("/job-parts/warehouses");
        return Array.isArray(res) ? res : [];
      } catch (err) {
        if (err instanceof ApiError && (err.statusCode === 403 || err.statusCode === 404 || err.statusCode === 405)) {
          return [];
        }
        throw err;
      }
    },
    retry: false,
    refetchInterval: false,
  });
}

export function useRequestJobPart(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, quantityRequested }: { id: string; quantityRequested?: number }) => {
      const updated = await apiClient.post<JobPart>(`/job-parts/${id}/request`, {
        ...(quantityRequested !== undefined ? { quantityRequested } : {}),
      });
      return normalizeJobPart(updated);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["job-parts"] });
      queryClient.invalidateQueries({ queryKey: key(projectId) });
      queryClient.invalidateQueries({ queryKey: ["inventory-stock-catalog"] });
    },
  });
}

export function useIssueJobPart(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      quantity,
      issuedBy,
      warehouseId,
    }: {
      id: string;
      quantity: number;
      issuedBy?: string;
      warehouseId?: string;
    }) => {
      const updated = await apiClient.post<JobPart>(`/job-parts/${id}/issue`, {
        quantity,
        ...(issuedBy ? { issuedBy } : {}),
        ...(warehouseId ? { warehouseId } : {}),
      });
      return normalizeJobPart(updated);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["job-parts"] });
      queryClient.invalidateQueries({ queryKey: key(projectId) });
      queryClient.invalidateQueries({ queryKey: ["inventory-stock-catalog"] });
    },
  });
}

export function useUseJobPart(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      quantity,
      teamMemberId,
      createdBy,
      notes,
    }: {
      id: string;
      quantity: number;
      teamMemberId: string;
      createdBy: string;
      notes?: string;
    }) => {
      const updated = await apiClient.post<JobPart>(`/job-parts/${id}/use`, {
        quantity,
        teamMemberId,
        createdBy,
        ...(notes ? { notes } : {}),
      });
      return normalizeJobPart(updated);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["job-parts"] });
      queryClient.invalidateQueries({ queryKey: key(projectId) });
      queryClient.invalidateQueries({ queryKey: ["inventory-stock-catalog"] });
    },
  });
}

export function useReturnJobPart(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      quantity,
      issuedBy,
      warehouseId,
    }: {
      id: string;
      quantity: number;
      issuedBy?: string;
      warehouseId?: string;
    }) => {
      const updated = await apiClient.post<JobPart>(`/job-parts/${id}/return`, {
        quantity,
        ...(issuedBy ? { issuedBy } : {}),
        ...(warehouseId ? { warehouseId } : {}),
      });
      return normalizeJobPart(updated);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["job-parts"] });
      queryClient.invalidateQueries({ queryKey: key(projectId) });
      queryClient.invalidateQueries({ queryKey: ["inventory-stock-catalog"] });
    },
  });
}

export function useDeleteJobPart(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (partId: string) => {
      try {
        await apiClient.delete<void>(`/job-parts/${partId}`);
      } catch (delErr) {
        // If row is already past delete-allowed state, cancel via action endpoint
        if (delErr instanceof ApiError && (delErr.statusCode === 400 || delErr.statusCode === 403)) {
          await apiClient.post<unknown>(`/job-parts/${partId}/cancel`, {});
          return;
        }
        throw delErr;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["job-parts"] });
      queryClient.invalidateQueries({ queryKey: key(projectId) });
      queryClient.invalidateQueries({ queryKey: ["inventory-stock-catalog"] });
    },
  });
}
