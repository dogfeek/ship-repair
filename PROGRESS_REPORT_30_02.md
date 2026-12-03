# รายงานความคืบหน้าการพัฒนาระบบ Ship Repair Operations (30 พฤศจิกายน – 2 ธันวาคม 2026)

สรุปเป้าหมายประจำวัน ผลงานที่ส่งมอบจริง และปัญหาทางเทคนิคที่ตรวจพบและแก้ไขสำเร็จตลอดช่วง 3 วัน เพื่อต่อยอดระบบอู่ซ่อมเรือให้รองรับ **Operations Portal เต็มรูปแบบ**, **ระบบตรวจสอบรายงานช่างภาคสนาม**, **การเชื่อมข้อมูลวันลา/ใบเสนอราคา**, และ **ระบบเบิก-คืนอะไหล่กับคลังสินค้ากลางแบบเรียลไทม์ (`Live Cloud API`)**

---

## 📅 วันที่ 30 พฤศจิกายน 2026 — ศูนย์ควบคุมปฏิบัติการ (Operations Portal), Timeline จ่ายงาน และ Real-Time Sessions
- **🎯 เป้าหมายประจำวัน**
  - ยกระดับระบบจัดการใบสั่งงานและการจ่ายงานช่างให้ทำงานแบบ Real-Time Sync ทั้งตารางกะงาน เวลาลงงานจริง (`Work Sessions`) และความคืบหน้า (`Work Progress`)
  - เสริมความสามารถด้านความปลอดภัยและการค้นหาข้อมูลทั้งระบบ (RBAC, Authenticated Media, Command Palette, Notification Bell)
  - จัดทำโครงสร้าง Database Phase 3 และเอกสารภาพรวมระบบสำหรับทีมพัฒนา

- **✅ ผลงานที่ดำเนินการสำเร็จ**
  - **กระดานตารางจ่ายงานช่างแบบ Timeline (`TechnicianTimelineBoard.tsx`) & `WorkOrderSideDrawer.tsx`**: รองรับการดูตารางงานรายวัน/รายกะของช่างทั้งทีม, ลากวาง/จ่ายงานกะซ้อนหลายช่วงเวลา (Multi-Shift Dispatch), และเปิดดูรายละเอียดใบสั่งงานจากแผงด้านข้างได้ทันที
  - **เชื่อมต่อเวลาปฏิบัติงานและความคืบหน้าจริง (`work-sessions.ts`, `work-progress.ts`)**: ดึงบันทึกเวลา Check-in / Check-out จริงของช่างภาคสนามและอัปเดตเปอร์เซ็นต์ความคืบหน้างาน (`Work Progress`) ลงบนใบสั่งงาน
  - **ระบบสิทธิ์และการแสดงไฟล์ปลอดภัย (`RequirePermission.tsx`, `AuthenticatedImage.tsx`, `authenticated-file.ts`)**: ควบคุมการเข้าถึงปุ่ม/หน้าตามสิทธิ์ผู้ใช้ (`PERMISSIONS`) และโหลดรูปภาพหน้างานผ่าน Token อย่างปลอดภัย
  - **เครื่องมือช่วยปฏิบัติการ (`CommandPalette.tsx`, `NotificationBell.tsx`)**: เพิ่มช่องค้นหาด่วนข้ามเมนูและกระดิ่งแจ้งเตือนความเคลื่อนไหวของงานซ่อมและรายงานช่าง
  - **เอกสารและ Migration Phase 3**: จัดทำ [`SYSTEM_OVERVIEW.md`](file:///D:/ship-repair-system-main/SYSTEM_OVERVIEW.md), [`005_ship_repair_phase3_native_columns.sql`](file:///D:/ship-repair-system-main/database/migrations/005_ship_repair_phase3_native_columns.sql), [`005_rollback.sql`](file:///D:/ship-repair-system-main/database/migrations/005_rollback.sql) และ [`MIGRATION_PHASE3_GUIDE.md`](file:///D:/ship-repair-system-main/docs/MIGRATION_PHASE3_GUIDE.md)

- **⚠️ ปัญหาที่พบและการแก้ไข**
  - **ปัญหา**: รูปถ่ายหน้างานจากแอปช่างต้องแนบ `Authorization` Header ทำให้เปิดด้วยแท็ก `<img>` ปกติไม่ได้ และเมนู/ปุ่มบางจุดยังไม่ตรวจสิทธิ์ก่อนแสดงผล
    - **แก้ไข**: สร้าง `AuthenticatedImage.tsx` เพื่อดึงภาพผ่าน `fetch` พร้อม Bearer Token แล้วแปลงเป็น Object URL และครอบ Action สำคัญด้วย `RequirePermission`

---

## 📅 วันที่ 1 ธันวาคม 2026 — หน้ารายละเอียดรายงานช่าง, เชื่อมระบบการลา (Leave) และใบเสนอราคาเรือ (Quotations)
- **🎯 เป้าหมายประจำวัน**
  - แยกหน้ารายละเอียดรายงานช่างภาคสนามเป็นหน้าเฉพาะ (`/reports/:reportId`) เพื่อตรวจงาน, อนุมัติ, หรือขอแก้ไขได้ละเอียดขึ้น
  - เชื่อมข้อมูลวันลาพนักงาน (`Leave Requests`) เข้ากับหน้าช่างและกระดานจ่ายงาน ป้องกันการจ่ายงานให้ช่างที่ลางาน
  - เชื่อมข้อมูลใบเสนอราคา (`Quotations`) มาแสดงในหน้ารายละเอียดเรือ (`VesselDetailPage`) เพื่อดูขอบเขตงานและราคาอ้างอิงได้โดยตรง

- **✅ ผลงานที่ดำเนินการสำเร็จ**
  - **หน้ารายละเอียดรายงานช่างเฉพาะทาง ([`FieldReportDetailPage.tsx`](file:///D:/ship-repair-system-main/src/pages/FieldReportDetailPage.tsx))**: รองรับเส้นทาง `/reports/:reportId` แสดงสรุปงาน, ปัญหาหน้างาน, ข้อเสนอแนะ, รูปถ่าย Lightbox, เวลา Check-in/Check-out เทียบกับเวลากะงาน, พร้อมปุ่ม `Approve Report` และ `Request Revision`
  - **ระบบ Auto-Backfill ข้อมูลรายงานที่ขาดตอน Approve/Revision ([`project-qc.ts`](file:///D:/ship-repair-system-main/src/api/project-qc.ts))**: เติมค่า `workType`, `projectId`, `workOrderId` และ `location` ให้อัตโนมัติเมื่อหัวหน้างานกดอนุมัติหรือส่งกลับแก้ไข
  - **เชื่อมข้อมูลวันลาพนักงาน ([`leave-requests.ts`](file:///D:/ship-repair-system-main/src/api/leave-requests.ts))**: แสดงป้ายแจ้งเตือนช่างที่ได้รับอนุมัติลางานบน [`TechniciansPage.tsx`](file:///D:/ship-repair-system-main/src/pages/TechniciansPage.tsx) และ [`TechnicianTimelineBoard.tsx`](file:///D:/ship-repair-system-main/src/components/TechnicianTimelineBoard.tsx) พร้อม Drop Guard ป้องกันการลากจ่ายงานลงวันที่ช่างลา
  - **เชื่อมใบเสนอราคาในหน้าเรือ ([`quotations.ts`](file:///D:/ship-repair-system-main/src/api/quotations.ts), [`QuotationDetailDrawer.tsx`](file:///D:/ship-repair-system-main/src/components/drawers/QuotationDetailDrawer.tsx))**: เพิ่มแท็บ Quotations ใน [`VesselDetailPage.tsx`](file:///D:/ship-repair-system-main/src/pages/VesselDetailPage.tsx) สำหรับเปิดดูรายละเอียดใบเสนอราคาแบบ Read-only
  - **เก็บกวาดคอมโพเนนต์เก่า**: ลบ `WarehouseIntegrationModal.tsx` (ตัวจำลอง JSON เดิม) และ `TechnicianPicker.tsx` ที่ไม่ใช้งานออก

- **⚠️ ปัญหาที่พบและการแก้ไข**
  - **ปัญหา**: รายงานที่ช่างส่งมาจากแอปมือถือบางใบไม่มี `projectId` หรือ `workOrderId` ผูกมาด้วย ทำให้ฝั่งระบบอื่นเห็นค่าเป็น `—`
    - **แก้ไข**: จับคู่รายงานกับ `scheduledJobId` / `workSession` / `dispatch` ที่หน้า `FieldReportDetailPage` แล้วส่งค่า `projectId`, `workOrderId`, `workType`, `location` กลับไปเติมให้ครบอัตโนมัติในขั้นตอน Review

---

## 📅 วันที่ 2 ธันวาคม 2026 — เชื่อมระบบเบิก-คืนอะไหล่คลังสินค้าจริง, คลีน UX หน้าใบงาน และ Push ขึ้น GitHub
- **🎯 เป้าหมายประจำวัน**
  - เปลี่ยนระบบเบิกอะไหล่ในหน้าใบสั่งงานจาก `/job-parts` เดิม มาต่อกับ **Cloud Warehouse API จริง** (`/inventory/requisitions` และ `/inventory/returns`) ให้ซิงก์กับระบบคลังสินค้าของเพื่อน (`stock-system-main`) 100%
  - ปรับ UX/UI หน้าเบิกอะไหล่และแถบสรุปด้านบนของใบสั่งงานให้กระชับ ใช้งานได้จริงทุกจุด
  - ส่งมอบโค้ดขึ้น GitHub (`main` และแตก branch `ui`) พร้อมผ่านการตรวจสอบ TypeScript / ESLint / Production Build

- **✅ ผลงานที่ดำเนินการสำเร็จ**
  - **API เบิก-คืนอะไหล่คลังสินค้าจริง ([`inventory-requisitions.ts`](file:///D:/ship-repair-system-main/src/api/inventory-requisitions.ts))**:
    - ดึงรายการสินค้าและยอดคงเหลือจริง (`available = balance - reserved`) จาก `GET /inventory/items` และ `GET /inventory/stock-balances`
    - เชื่อมสร้างใบขอเบิก (`POST /inventory/requisitions`), ดูรายการใบขอเบิก (`GET /inventory/requisitions/:id`), และยกเลิกใบขอเบิกสถานะ `pending` (`POST /inventory/requisitions/:id/reject`) เพื่อคืนสต็อกที่จองไว้
    - เชื่อมระบบคืนอะไหล่เต็มรูปแบบ (`GET /inventory/returns`, `GET /inventory/returns/:id`, `POST /inventory/returns`, `POST /inventory/returns/:id/reject`) พร้อมสรุปยอดคืนแล้ว/รออนุมัติคืนแยกตาม `requisitionLineId`
  - **แผงเบิก-คืนอะไหล่โฉมใหม่ ([`WarehouseRequisitionPanel.tsx`](file:///D:/ship-repair-system-main/src/components/WarehouseRequisitionPanel.tsx))**:
    - **Drawer เลือกอะไหล่**: ช่องค้นหาและแท็บกรอง (`พร้อมเบิก / ที่เลือก / ทั้งหมด`) แบบ Sticky, แสดงผลหน้าละ 10 รายการพร้อม Pagination, และแสดงป้ายนโยบายการคืน (`returnPolicy`: `ต้องคืนครบ` / `วัสดุเหลือคืน` / `ใช้แล้วหมดไป`)
    - **ติดตามยอดคืนและ Drawer ส่งคืนอะไหล่ (`Return Parts`)**: บนใบเบิกที่ `APPROVED` แสดงยอด `เบิก · คืนแล้ว · ค้างคืน` และปุ่มส่งคืนอะไหล่ (รองรับทั้งแบบ `full` ที่ต้องคืนครบจำนวน และ `partial` ที่ปรับจำนวนหรือกด `ทั้งหมด` ได้) พร้อมแท็บสลับดู `ใบแจ้งคืน` และปุ่มยกเลิกใบแจ้งคืนที่ยัง `pending`
  - **คลีนหน้าใบสั่งงาน ([`WorkOrderDetailPage.tsx`](file:///D:/ship-repair-system-main/src/pages/WorkOrderDetailPage.tsx))**:
    - ถอดการ์ด `Estimated Cost ($—)`, การ์ด KPI ซ้ำซ้อน 3 ใบกลางหน้า, ป้าย `Live · FIFO`, และชื่อผู้ขอ/ผู้อนุมัติที่แสดงซ้ำกันออก
    - แก้ `Assigned Crew` ไม่ให้ซ้ำบรรทัด, แก้ `Working Hours` เป็นจำนวนกะงาน (`dispatches`), ซ่อน `/ —` เมื่อไม่ได้ตั้งเป้าชั่วโมง, และปรับเลขบนแท็บ `Job Parts & Materials` ให้นับจากจำนวนใบเบิกจริง
  - **Verification & Git Delivery**:
    - ผ่าน `npx tsc --noEmit`, `npx eslint src --max-warnings=0`, และ `npm run build` (`0 Errors / 0 Warnings`)
    - Push ขึ้น GitHub `origin/main` (Commit `d0d2e70`, `4bc39ab`) และแตก branch `ui` (`origin/ui`) สำหรับทำงานต่อ

- **⚠️ ปัญหาที่พบและการแก้ไข**
  - **ปัญหา**: Drawer เลือกสินค้าแบบเดิมเป็น Dropdown ยาว ทำให้เลื่อนหายากเมื่อมีสินค้าหลายรายการ และหน้า `WorkOrderDetailPage` มีการ์ดซ้ำซ้อน/ตัวเลข `0` จากโมดูลเก่า
    - **แก้ไข**: เปลี่ยนเป็น Drawer ค้นหาแบบ Sticky + แบ่งหน้า 10 รายการต่อหน้า และคลีนการ์ด/ตัวนับแท็บให้ใช้ข้อมูลจริงจาก `/inventory/requisitions`
  - **ปัญหา**: Backend ยังไม่มีคอลัมน์ `expected_return_date` ในตาราง `inventory.requisitions` (ช่องกำหนดคืนในระบบคลังเพื่อนจึงแสดงเป็น `-`)
    - **แก้ไข**: ชะลอการเพิ่มช่องกำหนดวันคืนฝั่ง Frontend ไว้ก่อน เพื่อไม่ให้ข้อมูลไม่ตรงกันระหว่างสองระบบ และรอต่อทันทีเมื่อ Backend เพิ่มฟิลด์นี้

---

## 🚀 เป้าหมายถัดไป (Next Sprint)
- **สถานะเข้างานจริงวันนี้บน Timeline (`AttendanceRecordModule`)**: ดึงข้อมูลการลงเวลาเข้างานวันนี้มาแสดงคู่กับสถานะวันลา เพื่อให้เห็นทันทีว่าช่างคนใดพร้อมรับงานก่อนลากจ่ายงาน
- **แผนซ่อมบำรุงตามรอบ (`MaintenanceScheduleModule`)**: เพิ่มหน้าดูรอบ PM ของเรือแต่ละลำและกดเปิด Work Order จากแผนบำรุงรักษาได้โดยตรง
- **รองรับกำหนดวันคืนอะไหล่ (`expected_return_date`)**: เชื่อมต่อช่องกำหนดวันคืนบนหน้าขอเบิกและแจ้งเตือนเกินกำหนดทันทีเมื่อฝั่ง Backend เพิ่มคอลัมน์รองรับ
