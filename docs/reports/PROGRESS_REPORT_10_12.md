# รายงานสรุปผลการดำเนินงานประจำวัน (Ship Repair System & Accounting Portal)
**วันที่:** 10 ธันวาคม 2026  
**โปรเจกต์:** `ship-repair-system` (`c:\Users\User2\Downloads\ship-repair-system-main`) และ `cirrus-accounting-web` (`c:\Users\User2\Downloads\cirrus-accounting-web`)  
**สภาพแวดล้อม:** Live API `https://api.cirrusmarine.site/api/v1/ems`, Dev Server `http://localhost:6001/` (Ship Repair) & `http://localhost:6002/` (Accounting), Vercel `https://ship-repair-ryxq.vercel.app` (`main`)

---

## 1. แก้ปัญหา Vercel 404 เมื่อกดรีเฟรช (F5) บน Client-side Routes (`c3ded63`)
- เพิ่มไฟล์ [vercel.json](file:///c:/Users/User2/Downloads/ship-repair-system-main/vercel.json) กำหนด SPA rewrite (`/(.*) -> /index.html`) เพื่อรองรับการกด F5 หรือเปิด Deep Link ตรง ๆ บนหน้า `/login`, `/dashboard`, `/vessels/...` และ `/requisitions` ด้วย `BrowserRouter`
- ตรวจสอบกรณีหน้าไม่อัปเดตบน Vercel Preview URL (`*-rezx97xs1-*.vercel.app` ซึ่งเป็น Deployment Snapshot คงที่) และยืนยันให้ใช้งาน Production URL หลัก (`https://ship-repair-ryxq.vercel.app`) ที่อัปเดตอัตโนมัติตาม branch `main`

---

## 2. เพิ่มเมนูแยก `เบิก–คืนอะไหล่` บน Sidebar แบบ 2 ชั้น + ตัวกรอง `คืนครบแล้ว` (`2bdc758`, `bb89f1d`)
แยกมุมมองการดูรายการเบิก–คืนอะไหล่ออกจากหน้าใบสั่งงานระดับลึก มาเป็นหัวข้อหลักบน Sidebar เพื่อให้งานธุรการ/หัวหน้าอู่ตรวจสอบได้ทันที:
- **Sidebar & Routes** — [AppShell.tsx](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/components/AppShell.tsx), [App.tsx](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/App.tsx), [i18n.ts](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/lib/i18n.ts):
  - เพิ่มเมนู **`เบิก–คืนอะไหล่`** (`/requisitions`) ใต้เมนูเรือและยานพาหนะ (รองรับคีย์ลัด `g p`)
- **ชั้นที่ 1: รายการ Work Orders** — [RequisitionsPage.tsx](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/pages/RequisitionsPage.tsx):
  - แสดง KPI 4 ช่อง (ใบงานที่มีการเบิก, ใบขอเบิกทั้งหมด, รออนุมัติเบิก, จ่ายของแล้ว)
  - ช่องค้นหาตามเลข WO / ชื่องาน / ชื่อเรือ / โครงการ และตัวกรอง `มีรายการเบิก` · `รออนุมัติเบิก` · `ใบงานทั้งหมด`
- **ชั้นที่ 2: ของที่เบิกใน Work Order** — [WorkOrderRequisitionsPage.tsx](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/pages/WorkOrderRequisitionsPage.tsx):
  - กดเลือก WO จากชั้นที่ 1 เพื่อดู [WarehouseRequisitionPanel.tsx](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/components/WarehouseRequisitionPanel.tsx) ของใบงานนั้น พร้อมปุ่มย้อนกลับและลิงก์เปิดใบสั่งงานเต็ม
- **เพิ่มตัวกรอง `คืนครบแล้ว`** — [WarehouseRequisitionPanel.tsx](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/components/WarehouseRequisitionPanel.tsx):
  - เพิ่มปุ่มที่ 5 (`คืนครบแล้ว` / `Fully Returned`) บนแถบกรองด้านบนตารางเบิก–คืนอะไหล่
- **แก้ไข TypeScript Props สำหรับ Vercel `tsc -b`** (`bb89f1d`): ปรับ `PageHeader` (`description`) และ `StatusTag` (`value`) ให้ผ่าน `tsc -b && vite build` เต็มรูปแบบ

---

## 3. ปรับการแสดงชื่อช่างให้รองรับ `nickname` และตรวจสอบสาเหตุชื่อ `username` (`d4c8a05`, `716cdbf`)
- **อัปเดต Frontend** — [team-members.ts](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/api/team-members.ts), [technician-dispatches.ts](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/api/technician-dispatches.ts), [project-qc.ts](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/api/project-qc.ts), [TechnicianCell.tsx](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/components/TechnicianCell.tsx), [TechniciansPage.tsx](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/pages/TechniciansPage.tsx), [WorkOrderDetailPage.tsx](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/pages/WorkOrderDetailPage.tsx):
  - ปรับให้ดึง `nickname` / `nickName` / `nick_name` ทั้งระดับบนและภายใต้ `userProfile` / `user_profile` / `employee` / `profile` มาแสดงเป็นชื่อหลักทุกหน้า และไม่ให้ `username` มาทับ `firstName + lastName`
- **สาเหตุที่ตรวจพบในฐานข้อมูล `v59` (`schema_dump_59with_data.sql`):**
  - ช่างรุ่นเก่า (`M`, `Yu`, `Bom V.2`, `Nii`, `Touch`) มีชื่อเล่นเก็บอยู่ใน `core.users.name`
  - ช่างที่สร้างใหม่ (เช่น `Anuwat141`) มีค่า `core.users.name = NULL` และ `core.user_profiles.nickname = NULL` (มีเฉพาะ `first_name` / `last_name`) ทำให้ `GET /team-members` fallback ส่ง `username` มาในฟิลด์ `name` และยังไม่มีฟิลด์ `nickname` ติดมาใน response

---

## 4. ตรวจสอบโครงสร้าง Backend และสร้างเว็บฝ่ายบัญชีแยกโปรเจกต์ (`cirrus-accounting-web`)
จากการตรวจสอบ `schema_dump_59with_data.sql` (`v59`) พบว่ามีตารางฝั่ง `sales` (`invoices`, `invoice_lines`, `payments`, `quotations`, `recurring_invoice_templates`) และ `accounting` (`accounts`, `journal_entries`, `journal_entry_lines`, `budgets`, `petty_cash`) ครบแล้ว จึงขึ้นเว็บฝ่ายบัญชีแยกอีกโปรเจกต์ที่ `C:\Users\User2\Downloads\cirrus-accounting-web` (รันพอร์ต `6002` เชื่อม EMS API & Auth เดียวกัน):
- **Design System:** ใช้ชุดสีธีม **Cirrus Marine 60/30/10** เดิม 100% (`#0b1f3a` Navy, `#0d9488`/`#2dd4bf` Teal, `#f6f8fa` Canvas), Split-Screen Login, Sidebar ย่อ–ขยายได้, Top Bar + ทางลัด `Ctrl+K`, กราฟ `MiniSparkline`, `DonutBreakdown` และ `MetricBar`
- **6 หน้าจอหลักที่สร้าง:**
  1. `ภาพรวมการเงิน` (`/dashboard`) — Hero Banner + Collection Rate, 4 KPI Sparklines, Donut สถานะใบเสนอราคา, Cash In vs Cash Out
  2. `ใบเสนอราคา` (`/quotations`) — ดึงข้อมูลจริงจาก `/sales/quotations` พร้อมกดส่งไปออกใบแจ้งหนี้ต่อ
  3. `ใบแจ้งหนี้ & รับชำระเงิน` (`/invoices`) — สร้างใบแจ้งหนี้ (VAT 7%), บันทึกรับชำระ, พิมพ์เอกสาร
  4. `กำไรงานซ่อมเรือ` (`/project-costs`) — ปรับให้แสดงเฉพาะ **กำไรสุทธิรวมและรายโครงการ** (`ยอดเสนอราคา − ต้นทุนใบสั่งงาน/ใบเบิกอะไหล่`)
  5. `ผังบัญชี & สมุดรายวัน` (`/accounts`) — ดู/เพิ่มผังบัญชี และลงสมุดรายวันพร้อมตรวจยอด `Debit = Credit`
  6. `เงินสดย่อย & งบประมาณ` (`/petty-cash`) — บันทึกรับ–จ่ายเงินสดย่อย และดูงบประมาณ
- **ส่งมอบขึ้น GitHub:** `https://github.com/dogfeek/cirrus-accounting-web.git` (branch `main`, commits `77bf2c0`, `ff64bf6`) พร้อม `README.md` สำหรับนำไปรันต่อที่เครื่องอื่น

---

## 5. สถานะ Git, การตรวจสอบ Build และข้อควรทราบประสาน Backend
- **การตรวจสอบ Build & Lint:**
  - `ship-repair-system-main`: `npx tsc -b`, `npm run lint`, และ `npm run build` ผ่านทั้งหมด (0 errors)
  - `cirrus-accounting-web`: `npx tsc --noEmit` และ `npm run build` ผ่านทั้งหมด (0 errors)
- **Commits ของวันที่ 10 ธ.ค. 2026:**
  - **`ship-repair-system-main`** (`origin: Cirrusmarinegroup/ship-repair-system` และ `personal: dogfeek/ship-repair` บน `main`):
    - `c3ded63` — `fix(deploy): add vercel.json SPA rewrite to prevent 404 on refresh`
    - `d4c8a05` — `feat(technicians): prefer backend nickname for technician display names`
    - `2bdc758` — `feat(warehouse): add dedicated Requisitions sidebar flow by work order and returned filter`
    - `bb89f1d` — `fix(requisitions): fix PageHeader description and StatusTag value props for tsc -b`
    - `716cdbf` — `fix(technicians): read userProfile nickname and avoid falling back to username`
  - **`cirrus-accounting-web`** (`origin: dogfeek/cirrus-accounting-web` บน `main`):
    - `77bf2c0` — `feat: initial Cirrus Accounting web portal with Cirrus Marine theme`
    - `ff64bf6` — `feat(profit): simplify ship repair costs view to display net profit only`
- **จุดที่รอประสานฝั่ง Backend (สรุปสถานะ):**
  1. ส่ง `nickname` (จาก `core.user_profiles`) ใน `GET /team-members` เพื่อให้ชื่อช่างใหม่แสดงเป็นชื่อเล่นแทน `username`
  2. รองรับ `work_order_id`, `expected_return_date`, `?workOrderId=`, คืน `lines` กับ List API และแยก `/cancel` บนระบบคลัง (`inventory.requisitions` / `returns`)
  3. เปิดใช้งาน/ยืนยัน Route ของ `/sales/invoices`, `/sales/payments`, `/finance/*` สำหรับเว็บฝ่ายบัญชี (`cirrus-accounting-web`) และเปิดรับคอลัมน์ต้นทุนใน `work-orders` DTO
