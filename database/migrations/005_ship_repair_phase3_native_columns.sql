-- ============================================================================
-- Migration 005: Ship Repair Phase 3 — Native Columns & Technician Profiles
-- Target DB : Cirrus EMS PostgreSQL (cirrus_db)
-- Note      : Brand-new migration (does not overwrite 001–004).
--             Idempotent (IF NOT EXISTS / ON CONFLICT DO NOTHING / safe guards).
-- Rollback  : database/migrations/005_rollback.sql
-- ============================================================================

BEGIN;

-- 1. ตารางโปรไฟล์ช่างเทคนิค (แทน TECHNICIAN_METADATA ที่เคย hardcode ฝั่งหน้าเว็บ)
CREATE TABLE IF NOT EXISTS hr.technician_profiles (
  user_id              uuid PRIMARY KEY REFERENCES core.users(id) ON DELETE CASCADE,
  role_title_th        text,
  role_title_en        text,
  specialization_th    text,
  specialization_en    text,
  skills               text[] NOT NULL DEFAULT '{}',
  years_of_experience  integer NOT NULL DEFAULT 0 CHECK (years_of_experience >= 0),
  certifications       text[] NOT NULL DEFAULT '{}',
  working_hours        text NOT NULL DEFAULT '08:00 - 17:00',
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

DO $$ BEGIN
  CREATE TRIGGER trg_technician_profiles_set_updated_at
  BEFORE UPDATE ON hr.technician_profiles
  FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 2. คอลัมน์ข้อมูลเสริมของใบสั่งงาน (แทนแท็ก [WO_META:{...}] ใน notes)
ALTER TABLE operations.work_orders
  ADD COLUMN IF NOT EXISTS job_system text,
  ADD COLUMN IF NOT EXISTS work_nature text,
  ADD COLUMN IF NOT EXISTS progress smallint CHECK (progress IS NULL OR (progress >= 0 AND progress <= 100));

-- 3. ผูก scheduled_jobs กับ work_orders ด้วย FK จริง (แทนแท็ก [WO:<uuid>] ใน notes)
--    ทำให้ลบ Work Order แล้วกะงานที่ผูกอยู่ถูกลบตามอัตโนมัติ (ON DELETE CASCADE)
ALTER TABLE operations.scheduled_jobs
  ADD COLUMN IF NOT EXISTS work_order_id uuid REFERENCES operations.work_orders(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_scheduled_jobs_work_order
  ON operations.scheduled_jobs (work_order_id);

-- 4. คอลัมน์เวลาและจุดหน้างานบนกะช่าง (แทนแท็ก [LOC:...] / เวลาใน notes)
ALTER TABLE hr.work_assignments
  ADD COLUMN IF NOT EXISTS shift_date date,
  ADD COLUMN IF NOT EXISTS start_time time,
  ADD COLUMN IF NOT EXISTS end_time time,
  ADD COLUMN IF NOT EXISTS location text;

CREATE INDEX IF NOT EXISTS idx_work_assignments_shift_date
  ON hr.work_assignments (shift_date);

-- ============================================================================
-- 5. Safe Idempotent Data Backfills (ย้ายข้อมูลเก่าโดยไม่ลบ notes เดิม)
-- ============================================================================

-- 5a. นำเข้าข้อมูลโปรไฟล์ช่าง 5 คนเดิมเฉพาะแถวที่มี user_id อยู่จริงใน core.users
INSERT INTO hr.technician_profiles (
  user_id, role_title_th, role_title_en, specialization_th, specialization_en,
  skills, years_of_experience, certifications, working_hours
)
SELECT v.user_id::uuid, v.role_title_th, v.role_title_en, v.specialization_th, v.specialization_en,
       v.skills, v.years_of_experience, v.certifications, v.working_hours
FROM (
  VALUES
    (
      '80882333-58a6-492c-8b04-e26d4e8ad3be',
      'หัวหน้าช่างเครื่องกลเรือ',
      'Lead Marine Mechanical',
      'ระบบขับเคลื่อนและเครื่องยนต์เรือ',
      'Propulsion & Marine Engines',
      ARRAY['Shaft Alignment', 'Engine Overhaul', 'Propeller Seal', 'Stern Tube Inspection'],
      12,
      ARRAY['Marine Engine Class 1', 'SKF Shaft Alignment', 'Confined Space Entry'],
      '08:00 - 17:00'
    ),
    (
      '6b08aadd-86ab-42f4-84af-c8c76f382b0f',
      'ช่างระบบไฮดรอลิก & หางเสือ',
      'Hydraulics & Steering Specialist',
      'ระบบไฮดรอลิกเรือ, หางเสือ และกว้านสมอ',
      'Hydraulics, Steering & Winch Systems',
      ARRAY['Hydraulic Pump Rebuild', 'Valve Calibration', 'Hose Fabrication', 'Cylinder Reseal'],
      6,
      ARRAY['Parker Hydraulics Certified', 'High Pressure Systems Safety'],
      '08:00 - 17:00'
    ),
    (
      '1becbc4e-3577-4c25-994d-65be2f6ad328',
      'ช่างไฟฟ้า & อิเล็กทรอนิกส์เรือ',
      'Marine Electrical & Automation',
      'ระบบไฟกำลัง, สวิตช์บอร์ด & เจนเนอเรเตอร์',
      'Switchboards, Power & Generators',
      ARRAY['Generator Sync', 'Insulation Meggering', 'PLC Automation', 'Navigation Power'],
      9,
      ARRAY['Marine Electrical Engineer 2nd Class', 'Kohler Marine Generators'],
      '08:00 - 17:00'
    ),
    (
      'a2dcc816-647a-4192-9f85-1573c559e408',
      'ช่างระบบปรับอากาศ & ท่อและวาล์ว',
      'Marine HVAC & Piping Specialist',
      'ระบบ Chiller, แอร์เรือ, ระบบท่อน้ำทะเล & ปั๊มสูบถ่าย',
      'Marine HVAC, Cooling & Bilge Pumps',
      ARRAY['Marine Chiller Service', 'Pipe Fitting', 'Centrifugal Pump Overhaul', 'Sea Chest Valves'],
      7,
      ARRAY['Refrigerant Handling Certified', 'Marine Piping Level 2'],
      '08:00 - 17:00'
    ),
    (
      '95bed314-8681-40aa-ac53-d37134d2567f',
      'ช่างเชื่อมโครงสร้าง & ตัวเรือ',
      'Marine Hull & Coded Welder',
      'งานเชื่อมเหล็กและอะลูมิเนียมเรือ',
      'Steel & Aluminum Hull Fabrication',
      ARRAY['SMAW/TIG Welding', 'Plate Renewal', 'Zinc Anode Fitting', 'Ultrasonic Prep'],
      10,
      ARRAY['AWS Coded Welder', 'Hull Thickness Inspection'],
      '08:00 - 17:00'
    )
) AS v(user_id, role_title_th, role_title_en, specialization_th, specialization_en, skills, years_of_experience, certifications, working_hours)
INNER JOIN core.users u ON u.id = v.user_id::uuid
ON CONFLICT (user_id) DO NOTHING;

-- 5b. แกะแท็ก [WO_META:{...}] จาก operations.work_orders.notes ลงคอลัมน์จริง
DO $$
DECLARE
  rec RECORD;
  meta_raw text;
  meta_json jsonb;
  prog_val integer;
BEGIN
  FOR rec IN
    SELECT id, notes
    FROM operations.work_orders
    WHERE notes LIKE '%[WO_META:{%'
      AND (job_system IS NULL OR work_nature IS NULL OR progress IS NULL)
  LOOP
    BEGIN
      meta_raw := substring(rec.notes FROM '\[WO_META:(\{[^\]]*\})\]');
      IF meta_raw IS NOT NULL THEN
        meta_json := meta_raw::jsonb;
        prog_val := NULL;
        IF meta_json ? 'progress' AND (meta_json->>'progress') ~ '^\d+$' THEN
          prog_val := LEAST(100, GREATEST(0, (meta_json->>'progress')::integer));
        END IF;

        UPDATE operations.work_orders
        SET
          job_system  = COALESCE(job_system, NULLIF(meta_json->>'jobSystem', '')),
          work_nature = COALESCE(work_nature, NULLIF(meta_json->>'workNature', '')),
          progress    = COALESCE(progress, prog_val)
        WHERE id = rec.id;
      END IF;
    EXCEPTION WHEN others THEN
      NULL;
    END;
  END LOOP;
END $$;

-- 5c. แกะแท็ก [WO:<uuid>] จาก hr.work_assignments.notes มาผูกเข้า operations.scheduled_jobs.work_order_id
DO $$
DECLARE
  rec RECORD;
  wo_uuid_text text;
BEGIN
  FOR rec IN
    SELECT scheduled_job_id, notes
    FROM hr.work_assignments
    WHERE scheduled_job_id IS NOT NULL
      AND notes ~ '\[WO:[0-9a-fA-F-]{36}\]'
  LOOP
    BEGIN
      wo_uuid_text := substring(rec.notes FROM '\[WO:([0-9a-fA-F-]{36})\]');
      IF wo_uuid_text IS NOT NULL THEN
        UPDATE operations.scheduled_jobs sj
        SET work_order_id = wo_uuid_text::uuid
        FROM operations.work_orders wo
        WHERE sj.id = rec.scheduled_job_id
          AND sj.work_order_id IS NULL
          AND wo.id = wo_uuid_text::uuid;
      END IF;
    EXCEPTION WHEN others THEN
      NULL;
    END;
  END LOOP;
END $$;

COMMIT;
