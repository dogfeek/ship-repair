# Ship Repair Phase 3 — Database Migration Guide

**ไฟล์ Migration ใหม่ (ไม่ทับไฟล์ 001–004 เดิม):**
- Migration: `D:\ship-repair-system-main\database\migrations\005_ship_repair_phase3_native_columns.sql`
- Rollback: `D:\ship-repair-system-main\database\migrations\005_rollback.sql`

> ออกแบบแบบ Idempotent (`IF NOT EXISTS` / `ON CONFLICT DO NOTHING` / `EXCEPTION WHEN others`) รันซ้ำได้ปลอดภัยและมีไฟล์ rollback แยกไว้เรียบร้อย

---

## 1. สิ่งที่เปลี่ยนแปลงในฐานข้อมูล (Before vs After)

| ส่วนที่ย้ายขึ้น DB | เดิม (Workaround ฝั่ง Frontend) | ใหม่ (PostgreSQL Native Schema) |
|---|---|---|
| **โปรไฟล์เสริมช่างเทคนิค** | Hardcode `TECHNICIAN_METADATA` ไว้ใน `src/api/team-members.ts` (ตำแหน่ง TH/EN, ความเชี่ยวชาญ, ทักษะ, ประสบการณ์, ใบรับรอง, เวลาทำงาน) | ตารางใหม่ **`hr.technician_profiles`** (`user_id` PK → `core.users(id) ON DELETE CASCADE`) |
| **ฟิลด์เสริมของ Work Order** | ฝากเป็นแท็ก `[WO_META:{"jobSystem":...,"workNature":...,"progress":...}]` ในคอลัมน์ `notes` | คอลัมน์จริงใน **`operations.work_orders`**: `job_system`, `work_nature`, `progress` (`0–100`) |
| **การผูก Scheduled Job กับ Work Order (Multi-shift)** | ฝากแท็ก `[WO:<uuid>]` ใน `hr.work_assignments.notes` ทำให้ลบ Work Order แล้ว Scheduled Job ค้างเป็น orphan | คอลัมน์ **`operations.scheduled_jobs.work_order_id`** (`REFERENCES operations.work_orders(id) ON DELETE CASCADE`) + Index |
| **เวลาทำงานและจุดหน้างานของกะช่าง** | ฝากแท็ก `[LOC:...]` และเวลาใน `notes` | คอลัมน์จริงใน **`hr.work_assignments`**: `shift_date`, `start_time`, `end_time`, `location` + Index |

---

## 2. การย้ายข้อมูลเก่าอัตโนมัติ (Safe Backfill ในไฟล์ `005`)

1. **Seed โปรไฟล์ช่าง (`hr.technician_profiles`)** — นำเข้าข้อมูลช่าง 5 คนเดิมเฉพาะแถวที่มี `core.users.id` ตรงกันจริงในฐานข้อมูล (ถ้าไม่มี user ID นั้นจะข้าม ไม่เกิด FK error)
2. **Backfill `[WO_META:{...}]` (`operations.work_orders`)** — แกะ JSON จากแท็ก `[WO_META:...]` ใน `notes` มาใส่คอลัมน์ `job_system`, `work_nature`, `progress` เฉพาะแถวที่คอลัมน์ใหม่ยังเป็น `NULL` (ไม่ลบ `notes` เดิม)
3. **Backfill `[WO:<uuid>]` (`operations.scheduled_jobs`)** — ดึง UUID ของ Work Order จาก `hr.work_assignments.notes` มาผูกเข้า `operations.scheduled_jobs.work_order_id`

---

## 3. สิ่งที่ฝั่ง Backend (API) ต้องอัปเดตเพิ่มหลังจากรัน Migration

เพื่อให้ Frontend เลิกใช้ `TECHNICIAN_METADATA` และเลิกฝากแท็กใน `notes` ได้ 100% ทีม Backend ควรอัปเดต 4 จุดนี้:

1. **`GET/POST/PATCH /team-members`** — Join / Upsert ตาราง `hr.technician_profiles` แล้วส่งอ็อบเจกต์ `profile` (`roleTitleTh/En`, `specializationTh/En`, `skills`, `yearsOfExperience`, `certifications`, `workingHours`) กลับมาใน response
2. **`GET/POST/PATCH /projects/:projectId/work-orders`** — เพิ่ม `jobSystem`, `workNature`, `progress` ใน DTO + Entity ของ `operations.work_orders`
3. **`POST/PATCH /work-orders/scheduling` & `DELETE /projects/:projectId/work-orders/:id`** — รับ `workOrderId` ลง `operations.scheduled_jobs.work_order_id` เพื่อใช้ `ON DELETE CASCADE` ลบกะงานค้างอัตโนมัติ
4. **`GET/POST/PATCH /work-assignments`** — รับและส่ง `shiftDate`, `startTime`, `endTime`, `location` ตรงๆ ใน payload

---

## 4. คำสั่งรัน SQL บน Server จริง

```bash
# รัน migration 005
psql "$DATABASE_URL" -f database/migrations/005_ship_repair_phase3_native_columns.sql

# (กรณีต้องการย้อนกลับ)
psql "$DATABASE_URL" -f database/migrations/005_rollback.sql
```
