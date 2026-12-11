# เอกสารส่งมอบงานและสรุปการพัฒนา — Ship Repair Frontend (`ship-repair-system-main`)

> **อัปเดตล่าสุด:** 11 ธันวาคม 2026 (Commit ล่าสุดก่อนเอกสารนี้: `7038639`)  
> **โปรเจกต์:** `ship-repair-frontend` (`ship-repair-system-main`)  
> **โปรเจกต์คู่ขนาน (ฝ่ายบัญชี):** `cirrus-accounting-web` (`https://github.com/dogfeek/cirrus-accounting-web.git` · Dev Port `6002`)  
> **Backend API:** `https://api.cirrusmarine.site/api/v1/ems` (`ems-backend` / NestJS + PostgreSQL)  
> **Deployment:** Vercel (`https://ship-repair-ryxq.vercel.app`, auto-deploy จาก branch `main` + `vercel.json` SPA rewrite)

เอกสารนี้สรุปภาพรวมของระบบ วิธีรันและตรวจสอบโค้ด ฟีเจอร์ที่พัฒนาเสร็จแล้ว รายละเอียดการแก้ปัญหาระบบคลัง ข้อจำกัดปัจจุบันที่ต้องรู้ และแนวทางสำหรับผู้ที่มารับช่วงพัฒนาต่อครับ

---

## 1. Quick Start สำหรับผู้พัฒนาต่อ

### 1.1 Tech Stack หลัก (`package.json`)
- **UI & Language:** React `^19.2.4`, TypeScript `~5.9.3`, Vite `^7.3.1` (`@vitejs/plugin-react-swc`)
- **Routing & Server State:** `react-router-dom` `^7.13.1`, `@tanstack/react-query` `^5.90.21`
- **Forms & Validation:** `react-hook-form` `^7.71.2`, `zod` `^3.25.76`, `@hookform/resolvers`
- **UI & Styling:** Tailwind CSS v4 (`@tailwindcss/vite`), Radix UI Primitives, `lucide-react`, `motion`, `sonner`

### 1.2 การตั้งค่าและรันโปรเจกต์
```bash
# 1. สร้างไฟล์ .env จาก .env.example (กำหนด VITE_API_BASE_URL)
cp .env.example .env

# 2. ติดตั้ง Dependencies
npm ci

# 3. รัน Dev Server (พอร์ต 6001)
npm run dev

# 4. ตรวจสอบ TypeScript, ESLint และ Production Build
npx tsc --noEmit
npm run lint
npm run build
```

> **หมายเหตุ (Windows PowerShell):** หาก PowerShell ติด Execution Policy เวลาเรียก `npm` หรือ `npx` ให้รันผ่าน `cmd /c "npm run dev"` หรือ `cmd /c "npm run build"`

### 1.3 Git Remotes
โฟลเดอร์นี้เชื่อมไว้กับ 2 Repository (ต้อง push `main` ทั้งสองที่ถ้าต้องการให้ตรงกัน):
- `origin`: `https://github.com/Cirrusmarinegroup/ship-repair-system.git`
- `personal`: `https://github.com/dogfeek/ship-repair.git`

---

## 2. แผนผังเส้นทาง (Routes) และระบบสิทธิ์ (RBAC)

กำหนดสิทธิ์ไว้ที่ `src/lib/permissions.ts` และผูกเส้นทางใน `src/App.tsx`:

| URL Path | Page Component | หน้าที่หลัก |
|---|---|---|
| `/login` | `src/pages/LoginPage.tsx` | เข้าสู่ระบบ (Shared `ems_sso` cookie + Bearer Token) |
| `/dashboard` | `src/pages/DashboardPage.tsx` | ภาพรวมปฏิบัติการอู่ซ่อมเรือ |
| `/vessels` | `src/pages/VesselsPage.tsx` | รายการเรือทั้งหมด (CRUD) |
| `/vessels/:vesselId` | `src/pages/VesselDetailPage.tsx` | ข้อมูลเรือ, โครงการซ่อม, ใบเสนอราคา (`Quotations`), ต้นทุนรวม |
| `/vessels/:vesselId/projects/:projectId` | `src/pages/ProjectDetailPage.tsx` | KPI โครงการ, ตาราง Work Orders, ต้นทุนอะไหล่ต่อใบงาน |
| `/vessels/:vesselId/projects/:projectId/work-orders/:workOrderId` | `src/pages/WorkOrderDetailPage.tsx` | ศูนย์กลางใบสั่งงาน (Scope, Dispatches, Parts, Tech Reports & QC) |
| `/requisitions` | `src/pages/RequisitionsPage.tsx` | รายการใบสั่งงานสำหรับติดตามการเบิก–คืนอะไหล่ทั้งอู่ (ชั้นที่ 1) |
| `/requisitions/:workOrderId` | `src/pages/WorkOrderRequisitionsPage.tsx` | รายการเบิก–คืนอะไหล่เฉพาะใบสั่งงานที่เลือก (ชั้นที่ 2) |
| `/clients` | `src/pages/ClientsPage.tsx` | จัดการลูกค้า / เจ้าของเรือ |
| `/technicians` | `src/pages/TechniciansPage.tsx` | รายชื่อช่าง, สถานะวันลา, ตารางงานรายบุคคล |
| `/reports` | `src/pages/FieldReportsPage.tsx` | รายการรายงานช่างภาคสนามทั้งหมด + ตัวกรองและ Drawer |
| `/reports/:reportId` | `src/pages/FieldReportDetailPage.tsx` | ตรวจรายงานช่าง, รูปถ่าย, Approve / Request Revision, Export |
| `/settings` | `src/pages/WorkTypesPage.tsx` | ตั้งค่าหมวดหมู่งานซ่อม (`operations.work_types`) |

---

## 3. สิ่งที่พัฒนาเสร็จแล้วทั้งหมด

### 3.1 งานโครงการ เรือ ใบสั่งงาน และการคิดต้นทุน
- เชื่อม REST API 100% ผ่าน `src/api/` (`vessels.ts`, `vessel-projects.ts`, `project-work-orders.ts`, `clients.ts`, `work-types.ts`, `quotations.ts`) — ไม่มี `localStorage` sidecar สำหรับข้อมูลธุรกิจแล้ว
- **คำนวณต้นทุนใบสั่งงาน (`src/components/WorkOrderCostCalculator.tsx`, `src/lib/cirrus-costing.ts`):** คำนวณค่าแรง (Labor), แก๊ส/วัสดุสิ้นเปลือง, อะไหล่ที่อนุมัติแล้ว, และกำไร (Profit) พร้อม preset ของ Cirrus Marine
- **ใบเสนอราคา (`src/api/quotations.ts`, `src/components/drawers/QuotationDetailDrawer.tsx`):** แสดงใบเสนอราคาในหน้าเรือแบบ Read-only และลดรายการซ้ำ
- **Auto Priority Escalation (`src/lib/priority-escalation.ts`):** ปรับ/แจ้งเตือนระดับความเร่งด่วนอัตโนมัติตามกำหนดออกท่า

### 3.2 การจ่ายงานช่าง (Dispatch), วันลา และเวลาลงงานจริง
- **กระดาน Timeline (`src/components/TechnicianTimelineBoard.tsx`):** แสดงคิวกะงานรายวันแบบลากวางได้ รองรับ Multi-Shift Dispatch และ Side Drawer (`WorkOrderSideDrawer.tsx`)
- **ตรวจวันลางาน (`src/api/leave-requests.ts`):** แสดงป้ายลาครึ่งวัน/เต็มวัน พร้อม Drop Guard ป้องกันจ่ายงานลงวันที่ช่างลางาน
- **Work Sessions & Progress (`src/api/work-sessions.ts`, `src/api/work-progress.ts`):** ดึงเวลา Check-in / Check-out จริง และอัปเดตเปอร์เซ็นต์ความคืบหน้า (`Work Progress`)

### 3.3 รายงานภาคสนาม (Field Reports) & QC
- หน้ารวมรายงาน (`/reports`) และหน้ารายละเอียด (`/reports/:reportId` ใน `FieldReportDetailPage.tsx`)
- รวมรูปถ่ายจาก Check-in / Check-out เข้ากับรูปใน Field Report ด้วย Authenticated Media (`src/components/AuthenticatedImage.tsx`, `src/components/ReportPhotoGallery.tsx`, `src/lib/authenticated-file.ts`)
- Auto-backfill ข้อมูลที่ขาด (`workType`, `projectId`, `workOrderId`, `location`) เมื่อกด Approve / Request Revision (`src/api/project-qc.ts`)
- Export รายงาน (`src/lib/export-field-report.ts`) และถอดปุ่มพิมพ์ที่ไม่ใช้งานออกแล้ว

### 3.4 ระบบเบิก–คืนอะไหล่คลังสินค้า (`WarehouseRequisitionPanel.tsx` & `inventory-requisitions.ts`)
เชื่อมต่อ Cloud Warehouse API (`/inventory/items`, `/inventory/stock-balances`, `/inventory/requisitions`, `/inventory/returns`, `/inventory/uploads`) โดยมีการปรับปรุงสำคัญล่าสุด (9 ธ.ค. 2026) ดังนี้:

1. **แยกข้อมูลใบขอเบิก (`REQ-`) และใบแจ้งคืน (`RET-`) ต่อใบสั่งงานในฝั่ง Frontend (Commit `78543d5`):**
   - เพราะ Backend `/job-parts` ถูกปิด (`404`) และ `GET /inventory/requisitions` / `GET /inventory/returns` ยังคืนข้อมูลทั้งคลังโดยไม่มี `?workOrderId=`
   - Frontend จึงกรองใบขอเบิกตามแท็ก `WO-xxxxx` ใน `note` (`matchesWorkOrderNote`) และกรองใบแจ้งคืนทั้งจาก `note` และจากการไล่ `requisitionLineId` กลับไปหาบรรทัดของใบขอเบิกในใบงานนั้น (`useRequisitionLinesLookup`, `useReturnDetailsLookup`)
   - มีสวิตช์สลับมุมมอง **`เฉพาะใบงานนี้`** (ค่าเริ่มต้น) / **`คลังทั้งหมด`** บนหัวแผง `WarehouseRequisitionPanel`
   - บังคับติดแท็ก `WO-xxxxx` ใน `note` อัตโนมัติ (`ensureWorkOrderNoteTag`) ทุกครั้งที่ส่งใบขอเบิกหรือใบแจ้งคืนจากหน้าใบงาน
   - ตัวนับบนแท็บ `อะไหล่และอุปกรณ์` ใน `WorkOrderDetailPage.tsx` นับเฉพาะจำนวนใบขอเบิกของใบสั่งงานนั้น (`woWarehouseRequisitions.length`)
   - รายการขยายของใบแจ้งคืน (`ReturnExpandedLines`) จับคู่แสดงชื่ออะไหล่และรหัสพัสดุ (`partCode`) จริงแทน UUID
   - แก้ `NotificationBell.tsx` ให้ตัดใบเบิกที่หมดอายุ (>24 ชม.) ด้วย `getEffectiveRequestStatus` และลิงก์ไปยังใบสั่งงานเจ้าของใบเบิกจริง
2. **ล็อกวันเวลาคืนจริงอัตโนมัติ (Commit `c816ad0`):**
   - ช่อง `วันเวลาที่คืนจริง (อัตโนมัติ)` เป็นแบบอ่านอย่างเดียว (`readOnly`) แสดงวันและเวลาปัจจุบัน (`YYYY-MM-DD HH:mm`) อัปเดตทุก 15 วินาที และส่ง `actualReturnDate` เป็นวันที่ปัจจุบัน (`YYYY-MM-DD`) ณ เวลากดยืนยัน
3. **บังคับกรอกหมายเหตุตามสภาพของคืน (Commit `8707aab`):**
   - `good` (สภาพดี): ไม่บังคับกรอกหมายเหตุ
   - `damaged` (ชำรุด) และ `lost` (สูญหาย): บังคับกรอกหมายเหตุทั้งฝั่ง UI และ Validation ใน `useCreateInventoryReturn`
4. **แยกป้ายสถานะ `REQ-` และ `RET-` ให้ไม่งง (Commit `b2346d1`):**
   - ใบขอเบิก (`REQ-` + ไอคอน `Package`): `รอคลังอนุมัติเบิก` / `จ่ายของแล้ว` / `ปฏิเสธ / ยกเลิกเบิก` / `ใบเบิกหมดอายุ`
   - ใบแจ้งคืน (`RET-` + ไอคอน `RotateCcw`): `รอคลังตรวจรับคืน` / `รับคืนเข้าคลังแล้ว` / `ปฏิเสธรับคืน / ยกเลิก` / `ใบคืนหมดอายุ`

### 3.5 UX, ความปลอดภัย และ Performance
- Code splitting ด้วย `React.lazy` และ `manualChunks` ใน `vite.config.ts`
- `CommandPalette.tsx` (`Ctrl/Cmd + K`), `KeyboardShortcutsModal.tsx`, `ErrorBoundary.tsx`, `ConfirmDialog.tsx`, `ConfirmPopover.tsx`
- ระบบ 2 ภาษา (`th` / `en`) เต็มรูปแบบผ่าน `LanguageContext` และ `src/lib/i18n.ts`

---

## 4. โครงสร้างไฟล์สำคัญ (`src/`)

- `src/api/inventory-requisitions.ts` — Hooks และ Helpers ระบบเบิก–คืนอะไหล่, อัปโหลดรูปหลักฐาน, คำนวณต้นทุนต่อ WO
- `src/api/job-parts.ts` — โมดูล `/job-parts` เดิม (ปัจจุบัน Backend ปิดเป็น `404` จึง fallback ไป `WarehouseRequisitionPanel`)
- `src/components/WarehouseRequisitionPanel.tsx` — UI หลักของการเบิก–คืนอะไหล่ (มีตัวกรอง 5 ปุ่มรวม `คืนครบแล้ว`)
- `src/components/OperationsAnalyticsStrip.tsx` — กราฟ Recharts (`PieChart` สถานะใบสั่งงาน & `BarChart` งานแยกตามเรือ) บน `DashboardPage`
- `src/components/NotificationBell.tsx` — ศูนย์แจ้งเตือนงานค้าง, ใบเบิกรออนุมัติ, รายงานรอตรวจ
- `src/pages/RequisitionsPage.tsx` & `src/pages/WorkOrderRequisitionsPage.tsx` — เมนูแยกบน Sidebar สำหรับดูของที่เบิกแบบ 2 ชั้น (`max-w-5xl`)
- `src/pages/WorkOrderDetailPage.tsx` — หน้าจัดการใบสั่งงาน 4 แท็บ
- `src/pages/ProjectDetailPage.tsx` & `src/pages/VesselDetailPage.tsx` — หน้าแสดงภาพรวมโครงการ/เรือ พร้อมดึงต้นทุนอะไหล่จาก `useApprovedRequisitionCostByWorkOrder`
- `database/` & `docs/` — สคริปต์ Migration SQL และเอกสารจัดหมวดใน `docs/architecture/` (`SYSTEM_OVERVIEW.md`, `INTEGRATION_HANDOFF.md`, `API_ENDPOINTS_NEEDED.md`, `MIGRATION_PHASE3_GUIDE.md`) และ `docs/reports/` (`PROGRESS_REPORT_*.md`)

---

## 5. ข้อจำกัดปัจจุบันและข้อควรระวัง (สำคัญมากสำหรับคนทำต่อ)

1. **การกรองต่อ Work Order ยังอิงจาก `WO-xxxxx` ใน `note`:**
   - เนื่องจาก `inventory.requisitions` ฝั่ง Backend ยังไม่มีคอลัมน์ `work_order_id` ใบเบิกที่สร้างจากแอปคลังโดยไม่ใส่เลข `WO-xxxxx` ใน `note` จะไปอยู่ในมุมมอง `คลังทั้งหมด` (ไม่โผล่ใน `เฉพาะใบงานนี้`)
   - และ `useApprovedRequisitionCostByWorkOrder` (ที่ใช้คิดต้นทุนใน `ProjectDetailPage` / `VesselDetailPage`) ก็อิงจาก `WO-xxxxx` ใน `note` เช่นกัน
2. **N+1 Request เมื่อมีใบเบิก/ใบคืนจำนวนมาก:**
   - `GET /inventory/requisitions` และ `GET /inventory/returns` ไม่คืน `lines` มาพร้อมกัน จึงต้องยิง `GET .../requisitions/:id` และ `GET .../returns/:id` เพื่อจับคู่ใบคืนและคำนวณยอดค้างคืน/ต้นทุน (ใช้ React Query cache ร่วมกันแล้วเพื่อลดการยิงซ้ำ)
3. **ปุ่มยกเลิกใบเบิก/ใบคืนที่ยัง `pending` ยิงไปที่ `/reject`:**
   - `useCancelInventoryRequisition` และ `useCancelInventoryReturn` เรียก `POST .../reject` เพราะยังไม่มี `/cancel` แยกจากฝั่ง Backend หากฝั่ง Backend ล็อกสิทธิ์ `/reject` ด้วย `requisitions.approve` ในอนาคต ต้องขอให้ Backend เปิด `/cancel` หรืออนุญาตเจ้าของใบ (`requested_by` / `returned_by`) ด้วย
4. **โค้ดเก่า `/job-parts` ยังค้างอยู่ใน `WorkOrderDetailPage.tsx` และ `ProjectDetailPage.tsx`:**
   - ปัจจุบันเรียก `/job-parts` แล้วโดน `404` จึงตกมาใช้ `WarehouseRequisitionPanel` อัตโนมัติ (มี `isJobPartsUnavailable`) ยังไม่ได้ลบไฟล์เก่า `JobPartDrawer.tsx` และ `job-parts.ts` ออก

---

## 6. แนวทางสำหรับคนนำไปพัฒนาต่อ (Next Steps)

### ทำต่อฝั่ง Frontend ได้ทันที
- **ถอดโค้ด `/job-parts` เก่าออกถาวร:** ลบการยิง API `/job-parts` ที่คืน `404` ใน `WorkOrderDetailPage.tsx` และ `ProjectDetailPage.tsx` รวมถึงถอด `JobPartDrawer.tsx` และ mock `WAREHOUSE_CATALOG_ITEMS` ใน `job-parts.ts`
- **ปุ่มพิมพ์ใบเบิก/ใบคืนจากข้อมูลจริง:** ปรับ `src/lib/print-parts-slip.ts` ให้รับข้อมูลจาก `InventoryRequisitionDetail` / `InventoryReturnDetail` แทน `JobPart`
- **แจ้งเตือนของเกินกำหนดคืน & Guard ก่อนปิด WO:** แจ้งเตือนเมื่อใบเบิกที่อนุมัติแล้วเกิน `expectedReturnDate` และเตือนก่อนปิดใบสั่งงานเป็น `completed` หากยังมีอะไหล่นโยบาย `full` / `container_only` ค้างคืน

### เมื่อ Backend พร้อมอัปเดต (ดูรายละเอียดใน `ขอความช่วยเหลือ.txt` หรือ `API_ENDPOINTS_NEEDED.md`)
- เพิ่มคอลัมน์ `work_order_id` (nullable) + `?workOrderId=` ใน `inventory.requisitions` และ `inventory.returns` พร้อม backfill ข้อมูลเก่าจาก `note`
- เพิ่ม `unit_cost_snapshot` ใน `inventory.requisition_lines` และคืน `lines` มากับ List API เพื่อลด N+1 request
- แยก endpoint `/cancel` ออกจาก `/reject`

---

## 7. ประวัติ Commit ล่าสุดบน `main`

- `7038639` — `fix(reports): harden photo parsing and add unambiguous work_session fallback matching`
- `7f4879c` — `style(requisitions): compact requisitions pages to max-w-5xl container`
- `eb40ca2` — `feat(dashboard): add Recharts analytics strip, polish hero, and organize docs folder`
- `afaf6fc` — `docs: rewrite README with full project overview, routes, setup, and links`
- `d32564b` — `fix(technicians): restore username/email fallback before UUID prefix and add 2026-12-10 report`
- `716cdbf` — `fix(technicians): read userProfile nickname and avoid falling back to username`
- `bb89f1d` — `fix(requisitions): fix PageHeader description and StatusTag value props for tsc -b`
- `2bdc758` — `feat(warehouse): add dedicated Requisitions sidebar flow by work order and returned filter`
- `c3ded63` — `fix(deploy): add vercel.json SPA rewrite to prevent 404 on refresh`
