# รายงานความคืบหน้าการพัฒนาระบบ Ship Repair Operations (26 – 28 พฤศจิกายน 2026)

สรุปเป้าหมายประจำวัน ผลงานที่ส่งมอบจริง และปัญหาทางเทคนิคเชิงลึกที่ตรวจพบและแก้ไขสำเร็จตลอดช่วง 3 วัน เพื่อยกระดับระบบจัดการอู่ซ่อมเรือให้เชื่อมต่อกับ **Live PostgreSQL (`v49`) + NestJS EMS Backend** ได้อย่างเสถียร ปลอดภัย และพร้อมใช้งานระดับ Production

---

## 📅 วันที่ 26 พฤศจิกายน 2026 — วางโครงสร้าง Logic 3 ชั้น, ยกระดับ UI/UX และระบบเบิกอะไหล่
- **🎯 เป้าหมายประจำวัน**
  - ยกระดับความถูกต้องของข้อมูล (Data Integrity) ตั้งแต่ระดับโครงการ ใบสั่งงาน จนถึงการเบิกอะไหล่
  - ปรับปรุงหน้าตาและคอนทราสต์ UI ให้คมชัด อ่านง่ายในทุกสภาพแวดล้อม (รวมถึงเครื่องที่เปิด OS Dark Mode)
  - วางระบบจัดตารางงานช่างแบบยืดหยุ่น (Multi-Technician & Non-Overlapping Shifts)

- **✅ ผลงานที่ดำเนินการสำเร็จ**
  - **ระบบตรวจสอบวันที่แบบ 3 ชั้น (3-Tier Date Validation)**: บังคับขอบเขตเวลาต่อเนื่องอัตโนมัติตั้งแต่ `วันเรือเทียบท่า → กรอบเวลาโครงการ → กำหนดการใบสั่งงาน → วันจ่ายงานช่าง` ป้องกันการลงวันที่ล้ำกรอบหรือย้อนหลังผิดตรรกะ
  - **ระบบเบิกอะไหล่พร้อมเช็กสต็อกเรียลไทม์**: คำนวณสต็อกคงเหลือจริงหักลบยอดที่ขอเบิกไปแล้ว ป้องกันการขอเบิกเกินสต็อก พร้อมปุ่มยกเลิกการขอเบิกเพื่อคืนยอดสต็อกทันที
  - **ระบบจ่ายงานช่างหลายคนพร้อมกัน (Multi-Technician Dispatch)**: รองรับการเลือกช่างหลายคนที่หน้าต่างเดียว จัดสรรเวลาแบบไม่ซ้อนทับ (Non-overlapping Slots), ปุ่มลัดช่วงเวลาว่างอัตโนมัติ, และบังคับระบุคำสั่งงานหน้างาน (`Task Instructions`)
  - **ยกระดับ High-Contrast Maritime UI**: ปรับ Tag สถานะ, Priority, และการ์ดข้อมูลบนธีมเรือ (`60/30/10`) ให้คมชัดทุกสถานะ

- **⚠️ ปัญหาที่พบและการแก้ไข**
  - **ปัญหา**: ตัวหนังสือบนป้ายสถานะและกล่องข้อความเตือนจางกลืนกับพื้นหลังสว่างเมื่อเปิดใช้งานบน Windows Dark Mode (`dark:text-*-300`)
    - **แก้ไข**: ถอดคลาสสีอ่อนที่เพี้ยนตาม OS theme ออกทั้งหมด และกำหนดสีเข้มคอนทราสต์สูงเฉพาะบนพื้นสว่างอย่างชัดเจน

---

## 📅 วันที่ 27 พฤศจิกายน 2026 — เชื่อมต่อระบบรายงานช่างจริงจากภาคสนาม (Mobile App Integration)
- **🎯 เป้าหมายประจำวัน**
  - เชื่อมต่อข้อมูลรายงานจากแอปช่างภาคสนาม (`operations.technician_reports`) ให้แสดงผลบนเว็บแบบเรียลไทม์
  - ถอดข้อมูลจำลอง (Mock Data) ออกจากระบบรายชื่อช่างและรายงาน เพื่อความถูกต้องของข้อมูล 100%

- **✅ ผลงานที่ดำเนินการสำเร็จ**
  - **ตัวแปลงรายงานภาคสนามอัจฉริยะ (`REPORT_FORMAT_SPEC.md`)**: พัฒนา `parseTechnicianReportDescription` แยกส่วน **สรุปงาน**, **การส่งงานช้า (`lateMinutes`)**, **ปัญหาหน้างาน (`Issues`)**, **ข้อเสนอแนะ (`Recommendations`)**, พร้อม **Photo Lightbox** ดูรูปถ่ายหน้างานความละเอียดสูง
  - **เปลี่ยนระบบรายชื่อช่างและรายงานเป็น DB-First 100%**: ยกเลิกข้อมูลช่างจำลองและรายงานจำลองในเครื่อง เปลี่ยนมาดึงข้อมูลจริงจาก `GET /team-members` และ `GET /technician-reports` โดยตรง
  - **อัปเกรด Hero Summary Bar**: แสดงรายชื่อทีมช่างที่รับผิดชอบ (`ASSIGNED CREW`) และชั่วโมงทำงานรวมจริงแทนข้อมูลเดี่ยวแบบเดิม

- **⚠️ ปัญหาที่พบและการแก้ไข**
  - **ปัญหา**: งานที่เพิ่งจ่ายใหม่ถูกจับคู่กับรายงานเก่าในอดีต ทำให้สถานะขึ้น `Completed` ทันทีทั้งที่ช่างยังไม่เริ่มทำ
    - **แก้ไข**: เพิ่ม Timestamp Guard (`isReportEligibleForDispatch`) ให้จับคู่เฉพาะรายงานที่ถูกส่ง *หลังจาก* เวลาสร้างใบจ่ายงานเท่านั้น
  - **ปัญหา**: เกิด `React Error: Rendered more hooks than during the previous render` และแสดง Timestamp ดิบ `T...Z` บนป้ายวันที่
    - **แก้ไข**: จัดลำดับ Hooks ให้อยู่ก่อน Early Return ทั้งหมด และเพิ่มตัวจัดรูปแบบวันที่ (`formatDateOnly`)

---

## 📅 วันที่ 28 พฤศจิกายน 2026 — ปฏิบัติการ DB-First 100%, แก้บั๊กเชิงลึก และเปิดตัว 3 โมดูลใหม่
- **🎯 เป้าหมายประจำวัน**
  - เชื่อมต่อการจ่ายงาน (`hr.work_assignments`) ลงฐานข้อมูลจริงเพื่อให้อีกระบบมองเห็นงานตรงกันทันที
  - ตรวจสอบ Schema จริงของ PostgreSQL (`v49`), จัดทำ Migration + เอกสารส่งต่อทีม Backend อย่างเป็นระบบ
  - ตรวจสอบบั๊กและยกระดับเสถียรภาพทั้งระบบ (Zero TypeScript/ESLint Errors) พร้อมต่อยอดฟีเจอร์ใหม่จาก Live DB 100%

- **✅ ผลงานที่ดำเนินการสำเร็จ**
  - **เชื่อมการจ่ายงานลง Live PostgreSQL สำเร็จ**: ปรับ `POST /work-assignments` และ `PATCH /work-orders/:id` ให้ทำงานสอดคล้องกับกฎ `ValidationPipe` ของ NestJS Backend จนงานเด้งลงฐานข้อมูลจริงให้อีกระบบเห็นทันที
  - **ระบบรันเลข `Job Code` อัตโนมัติแบบไม่ซ้ำ**: พัฒนา `generateUniqueJobCode` รันเลขต่อเนื่องเช็กชนกับงานที่มีอยู่จริง และแก้บั๊ก ISO timestamp หลุดเข้าไปในรหัส (`JC-261128T0...`) รวมถึงแก้การแสดงชั่วโมงกะงาน (`0.01 hrs` → `8 hrs`) และปัดทศนิยม `WORKING HOURS`
  - **จัดทำชุด Database Alignment & Migration มาตรฐาน (`v49`-Verified)**:
    - [`004_db_first_alignment.sql`](file:///D:/ship-repair-system-main/database/migrations/004_db_first_alignment.sql) & [`004_rollback.sql`](file:///D:/ship-repair-system-main/database/migrations/004_rollback.sql) — ตรวจสอบกับ `schema_dump_49with_data.sql` จริงแล้ว
    - [`DB_ALIGNMENT_MATRIX.md`](file:///D:/ship-repair-system-main/database/DB_ALIGNMENT_MATRIX.md) & [`INTEGRATION_HANDOFF.md`](file:///D:/ship-repair-system-main/INTEGRATION_HANDOFF.md) — เอกสารวิเคราะห์ปัญหาเชิงลึกและ Checklist สำหรับทีม Backend
  - **เสริมเกราะป้องกันระบบล่ม & ตรวจจับบั๊กทั้งโปรเจกต์**: เพิ่ม Global `ErrorBoundary` ป้องกันหน้าขาว, ซิงค์การลบช่างกับ Dispatch แบบ 2 ทาง, ถอดโค้ด Hardcode ชื่อช่างที่ค้างอยู่ทั้งหมด, จนผ่าน `tsc --noEmit` + `eslint --max-warnings=0` + `vite build` **0 Errors / 0 Warnings**
  - **ปรับโมดูลเบิกอะไหล่ (`operations.job_parts`) ให้ตรงกับ Schema `v49`**: รองรับ Enum `source` (`planned` / `additional`) และ Lifecycle 4 ขั้น (`Requested → Issued → Used → Returned`)
  - **เปิดตัว 3 ฟีเจอร์ใหม่ที่ใช้ข้อมูลจาก Live DB 100%**:
    1. **📊 Operations Dashboard (`/dashboard`)**: ศูนย์ควบคุมภาพรวมทั้งอู่ สรุป KPI โครงการ, งานด่วนที่ยังไม่มีช่าง, สัดส่วนสถานะ, และฟีดรายงานล่าสุด
    2. **📋 Field Reports Center (`/reports`)**: ศูนย์รวมรายงานจากแอปช่างทุกใบงาน กรองตามปัญหา/ส่งช้า/รูปถ่าย/ชื่อช่าง พร้อม Lightbox
    3. **🖨️ Printable Job Handover (Print / PDF)**: ปุ่มพิมพ์หรือ Export PDF ใบสรุปส่งมอบงาน A4 พร้อมรูปถ่ายหน้างานและช่องลงนาม 3 ฝ่าย

- **⚠️ ปัญหาทางเทคนิคเชิงลึกที่พบและการแก้ไข**
  - **ปัญหา**: `POST /work-assignments` ถูก Backend ปฏิเสธด้วย `400 Bad Request` (`property ... should not exist`, `exactly one of projectId, workOrderId... is required`) และ `TypeError: Cannot read properties of undefined (reading 'charAt')` จากข้อมูลจริง
    - **แก้ไข**: ปรับ Payload ให้ส่งเฉพาะ `{ teamMemberId, workOrderId }` ตามสัญญา DTO จริง แยกข้อมูลกะงานลง Sidecar ชั่วคราวผูกตาม DB UUID และเขียน `normalizeDispatch` + `enrichWithTeamNames` รองรับข้อมูลทุกรูปแบบ
  - **ปัญหา**: แก้เวลางานเดิมแล้วติด DB Constraint `uq_work_assignments_user_work_order` และลบใบสั่งงานที่มีประวัติช่างลงเวลาแล้วติด `chk_work_sessions_one_target`
    - **แก้ไข**: ฝั่งเว็บตรวจแถวเดิมก่อน `POST`/`PATCH` เพื่อไม่ให้ชน Constraint ซ้ำ พร้อมเขียน SQL แก้เป็น `DROP INDEX` + Partial Unique Index + ฟังก์ชัน `cancel_or_delete_work_order(UUID)` ใน Migration 004
  - **ปัญหา**: ตรวจสอบพบว่า Migration รอบแรกยังอ้างอิง `hr.team_members` และสร้างตารางคลังซ้ำกับระบบ Ledger ของ `v49`
    - **แก้ไข**: ตรวจสอบกับ `schema_dump_49with_data.sql` จริง แล้วย้ายโปรไฟล์ช่างไป `core.employees`, ตัดส่วนซ้ำซ้อนออกทั้งหมดให้รันบน `v49` ได้อย่างปลอดภัย 100%

---

## 🚀 เป้าหมายถัดไป (Next Sprint)
- **ฝั่ง Backend / Database**: รัน `004_db_first_alignment.sql` บน PostgreSQL `v49`, เปิดรับฟิลด์ใหม่ใน NestJS DTO (`/work-assignments`, `/work-orders`, `/employees`), และ Mount Endpoint ของ `operations.job_parts` + `inventory.items`
- **ฝั่ง Frontend**: ถอด Local Sidecar ทั้ง 4 จุด (`ems_work_assignment_meta_store`, `ems_wo_extras_store`, `ems_team_member_profile_meta`, `ems_project_job_parts_store`) ออกทั้งหมด และเชื่อมระบบเบิกอะไหล่เข้ากับคลังสินค้าจริง 100%
