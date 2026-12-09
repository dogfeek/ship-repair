# รายงานสรุปผลการดำเนินงานประจำวัน (Ship Repair System)
**วันที่:** 9 ธันวาคม 2026  
**โปรเจกต์:** `ship-repair-system` (`c:\Users\User2\Downloads\ship-repair-system-main`)  
**สภาพแวดล้อม:** Live API `https://api.cirrusmarine.site/api/v1/ems`, Dev Server `http://localhost:6001/` & Vercel (`main`)

---

## 1. แก้ปัญหาใบเบิก–ใบคืนคลังขึ้นข้ามเรือ / ข้ามใบสั่งงาน (ฝั่ง Frontend โดยไม่แก้ Backend)
เนื่องจากโมดูล `/job-parts` ถูกปิด (`404`) และ `GET /inventory/requisitions` กับ `GET /inventory/returns` คืนรายการทั้งคลังโดยยังไม่มีฟิลด์ `workOrderId` จึงแก้ไขการแยกข้อมูลรายใบสั่งงานบนฝั่ง Frontend โดยไม่กระทบระบบ Backend หรือแอปคลัง:
- **จับคู่และดึงรายละเอียดแบบใช้ Cache ร่วมกัน** — [inventory-requisitions.ts](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/api/inventory-requisitions.ts):
  - export `extractWorkOrderNumberFromNote()` และเพิ่ม `matchesWorkOrderNote()` / `ensureWorkOrderNoteTag()`
  - แยก `fetchRequisitionDetail()` / `fetchReturnDetail()` และเพิ่ม `useRequisitionLinesLookup()` กับ `useReturnDetailsLookup()` (ผ่าน `useQueries` ร่วมกับ React Query cache เดิม) เพื่อดึงบรรทัดเบิก–คืนมาจับคู่ใบสั่งงานโดยไม่ยิงซ้ำ
- **กรองรายการและตัวนับตามใบสั่งงานจริง** — [WorkOrderDetailPage.tsx](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/pages/WorkOrderDetailPage.tsx), [WarehouseRequisitionPanel.tsx](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/components/WarehouseRequisitionPanel.tsx):
  - ปรับตัวนับบนแท็บ `อะไหล่และอุปกรณ์` ให้แสดงเฉพาะจำนวนใบขอเบิกของใบงานนั้น (`woWarehouseRequisitions.length`) แทนยอดรวมทั้งคลัง
  - ส่ง `workOrderNumber` เข้า `WarehouseRequisitionPanel` เพื่อกรองใบขอเบิกตามแท็ก `WO-xxxxx` ใน `note` และกรองใบคืนที่เชื่อมโยงกับใบเบิกของใบงานนั้น พร้อมบังคับติดแท็ก `WO-xxxxx` อัตโนมัติทุกครั้งที่ส่งใบขอเบิกหรือใบแจ้งคืนจากหน้าใบงาน
  - เพิ่มปุ่มสลับดู `เฉพาะใบงานนี้` / `ดูทั้งหมดในคลัง` ที่ท้ายการ์ด
- **แก้ไขลิงก์แจ้งเตือนและตัดใบหมดอายุ** — [NotificationBell.tsx](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/components/NotificationBell.tsx):
  - ใช้ `getEffectiveRequestStatus(req) === "pending"` เพื่อตัดใบเบิกที่หมดอายุ (>24 ชม.) ออกจากการแจ้งเตือน
  - จับคู่เลข `WO-xxxxx` จาก `note` เพื่อพาลิงก์ไปยังใบสั่งงานเจ้าของใบเบิกจริง (`?tab=parts`) พร้อมแสดงชื่อเรือและเลขใบงาน

---

## 2. ปรับเงื่อนไขฟอร์มส่งคืนอะไหล่ (Return Parts Drawer)
- **ล็อกวันเวลาคืนจริงอัตโนมัติ** — [WarehouseRequisitionPanel.tsx](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/components/WarehouseRequisitionPanel.tsx):
  - เปลี่ยนช่อง **"วันเวลาที่คืนจริง (อัตโนมัติ)"** (`Return Date & Time (Auto)`) เป็นช่องแบบ `readOnly` แสดงวันและเวลาปัจจุบัน (`YYYY-MM-DD HH:mm`) อัปเดตทุก 15 วินาทีขณะเปิด Drawer และส่ง `actualReturnDate` เป็นวันที่ปัจจุบัน (`YYYY-MM-DD`) ณ เวลากดยืนยัน
- **บังคับกรอกหมายเหตุตามสภาพของคืน** — [inventory-requisitions.ts](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/api/inventory-requisitions.ts), [WarehouseRequisitionPanel.tsx](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/components/WarehouseRequisitionPanel.tsx):
  - `good` (สภาพดี): ไม่บังคับกรอกหมายเหตุ (`หมายเหตุรายการ (ไม่บังคับ)`)
  - `damaged` (ชำรุด) และ `lost` (สูญหาย): บังคับกรอกหมายเหตุทั้งฝั่ง UI (`required` + กรอบสีแดงเตือนเมื่อว่าง) และ Validation ใน `useCreateInventoryReturn()`

---

## 3. ปรับโฉมหน้าตารางเบิก–คืนอะไหล่ให้ชัดเจน (UI Layout เท่านั้น ไม่กระทบ Payload/API)
ปรับเฉพาะการแสดงผลฝั่ง Frontend โดยคงโครงสร้าง API และ Payload ที่รับ–ส่งกับ Backend เดิม 100%:
- **ตารางหลัก 5 คอลัมน์มีหัวตารางชัดเจน** — [WarehouseRequisitionPanel.tsx](file:///c:/Users/User2/Downloads/ship-repair-system-main/src/components/WarehouseRequisitionPanel.tsx):
  - **`เลขใบเบิก / รายการอะไหล่`**: แสดง `REQ-XXXXXXXX`, ชื่ออะไหล่ + จำนวนชิ้นหลัก (และ `+อีก N รายการ`), วันเวลาที่เบิก, วันกำหนดคืน (ตัวแดงเมื่อเกินกำหนดและยังค้างคืน), และหมายเหตุ
  - **`ผู้เบิก`**: ชื่อผู้เบิก (และระบุ `ผู้ทำรายการ` เพิ่มให้กรณีคนส่งเบิกเป็นคนละคน)
  - **`สถานะใบเบิก`**: แยกชัดเจน (`รออนุมัติเบิก` / `จ่ายของแล้ว` / `ปฏิเสธ / ยกเลิกเบิก` / `ใบเบิกหมดอายุ`)
  - **`สถานะการคืน`**: แยกอีกช่องไม่ปนกับฝั่งเบิก (`ค้างคืน X รายการ` / `รอคลังรับคืน` / `คืนครบแล้ว` / `ไม่ต้องคืน` / `—`)
  - **`จัดการ`**: ปุ่ม `ส่งคืนอะไหล่` (ถ้าค้างคืน), `ยกเลิกเบิก` (ถ้ารออนุมัติ), และ `รายละเอียด`
- **ตัวกรองด้านบน 4 ปุ่มชัดเจน**: `ทั้งหมด` · `รออนุมัติเบิก` · `ค้างคืน` · `รอคลังรับคืน`
- **รายละเอียดเมื่อกดขยายแถว**: แบ่งเป็น 2 ตารางย่อยชัดเจน
  - **รายการอะไหล่ที่เบิก (`REQ-`)**: `รายการอะไหล่` | `เงื่อนไขการคืน` | `เบิก / คืนแล้ว / ค้างคืน` | `มูลค่า` พร้อมปุ่มดูรูปหลักฐาน
  - **ประวัติการส่งคืน (`RET-`)**: `เลขใบคืน` | `วันที่คืนจริง` | `รายการ & สภาพของ` | `สถานะรับคืน` | `จัดการ` (ปุ่ม `ยกเลิกคืน` เมื่อยังรออนุมัติ และดูรูปหลักฐาน)

---

## 4. จัดทำเอกสารส่งมอบงานสำหรับผู้พัฒนาต่อ
- สร้าง [PROJECT_HANDOFF.md](file:///c:/Users/User2/Downloads/ship-repair-system-main/PROJECT_HANDOFF.md) สรุป Tech Stack, คำสั่งรัน/ตรวจ Build, เส้นทาง Routes & RBAC, ฟีเจอร์ที่พัฒนาเสร็จทั้งหมด, โครงสร้างไฟล์สำคัญ, ข้อจำกัด/Workaround ปัจจุบัน และ Backlog สำหรับคนรับช่วงต่อ

---

## 5. สถานะ Git, การตรวจสอบ Build และข้อควรทราบประสาน Backend
- **การติดตั้ง & Environment:** ติดตั้ง Dependencies ด้วย `npm ci`, สร้าง `.env` จาก `.env.example`, และเปิด Dev Server อยู่ที่ `http://localhost:6001/`
- **Typecheck / Lint / Build:** `npx tsc --noEmit`, `npm run lint`, และ `npm run build` ผ่านทั้งหมด (0 errors, exit code `0`)
- **รายการ Commit ที่ Push ขึ้นทั้ง 2 Repo (`origin`: `Cirrusmarinegroup/ship-repair-system` และ `personal`: `dogfeek/ship-repair` บน branch `main`):**
  - `78543d5` — `fix(warehouse): scope requisitions and returns per work order on frontend`
  - `c816ad0` — `fix(warehouse): lock return parts date and time to current timestamp`
  - `8707aab` — `fix(warehouse): require remark for damaged and lost return items`
  - `b2346d1` — `fix(warehouse): clarify requisition and return status badges`
  - `22cc451` — `docs: add PROJECT_HANDOFF.md summarizing completed work and next steps`
  - `0eebb5d` — `feat(warehouse): unify requisition and return lifecycle into single view`
  - `faa92fe` — `refactor(warehouse): simplify requisition list UI for instant readability`
  - `47317d9` — `refactor(warehouse): streamline parts list into clean minimal layout`
  - `cce11ac` — `refactor(warehouse): use explicit 5-column table separating issue and return status`
- **ข้อควรทราบสำหรับทีม Backend (หากปรับปรุงฝั่ง Server ในอนาคต):**
  1. เพิ่มคอลัมน์ `work_order_id` (nullable) ใน `inventory.requisitions` + backfill จาก `note` และรองรับ `?workOrderId=` บน `GET /inventory/requisitions` และ `GET /inventory/returns`
  2. หากเพิ่ม `PermissionGuard` ให้ `POST /inventory/requisitions/:id/reject` และ `/returns/:id/reject` ให้คงสิทธิ์เจ้าของใบยกเลิกใบที่ยัง `pending` ได้ หรือแยก Endpoint `/cancel`
  3. พิจารณาเพิ่ม `unit_cost_snapshot` ใน `inventory.requisition_lines` และคืน `lines` มากับ List API เพื่อลดจำนวน Request
