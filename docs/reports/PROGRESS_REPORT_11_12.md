# รายงานสรุปผลการดำเนินงานประจำวัน (Ship Repair System)
**วันที่:** 11 ธันวาคม 2026  
**โปรเจกต์:** `ship-repair-system` (`c:\Users\User2\Downloads\ship-repair-system-main`)  
**สภาพแวดล้อม:** Live API `https://api.cirrusmarine.site/api/v1/ems`, Vercel Production `https://ship-repair-ryxq.vercel.app` (`main`)

---

## 1. แก้การแสดงชื่อช่างกรณีไม่มีทั้งชื่อจริงและชื่อเล่น (`d32564b`)
- **ปัญหา:** ช่างที่ยังไม่มีค่า `nickname`, `name`, `firstName`, `lastName`, และ `employeeCode` ใน response ของ `GET /team-members` ถูกแสดงเป็น `#4f2890` (6 ตัวแรกของ UUID)
- **แก้ไข** — [team-members.ts](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/api/team-members.ts):
  - คืน `username || email` เป็น fallback ก่อน `#employeeCode / #id` โดยยังคงลำดับความสำคัญหลักเป็น `nickname` → `name (ที่ต่างจาก username)` → `firstName + lastName` → `username` → `email` → `#id`

---

## 2. ปรับปรุง UI/UX หน้า Dashboard ด้วย Recharts (`eb40ca2`)
- **ติดตั้ง `recharts`** และแยก chunk `vendor-charts` ใน [vite.config.ts](file:///C:/Users/User2/Downloads/ship-repair-system-main/vite.config.ts)
- **สร้าง [OperationsAnalyticsStrip.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/OperationsAnalyticsStrip.tsx)** (ใช้สีธีม Cirrus Marine 60/30/10 เดิมทั้งหมด):
  - **กราฟวงแหวน (`PieChart`)**: แสดงสัดส่วนสถานะใบสั่งงาน (`Open`, `In Progress`, `On Hold`, `Completed`) พร้อมเปอร์เซ็นต์งานที่เสร็จสิ้นตรงกลาง และคลิกรายการเพื่อกรองตารางด้านล่างได้ทันที
  - **กราฟแท่ง (`BarChart`)**: เปลี่ยนเทียบปริมาณงานซ่อมแยกตามเรือ (Top 6) ระหว่าง `กำลังซ่อม` กับ `เสร็จสิ้น`
- **ปรับป้ายแท็บ** — [DashboardPage.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/pages/DashboardPage.tsx): ลบคำว่า `(Kanban)` ออกจากป้าย **`บอร์ดสถานะงาน`**

---

## 3. จัดระเบียบโครงสร้างเอกสารและปรับ README (`afaf6fc`, `eb40ca2`, `cea595a`)
- เขียน [README.md](file:///C:/Users/User2/Downloads/ship-repair-system-main/README.md) ใหม่ให้ครบทั้งภาพรวม, ตาราง Routes, Tech Stack, วิธีติดตั้ง/รัน, โครงสร้างโฟลเดอร์ และลิงก์เอกสาร
- ย้ายเอกสารทั้งหมดออกจากหน้า root เข้าโครงสร้าง `docs/`:
  - `docs/architecture/` (`SYSTEM_OVERVIEW.md`, `PROJECT_HANDOFF.md`, `INTEGRATION_HANDOFF.md`, `API_ENDPOINTS_NEEDED.md`, `MIGRATION_PHASE3_GUIDE.md`) และลบไฟล์ซ้ำ `docs/API_ENDPOINTS_NEEDED.md`
  - `docs/reports/` (`PROGRESS_REPORT_*.md`)
  - เพิ่มดัชนี [docs/README.md](file:///C:/Users/User2/Downloads/ship-repair-system-main/docs/README.md) และอัปเดต [PROJECT_HANDOFF.md](file:///C:/Users/User2/Downloads/ship-repair-system-main/docs/architecture/PROJECT_HANDOFF.md)

---

## 4. ปรับขนาดหน้า `เบิก–คืนอะไหล่` (`7f4879c` → อัปเดตเป็น `max-w-[1440px]` ใน `eb11cf2`)
- **แก้ไข** — [RequisitionsPage.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/pages/RequisitionsPage.tsx), [WorkOrderRequisitionsPage.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/pages/WorkOrderRequisitionsPage.tsx):
  - เดิมบีบเป็น `max-w-5xl` (`7f4879c`) จากนั้นปรับขยายเป็น `max-w-[1440px]` พร้อมใช้ `<StatCard />` เพื่อให้ขนาดและความกว้างสอดคล้องกับหน้าหลักอื่นๆ ทั้งระบบ (`eb11cf2`)

---

## 5. แก้ตัวดึงรูปถ่ายในรายงานช่างและจับคู่ `work_session` อย่างปลอดภัย (`7038639`)
- **แก้ไข** — [project-qc.ts](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/api/project-qc.ts), [work-sessions.ts](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/api/work-sessions.ts), [FieldReportDetailPage.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/pages/FieldReportDetailPage.tsx), [operations-overview.ts](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/api/operations-overview.ts):
  - รองรับ `photos` ที่ส่งมาแบบ Array, JSON String และคีย์ `storageKey` / `storage_key` / `fileKey` / `key` / `url` / `path`
  - เพิ่ม `findSessionForReport()` สำหรับ fallback จับคู่ `work_session` จาก `scheduledJobId` หรือ `(technicianId + workOrderId + วันเดียวกัน)` เฉพาะเมื่อมี session ตรงกันเพียง 1 รายการเดียว (`length === 1`) เพื่อป้องกันการดึงรูปสลับกะ

---

## 6. ลบโค้ด Legacy `job-parts` (404) และผูก `/requisitions` เข้า `Ctrl+K` / คีย์ลัด (`f23668c`, `df599b3`)
- ลบการเรียก legacy `/job-parts` ที่คืน 404 ออกจาก `ProjectDetailPage`, `WorkOrderDetailPage`, `WorkOrderSideDrawer`, `vessel-projects.ts`, `vessels.ts`
- ลบไฟล์เก่าที่ไม่ได้ใช้งาน (`src/api/job-parts.ts`, `src/components/drawers/JobPartDrawer.tsx`, `src/lib/print-parts-slip.ts`)
- ผูกเส้นทาง `/requisitions` เข้า [CommandPalette.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/CommandPalette.tsx) และคีย์ลัด `G P` ใน [AppShell.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/AppShell.tsx)

---

## 7. ระบบอัปเดตแบบ Near-Realtime, Dynamic Tab Titles & Direct Notification Links (`b978bb5`, `bcd7fc2`)
- **Near-Realtime Sync ([main.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/main.tsx))**: ตั้งค่า `staleTime: 5_000`, `refetchInterval: 8_000` (เฉพาะแท็บที่เปิดใช้งาน) และเพิ่ม `BroadcastChannel("cirrus-ship-repair-sync")` เพื่อ invalidate cache ข้ามแท็บทันทีเมื่อมีการบันทึกข้อมูล
- **Direct Notification Links ([NotificationBell.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/NotificationBell.tsx), [WorkOrderRequisitionsPage.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/pages/WorkOrderRequisitionsPage.tsx), [WarehouseRequisitionPanel.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/WarehouseRequisitionPanel.tsx))**:
  - แจ้งเตือนรายงานช่างกดไปหน้ารายละเอียด `/reports/:reportId` โดยตรง
  - แจ้งเตือนใบเบิกอะไหล่กดไปหน้า `/requisitions/:workOrderId?req=:reqId` พร้อมขยายใบเบิกนั้นให้อัตโนมัติ
  - แจ้งเตือนเรือเข้า–ออกที่มี 1 WO ค้าง กดไปหน้าใบสั่งงานนั้นโดยตรง
- **Dynamic Tab Titles & Cleanup**: ตั้ง `document.title` ตามหน้าเมนูที่เปิด (`<ชื่อหน้า> · Cirrus Ship Repair`), เพิ่ม Error + Retry `EmptyState` บนหน้า Requisitions และลบไฟล์เก่าที่ไม่ได้ใช้ (`WorkOrderCostCalculator.tsx`, `print-handover.ts`, `app-bg.jpg`)

---

## 8. ตรวจสอบและแก้บั๊กทั้งระบบ 3 รอบ (รวม 56+ จุด) (`bf7072c`, `0242ff4`, `4dc1641`)
- **รอบที่ 1 (`bf7072c` — 24 จุด):**
  - แก้ UTF-8/cp874 double-encoding mojibake ใน `WorkOrderDetailPage.tsx` (ขนาด bundle ลดจาก 84.3 kB → 67.3 kB)
  - แก้ logout re-auth loop (`skipNextSsoHydrateRef`), 401 `/auth/me` race condition และ `queryClient.clear()` ข้ามแท็บ
  - เพิ่ม `toLocalDateKey()` (Asia/Bangkok UTC+7) ใน `date-utils.ts` และแก้ timezone ให้ตรงทั้งระบบ
  - แก้ `jobNumber` หายตอน PATCH dispatch, แก้ pending return หมดอายุล็อกยอดคืน, sync สถานะ dispatch/session/report, รวม `"converted"` quote ในยอดรายได้/กำไร, แก้ PDF photo fallback/escaping, แก้คีย์ลัด `G` chord และ `Ctrl+K` modal stacking
- **รอบที่ 2 (`0242ff4` — 16 กลุ่ม):**
  - แก้ stale route-param state เมื่อเปลี่ยนหน้า `/vessels/:id`, `/projects/:id`, `/work-orders/:id`, `/reports/:id`
  - แก้ `cirrus-costing.ts` (กันชื่อท่าเรือทั่วไป match ผิดเป็น 0 บาท, แก้ค่าน้ำมัน 0 วัน, แก้วันข้ามวัน/เกิน 12 ชม. ในวันเดียวกันด้วยปฏิทิน Bangkok, ตัด WO ที่ `cancelled` ออก)
  - แก้ `TechniciansPage`, `DispatchTechnicianDrawer` (รอโหลด cache + กัน retry สร้างคิวซ้ำ), `ProjectDrawer`, `WorkOrderDrawer`, `ClientDrawer`, `AddTechnicianDrawer`, `ReportPhotoGallery`, และแก้ pagination out-of-bounds ทุกหน้า list
- **รอบที่ 3 (`4dc1641` — 16 จุด + UTC fallbacks):**
  - แก้ `?req=` ล็อก pagination ใน `WarehouseRequisitionPanel`, เพิ่ม double-submit `useRef` lock และ awaited invalidations ครบทั้ง 4 mutations, แก้ race condition ตอนอัปโหลด/พรีวิวรูปหลักฐาน
  - กัน report ข้ามกะ/ข้ามช่างใน `WorkOrderDetailPage`, กรอง `cancelled` dispatches ออกจาก assignment slots, แก้ Work Progress UTC timestamps & null-percent drop, เก็บค่า `priority`/`clientId`/`requiredSkills`/`requiredEquipment` ครบตอนกด `+1 วัน`
  - แทน `.toISOString().slice(0, 10)` / `.split("T")[0]` ที่เหลือทั้งหมดด้วย `toLocalDateKey(...)`

---

## 9. ยกระดับงานออกแบบทั้งระบบให้เป็นองค์กร ไม่เหมือนเทมเพลต AI (`676209f`)
- **แนวทาง:** Linear × Stripe × Vercel โดยยังคงชุดสี **Cirrus Marine 60/30/10** (`#f6f8fa` canvas, `#ffffff` surface, `#0b1f3a` deep navy, `#0d9488` / `#2dd4bf` teal) อย่างเคร่งครัด
- ลบวงกลมเรืองแสง `blur-3xl` / `blur-2xl` และอีโมจิ `🚢` ออกจาก Hero/Header ทุกหน้า เปลี่ยนเป็น `.maritime-ruler-bg` (เส้นกริดวิศวกรรม 1px) และไอคอน `<Ship />`
- ปรับ [PageHeader.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/ui/PageHeader.tsx) เป็นหัวกระดาษเปิดโล่งพร้อมเส้นคั่นล่าง และปรับ [Drawer.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/ui/Drawer.tsx) / [KeyboardShortcutsModal.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/KeyboardShortcutsModal.tsx) เป็นหัวขาวสะอาดตาที่มีเส้น `#0b1f3a` `2px` ด้านบน
- ปรับ [StatCard.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/ui/StatCard.tsx), [table.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/ui/table.tsx), [Tag.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/ui/Tag.tsx), [SegmentedControl.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/ui/SegmentedControl.tsx) และแบ่งกลุ่มเมนูใน [AppShell.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/AppShell.tsx) (ปฏิบัติงาน / ข้อมูลหลัก & ตั้งค่า) พร้อมลดความเด้งของ page transition

---

## 10. นำคอมโพเนนต์และแนวคิดจาก 21st.dev มาปรับใช้ (`44ee6ce`, `eb11cf2`, `8972bb0`)
- **คอมโพเนนต์ใหม่ (`44ee6ce`):**
  - [SpotlightCard.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/ui/SpotlightCard.tsx) & [StatCard.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/ui/StatCard.tsx): แสง spotlight สี teal วิ่งตามตำแหน่งเมาส์
  - [BorderBeam.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/ui/BorderBeam.tsx): เส้นแสง 1px วิ่งรอบขอบ Command Header ในหน้า Dashboard
  - [MiniSparkline.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/ui/MiniSparkline.tsx): กราฟเส้นย่อ 7 วันล่าสุดจากการ์ดใบสั่งงานและรายงานช่าง (คำนวณจากข้อมูลจริงจาก backend)
  - [Button.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/ui/Button.tsx): แสง shimmer hover บนปุ่ม `primary` (ปิดอัตโนมัติตาม `prefers-reduced-motion`)
  - Collapsed Sidebar Floating Tooltips, Mobile Floating Dock Pill และ Sliding `CommandPalette` highlight
- **ขยายหน้า Requisitions (`eb11cf2`):** ปรับ [RequisitionsPage.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/pages/RequisitionsPage.tsx) และ [WorkOrderRequisitionsPage.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/pages/WorkOrderRequisitionsPage.tsx) เป็น `max-w-[1440px]` พร้อม `<StatCard />`
- **รูปแบบ Shell & Enterprise Table (`8972bb0` — จาก Dashboard Shell, Server Management Table และ Wensity Labs Table):**
  - [table.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/ui/table.tsx): เพิ่ม `sticky` header, `SortableTableHead` และ `TableDensityToggle` (`ปกติ / กระชับ`)
  - [OperationsAnalyticsStrip.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/OperationsAnalyticsStrip.tsx): เพิ่มปุ่มสลับมุมมอง **`กราฟ / ตาราง`** บนการ์ดปริมาณงานแยกตามเรือ (Top 6)
  - [DashboardPage.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/pages/DashboardPage.tsx): ตารางคิวใบสั่งงานเรียงได้ 5 คอลัมน์, sticky header, ปรับความหนาแน่น และปุ่มขยายแถว (`ChevronDown`) ดูรายละเอียดงาน/ทีมช่าง/ลูกค้า/วันเรือออกได้ทันที
  - [RequisitionsPage.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/pages/RequisitionsPage.tsx): ตารางใบงานเบิก–คืนเรียงได้ 5 คอลัมน์, sticky header และปุ่มปรับความหนาแน่น
  - [AppShell.tsx](file:///C:/Users/User2/Downloads/ship-repair-system-main/src/components/AppShell.tsx): เพิ่มปุ่มเปิด **Mobile Navigation Drawer** บนหน้าจอมือถือ

---

## 11. สถานะ Git และการตรวจสอบ Build
- **Verification:** `npx tsc -b`, `npm run lint`, และ `npm run build` ผ่านทั้งหมด (0 errors / 0 warnings)
- **Commits วันที่ 11 ธ.ค. 2026** (Push ขึ้น `origin: Cirrusmarinegroup/ship-repair-system` และ `personal: dogfeek/ship-repair` บน `main`):
  - `d32564b` — `fix(technicians): restore username/email fallback before UUID prefix and add 2026-12-10 report`
  - `afaf6fc` — `docs: rewrite README with full project overview, routes, setup, and links`
  - `eb40ca2` — `feat(dashboard): add Recharts analytics strip, polish hero, and organize docs folder`
  - `7f4879c` — `style(requisitions): compact requisitions pages to max-w-5xl container`
  - `7038639` — `fix(reports): harden photo parsing and add unambiguous work_session fallback matching`
  - `cea595a` — `docs: add docs index, update PROJECT_HANDOFF for 2026-12-11, and add daily report`
  - `f23668c` — `fix(cleanup): remove legacy 404 job-parts calls and wire requisitions into Ctrl+K and shortcuts`
  - `df599b3` — `chore: remove unused legacy job-parts files and dead drawer call`
  - `b978bb5` — `feat: add near-realtime sync, dynamic tab titles, requisition error states, and cleanup`
  - `bcd7fc2` — `fix: link notification alerts directly to item detail pages`
  - `bf7072c` — `fix: resolve 24 full-system QA bugs across auth, work orders, dispatches, requisitions, reports, and dashboard`
  - `0242ff4` — `fix: resolve 16 round-2 QA bugs across drawers, costing, pagination, detail routes, and media`
  - `4dc1641` — `fix: resolve 16 round-3 forensic bugs across warehouse requisitions, work order detail, and UTC dates`
  - `676209f` — `style: refine system-wide UI craft (Linear/Stripe/Vercel precision)`
  - `44ee6ce` — `feat(ui): integrate 21st.dev spotlight cards, border beam, sparklines, and micro-interactions`
  - `eb11cf2` — `style(requisitions): align container width and KPI cards with main pages`
  - `8972bb0` — `feat(ui): adopt 21st.dev shell drawer, chart/table toggle, and enterprise table controls`
