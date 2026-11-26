# Database Migration Guide: Ship Repair Operations Management System

คู่มือการติดตั้งฐานข้อมูลสำหรับระบบบริหารงานซ่อมเรือ (Cirrus Marine EMS)

---

## 1. การเลือกไฟล์ Migration ที่ถูกต้อง

| กรณีการใช้งาน | ไฟล์ที่ต้องใช้ | คำอธิบาย |
| :--- | :--- | :--- |
| **กรณีที่ 1: ต่อยอดบนฐานข้อมูลหลักของบริษัท (แนะนำที่สุด)** | `003_full_ship_repair_migration.sql` | ปลอดภัย 100% ไม่ลบข้อมูลเดิม ใช้ต่อยอดบน Database ที่มีอยู่แล้ว (`schema_dump_42with_data.sql`) เพื่อเพิ่ม Job Code, กะเวลา, Progress และ View สำหรับแอปช่าง |
| **กรณีที่ 2: ยกเลิก / ย้อนกลับ Migration ตัวหลัก** | `003_full_ship_repair_rollback.sql` | ถอดฟิลด์และ View ที่เพิ่มใน Patch 003 ออกอย่างปลอดภัย |
| **กรณีที่ 3: ติดตั้งใหม่หมดบน Database เปล่าๆ (Fresh Install)** | `001_initial_ship_repair_schema.sql` | สร้างตารางทั้งหมด 14 ตารางและ Schema จำลองตั้งแต่เริ่มต้น (สำหรับ Dev/Test Environment เปล่า) |

---

## 2. วิธีการรันในฐานข้อมูลหลัก (Patch 003)

### วิธีที่ 1: ผ่าน DBeaver หรือ pgAdmin
1. เปิด DBeaver หรือ pgAdmin เชื่อมต่อไปยังฐานข้อมูลหลัก PostgreSQL
2. เปิดไฟล์ `database/migrations/003_full_ship_repair_migration.sql`
3. กดปุ่ม **Execute SQL Script (F5)**
4. รันเสร็จสิ้นภายใน 1-2 วินาที พร้อมข้อความ `COMMIT`

### วิธีที่ 2: ผ่านคำสั่ง `psql`
```bash
psql -h <DB_HOST> -p 5432 -U postgres -d <DB_NAME> -f database/migrations/003_full_ship_repair_migration.sql
```

---

## 3. สิ่งที่ Patch 003 เพิ่มเติมเข้าสู่ฐานข้อมูลหลัก

1. **`hr.work_assignments`**:
   - `job_code` (Unique Job Code เช่น `JC-261126-0014-M01` สำหรับ Login/Check-in ในแอปช่าง)
   - `shift_date`, `start_time` (08:00), `end_time` (17:00), `hours` (8.00)
   - `slot_type` (`morning`, `afternoon`, `full_day`, `custom`)
   - `role` (`mechanical`, `electrical`, `hydraulic`, `hull_welder`, `lead`, `inspector`, `assistant`)
   - `location` (`main_engine_room`, `steering_gear`, `main_deck`, `underwater_hull`, ฯลฯ)
   - `task_instruction` (คำสั่งงานและ Quick Templates)
   - `status` (`scheduled`, `in_progress`, `completed`, `cancelled`)
   - `check_in_time`, `check_out_time`, `updated_at`
2. **`operations.work_orders`**:
   - `progress` (0 - 100%) พร้อม Check constraint
   - ตรวจสอบ `assigned_to` ให้เชื่อมโยงกับ `core.users(id)`
3. **`operations.work_order_technicians`**:
   - Junction Table เชื่อมช่างหลายคนเข้ากับใบสั่งงาน
4. **Performance & Collision Indexes**:
   - `idx_work_assignments_collision_lookup`: ป้องกันช่างรับงานชนกันในวันและเวลาเดียวกัน
   - `idx_work_assignments_job_code`: ดึงรหัส Job Code ทันทีเมื่อสแกน QR
5. **View สำเร็จรูป `operations.v_technician_dispatches`**:
   - View รวมข้อมูลงาน เรือ โปรเจกต์ และช่าง ให้ Backend นำไปทำ REST API ได้ทันที
