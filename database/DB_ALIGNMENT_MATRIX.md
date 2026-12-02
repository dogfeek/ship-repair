# ตารางเปรียบเทียบสถานะการเชื่อมต่อฐานข้อมูล (DB Alignment Matrix — v49)

> **หมายเหตุสถานะ 1 ธ.ค. 2026:** คอลัมน์ local sidecar ในตารางนี้เป็นสถานะเก่า; frontend ปัจจุบันไม่มี local sidecar สำหรับข้อมูลธุรกิจแล้วและใช้ remote REST API. ยังต้องตรวจ migration/DTO บน backend จริงด้วย authenticated session ก่อนยืนยันว่า API บันทึกทุกฟิลด์ลง PostgreSQL ได้ครบ
>
> **ก่อนใช้ migration:** `004_db_first_alignment.sql` กับ `005_ship_repair_phase3_native_columns.sql` สร้างข้อมูลโปรไฟล์ช่างคนละที่ (`core.employees` และ `hr.technician_profiles`) และประกาศชนิด `start_time`/`end_time` ต่างกัน (`varchar` กับ `time`). อย่ารันทั้งคู่โดยยังไม่เลือก schema/API contract ที่ backend ใช้จริง

เอกสารนี้สรุปสถานะการเชื่อมต่อระหว่าง Frontend (`D:\ship-repair-system-main`) กับ Live PostgreSQL (v49) + NestJS EMS Backend (`https://api.cirrusmarine.site/api/v1/ems`) เฉพาะโมดูลที่ระบบใช้งานจริงในปัจจุบัน

| โมดูล / หน้าจอ | ตารางจริงใน PostgreSQL v49 | สถานะปัจจุบัน | Local Storage Key (ถ้ามี) | สิ่งที่ต้องทำใน Migration & Backend DTO เพื่อถอด Local ออก |
| :--- | :--- | :--- | :--- | :--- |
| **Auth / Login** | `core.users` | **100% DB** | *(ไม่มี — ใช้ session/token)* | พร้อมใช้งานแล้ว |
| **Clients (ลูกค้า)** | `crm.clients` | **100% DB** | *(ไม่มี)* | พร้อมใช้งานแล้ว (`/crm/clients`) |
| **Vessels (เรือ)** | `projects.vessels` | **100% DB** | *(ไม่มี)* | พร้อมใช้งานแล้ว (`/vessels`) |
| **Vessel Projects (โครงการซ่อมเรือ)** | `projects.projects` | **100% DB** | *(ไม่มี)* | รัน `004_db_first_alignment.sql` เพื่อเพิ่ม `chk_projects_dates_within_berth` |
| **Work Types (หมวดหมู่งาน)** | `operations.work_types` | **100% DB** | *(ไม่มี)* | พร้อมใช้งานแล้ว (`/work-types`) |
| **Technician Reports (รายงานจากแอปช่าง)** | `operations.technician_reports` | **100% DB (Read)** | *(ไม่มีในขา Read)* | อ่านจาก `GET /technician-reports` โดยตรงแล้ว |
| **Work Orders (ใบสั่งงาน)** | `operations.work_orders` | **DB + Local Sidecar** | `ems_wo_extras_store` | 1. **v49 มีคอลัมน์ `estimated_hours`, `estimated_cost`, `actual_cost` อยู่แล้ว** (ไม่ต้องรัน Migration)<br>2. เพิ่มฟิลด์เหล่านี้ใน Backend `CreateProjectWorkOrderDto` / `UpdateProjectWorkOrderDto`<br>3. ลบ `ems_wo_extras_store` ออกจาก `src/api/project-work-orders.ts` |
| **Team Members (รายชื่อช่าง)** | `core.users` + `core.employees` | **DB + Local Sidecar** | `ems_team_member_profile_meta` | 1. รัน `004_db_first_alignment.sql` (เพิ่มคอลัมน์โปรไฟล์ลง `core.employees`)<br>2. เปิดรับและคืนค่าฟิลด์โปรไฟล์ใน `/team-members` DTO<br>3. ลบ `ems_team_member_profile_meta` ออกจาก `src/api/team-members.ts` |
| **Technician Dispatches (จ่ายงานช่าง)** | `hr.work_assignments` | **DB + Local Sidecar** | `ems_work_assignment_meta_store`<br>*(fallback 404/405: `ems_technician_dispatches_store`)* | 1. รัน `004_db_first_alignment.sql` (เพิ่ม `shift_date`, `start_time`, `end_time`, `hours`, `slot_type`, `location`, `task_description`, `status` + ใช้ `assignment_role` เดิม + `DROP INDEX uq_work_assignments_user_work_order` + overlap trigger บน `user_id`; ส่วน Job Code ใช้ `operations.work_orders.number` จาก DB จริง)<br>2. อัปเดต `CreateWorkAssignmentDto` / `UpdateWorkAssignmentDto` และกรอง `GET /work-assignments`<br>3. ลบ `ems_work_assignment_meta_store` ออกจาก `src/api/technician-dispatches.ts` |
| **Work Sessions (เวลาเข้า-ออกงานจริง)** | `hr.work_sessions` | **100% DB** | *(ไม่มี)* | ดึงตรงจาก `GET /work-sessions?workOrderId=...` แล้ว |
| **Parts Requisition (ขอเบิกอะไหล่)** | `operations.job_parts` + `inventory.items` (Ledger) | **100% DB (`/job-parts`)** | *(ไม่มีเมื่อใช้ `/job-parts`)* | เชื่อมต่อ `GET/POST/DELETE /job-parts` และ `POST /job-parts/:id/cancel` ตรงกับ `ems-backend` แล้ว *(รอเชื่อมแคตตาล็อก `inventory/items` เพิ่มหากต้องการ)* |

---

## ลำดับการอัปเกรดขึ้น Production (แนะนำ)
1. **รัน Migration**: รันไฟล์ `database/migrations/004_db_first_alignment.sql` บน PostgreSQL v49 (หากต้องการย้อนกลับใช้ `database/migrations/004_rollback.sql`)
2. **อัปเดต Backend NestJS**: เปิดรับฟิลด์ใน DTO (`work_orders`, `employees`, `work_assignments`) และส่ง/เปิด API ของ `operations.job_parts` + `inventory.items`
3. **ถอด Sidecar บน Frontend**: เมื่อ Backend พร้อมแล้ว ค่อยลบ `ems_wo_extras_store`, `ems_team_member_profile_meta`, `ems_work_assignment_meta_store`, และ `ems_project_job_parts_store` ออกจาก Frontend ได้ทันที
