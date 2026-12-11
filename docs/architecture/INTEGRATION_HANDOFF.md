# เอกสารชี้แจงปัญหาการเชื่อมต่อข้อมูลระหว่าง Web Ship Repair (EMS) กับอีกระบบ (Backend / Mobile App — v49)

> **หมายเหตุสถานะ 1 ธ.ค. 2026:** เอกสารนี้เป็นภาพการเชื่อมต่อรุ่นก่อน; frontend ปัจจุบันถอด local sidecar ของข้อมูลธุรกิจออกแล้วและเรียก remote REST API โดยตรง รายละเอียดสถานะรายงานกับ Work Session ที่ตรวจจาก API ให้ยึด `WORK_REPORT_PROGRESS_FOR_BACKEND.md` ส่วนการรัน migration/ความพร้อมของ DTO บน production ยังยืนยันจาก workspace นี้ไม่ได้

เอกสารฉบับนี้สรุปสาเหตุทางเทคนิคจากฝั่ง **PostgreSQL (v49) + NestJS Backend (`https://api.cirrusmarine.site/api/v1/ems`)** เฉพาะโมดูลที่ระบบ Web Ship Repair (`D:\ship-repair-system-main`) ใช้งานจริงอยู่ในปัจจุบัน พร้อมแนวทางแก้ไขฝั่ง Backend และ SQL Migration ที่ปรับตรงกับโครงสร้าง `v49` แล้ว

---

## 1. ภาพรวม: ส่วนที่เชื่อมกันได้แล้ว vs ส่วนที่ยังติดขัด

| ส่วนงาน | ตารางจริงใน PostgreSQL v49 | สถานะการเชื่อม 2 ระบบ | หมายเหตุ |
| :--- | :--- | :--- | :--- |
| **เรือ & โครงการซ่อมเรือ** | `projects.vessels`, `projects.projects` | **เชื่อม 100%** | สร้าง/แก้ไข/ลบ ตรงกันทั้ง 2 ระบบ |
| **ลูกค้า & หมวดหมู่งาน** | `crm.clients`, `operations.work_types` | **เชื่อม 100%** | ใช้ข้อมูลชุดเดียวกัน |
| **ใบสั่งงาน (ข้อมูลหลัก)** | `operations.work_orders` | **เชื่อมบางส่วน** | `v49` มีคอลัมน์ `estimated_hours`, `estimated_cost`, `actual_cost` อยู่แล้ว แต่ Backend DTO ยังไม่เปิดรับ |
| **รายงานผลจากแอปช่าง** | `operations.technician_reports` | **อ่านจาก DB 100%** | Web อ่านรายงานจริงจาก `GET /technician-reports` ได้แล้ว |
| **จ่ายงานช่าง (Dispatch)** | `hr.work_assignments` | **เชื่อมได้เฉพาะ ID ช่าง + ID ใบงาน** | ยังไม่มีคอลัมน์กะงาน/เวลา (Job Code ใช้ `operations.work_orders.number` จาก DB จริง) และติด `UNIQUE INDEX uq_work_assignments_user_work_order` |
| **รายชื่อช่าง (โปรไฟล์เสริม)** | `core.users` + `core.employees` | **อ่านรายชื่อได้ แต่โปรไฟล์เสริมยังไม่ซิงค์** | `v49` ใช้ `core.employees` แทน `hr.team_members` (ยังไม่มีคอลัมน์ตำแหน่ง/ทักษะ/ประสบการณ์) |
| **เวลาเข้า-ออกงานจริง (Work Sessions)** | `hr.work_sessions` | **เชื่อม 100%** | Web ดึงตรงจาก `GET /work-sessions?workOrderId=...` |
| **ขอเบิกอะไหล่ (Job Parts)** | `operations.job_parts` + `inventory.items` | **เชื่อม 100% (`/job-parts`)** | Web ยิง `GET/POST/DELETE /job-parts` ตรงตาม `JobPartController` แล้ว |

---

## 2. สาเหตุหลัก 5 ข้อ ที่ทำให้เชื่อมข้อมูลกันไม่ได้ครบ 100%

### ข้อ 1: `hr.work_assignments` ขาดคอลัมน์กะงาน + DTO บล็อกฟิลด์ + ติด `uq_work_assignments_user_work_order`
- **DTO เปิดรับไม่พอ (`forbidNonWhitelisted: true`)**: NestJS `CreateWorkAssignmentDto` ยอมรับเฉพาะ `teamMemberId` กับเป้าหมาย **1 อย่าง** (`workOrderId` หรือ `projectId` หรือ `scheduledJobId` หรือ `taskId`) จึงส่ง `shiftDate`, `startTime`, `endTime`, `hours`, `slotType`, `assignmentRole`, `location`, `taskDescription`, `status` เข้า DB ไม่ได้ *(ส่วน Job Code ใช้ `operations.work_orders.number` จาก DB จริงโดยตรง)*
- **ติด Unique Index `uq_work_assignments_user_work_order`**:
  ```
  error: duplicate key value violates unique constraint "uq_work_assignments_user_work_order"
  ```
  - ใน `v49` เป็น `UNIQUE INDEX` ที่ล็อกให้ช่าง 1 คนผูกกับใบสั่งงาน 1 ใบได้แค่ 1 แถว ทำให้จ่ายงานแยกกะ (เช้า/บ่าย หรือหลายวัน) ในใบสั่งงานเดียวกันไม่ได้
  - **การแก้ไขใน Migration 004**: เปลี่ยนเป็น `DROP INDEX IF EXISTS hr.uq_work_assignments_user_work_order` และสร้าง Partial Unique Index (`WHERE work_order_id IS NOT NULL AND shift_date IS NULL`) เพื่อกันแถวซ้ำเมื่อระบบอื่นไม่ส่ง `shift_date` พร้อมใช้ `assignment_role` เดิมที่มีอยู่แล้ว
- **`GET /work-assignments` ยังไม่กรองตาม query string**: แม้ส่ง `?workOrderId=...` หรือ `?technicianId=...` Backend ยังคืนทุกแถวกลับมาทั้งหมด

### ข้อ 2: ลบใบสั่งงานที่มีประวัติช่างลงเวลาแล้วพังด้วย `chk_work_sessions_one_target`
```sql
query failed: DELETE FROM "operations"."work_orders" WHERE "id" = $1
error: new row for relation "work_sessions" violates check constraint "chk_work_sessions_one_target"
```
- **สาเหตุ**: `hr.work_sessions` มี FK แบบ `ON DELETE SET NULL` ผูกกับ `operations.work_orders` เมื่อลบ WO ที่มี session ผูกอยู่ DB พยายาม set `work_order_id = NULL` จึงชน `chk_work_sessions_one_target`
- **วิธีแก้**: เรียกใช้ฟังก์ชัน `operations.cancel_or_delete_work_order(UUID)` ใน Migration 004 (เปลี่ยนเป็น `status = 'cancelled'` เมื่อมี session ผูกอยู่)

### ข้อ 3: `operations.work_orders` DTO ยังไม่เปิดรับฟิลด์ที่มีอยู่แล้วใน `v49`
- ตาราง `operations.work_orders` ใน `v49` มี `estimated_hours`, `estimated_cost`, `actual_cost` อยู่แล้ว เหลือแค่เปิดรับใน `CreateProjectWorkOrderDto` / `UpdateProjectWorkOrderDto`

### ข้อ 4: `core.employees` ยังไม่มีคอลัมน์โปรไฟล์ช่าง
- `v49` ใช้ `core.users` + `core.employees` แทน `hr.team_members` จึงย้ายการเพิ่มคอลัมน์ `role_title_th/en`, `specialization_th/en`, `skills`, `years_of_experience`, `working_hours` ไปที่ `core.employees`

### ข้อ 5: ขอเบิกอะไหล่ / คลังสินค้า รอ Endpoint จาก Backend
- `v49` มี `inventory.items` และ `operations.job_parts` พร้อม Trigger Ledger (`trg_job_parts_stock_movement`) อยู่แล้ว แต่ปัจจุบัน `/projects/:projectId/job-parts` ยังคืน `404` และยังไม่มี API คลังสินค้าให้ Web เชื่อมต่อ

---

## 3. สิ่งที่ส่งให้ทีม Backend / DB (ตรวจสอบกับ `v49` แล้ว)
- Migration: [`database/migrations/004_db_first_alignment.sql`](file:///D:/ship-repair-system-main/database/migrations/004_db_first_alignment.sql)
- Rollback: [`database/migrations/004_rollback.sql`](file:///D:/ship-repair-system-main/database/migrations/004_rollback.sql)
- ตารางเทียบรายโมดูล: [`database/DB_ALIGNMENT_MATRIX.md`](file:///D:/ship-repair-system-main/database/DB_ALIGNMENT_MATRIX.md)
