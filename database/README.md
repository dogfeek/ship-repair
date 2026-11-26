# Database Migration Guide: Ship Repair Operations Management System

ไฟล์ SQL สำหรับรันในฐานข้อมูล PostgreSQL ตัวหลัก:
👉 **`database/migrations/001_initial_ship_repair_schema.sql`**

---

### 1. วิธีนำไฟล์ไปรันใน PostgreSQL

#### วิธีที่ 1: ผ่านคำสั่ง `psql` (Terminal / SSH Server)
```bash
psql -h <DB_HOST> -p <DB_PORT> -U <DB_USER> -d <DB_NAME> -f database/migrations/001_initial_ship_repair_schema.sql
```

#### วิธีที่ 2: ผ่าน pgAdmin หรือ DBeaver
1. เชื่อมต่อเข้าไปยังฐานข้อมูล PostgreSQL หลัก
2. เปิดหน้าต่าง **Query Tool** (หรือ SQL Editor)
3. เปิดไฟล์ `database/migrations/001_initial_ship_repair_schema.sql` (หรือคัดลอกคำสั่งทั้งหมดไปวาง)
4. กด **Execute (F5)** เพื่อรันสคริปต์

---

### 2. โครงสร้าง Schemas และตารางที่สร้างขึ้น
| Schema | ตาราง | รายละเอียด |
| :--- | :--- | :--- |
| `projects` | `vessels` | รายชื่อเรือและยานพาหนะ |
| `projects` | `projects` | โครงการซ่อมบำรุงและรอบเทียบท่าเรือ |
| `operations` | `work_orders` | ใบสั่งงานซ่อมบำรุง (WO-000001) |
| `operations` | `work_types` | หมวดหมู่งานซ่อมบำรุงมาตรฐาน |
| `operations` | `work_order_technicians` | ตารางเชื่อมช่างที่รับผิดชอบใบสั่งงาน |
| `operations` | `job_parts` | รายการอะไหล่และใบขอเบิกพัสดุ (เชื่อมระบบคลัง) |
| `operations` | `qc_inspections` | รายการตรวจประเมินคุณภาพงานซ่อม (QC) |
| `operations` | `technician_reports` | รายงานสรุปผลการทำงานหน้างานของช่าง |
| `hr` | `team_members` | ทะเบียนช่างเทคนิคและบุคลากร |
| `hr` | `work_assignments` | การกระจายงานรายวัน (08:00 - 17:00) และตาราง Job Code ของช่าง |
| `crm` | `clients` | ข้อมูลบริษัทลูกค้าและเจ้าของเรือ |
| `auth` | `users`, `roles`, `user_roles` | ข้อมูลผู้ใช้และสิทธิ์การเข้าถึง |
