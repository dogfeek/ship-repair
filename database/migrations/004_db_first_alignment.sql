-- ============================================================================
-- CIRRUS MARINE EMS - SHIP REPAIR SYSTEM DB-FIRST ALIGNMENT MIGRATION (v49)
-- File: 004_db_first_alignment.sql
-- Verified against: schema_dump_49with_data.sql (PostgreSQL v49)
-- Description:
--   ชุด Migration ที่ปรับให้ตรงกับโครงสร้างจริงของฐานข้อมูล v49 100%:
--     1. projects.projects: เพิ่ม CHECK chk_projects_dates_within_berth
--        (ตัด chk_projects_berth_order ออกเพราะซ้ำกับ chk_projects_berth_departure_after_arrival)
--     2. core.employees: เพิ่มคอลัมน์โปรไฟล์ช่าง (role_title_th/en, specialization_th/en,
--        skills, years_of_experience, working_hours) เนื่องจาก v49 ใช้ core.employees แทน hr.team_members
--     3. hr.work_assignments: เพิ่มคอลัมน์กะงาน/คำสั่งงาน (shift_date, start_time,
--        end_time, hours, slot_type, location, task_description, status; ใช้ assignment_role เดิม)
--        + DROP INDEX hr.uq_work_assignments_user_work_order
--        + Partial Unique Index กันแถวซ้ำเมื่อไม่ได้ส่ง shift_date
--        + CHECK start_time < end_time + Trigger ป้องกันเวลาซ้อนทับ (ใช้ user_id)
--     4. operations.cancel_or_delete_work_order(UUID): ลบหรือเปลี่ยนเป็น 'cancelled'
--        อย่างปลอดภัยเมื่อมี hr.work_sessions ผูกอยู่ (กัน chk_work_sessions_one_target)
--
-- หมายเหตุ:
--   - ตัดส่วน operations.work_orders ออก (v49 มี estimated_hours, estimated_cost, actual_cost และ CHECK อยู่แล้ว)
--   - ตัดส่วน inventory.warehouse_items & operations.job_parts ออก (v49 มี inventory.items +
--     operations.job_parts + trg_job_parts_stock_movement แบบ Ledger ครบอยู่แล้ว)
--   - Wrapped in BEGIN ... COMMIT | 100% Idempotent
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. PROJECTS.PROJECTS: PROJECT TIMELINE WITHIN BERTH DATES
-- ----------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_projects_dates_within_berth'
      AND conrelid = 'projects.projects'::regclass
  ) THEN
    ALTER TABLE projects.projects
      ADD CONSTRAINT chk_projects_dates_within_berth
      CHECK (
        (berth_arrival_date IS NULL OR start_date IS NULL OR start_date >= berth_arrival_date)
        AND (berth_departure_date IS NULL OR start_date IS NULL OR start_date <= berth_departure_date)
        AND (berth_arrival_date IS NULL OR due_date IS NULL OR due_date >= berth_arrival_date)
        AND (berth_departure_date IS NULL OR due_date IS NULL OR due_date <= berth_departure_date)
      )
      NOT VALID;
  END IF;
END $$;


-- ----------------------------------------------------------------------------
-- 2. CORE.EMPLOYEES: ACTIVE TECHNICIAN PROFILE COLUMNS
-- ----------------------------------------------------------------------------

ALTER TABLE core.employees
  ADD COLUMN IF NOT EXISTS role_title_th VARCHAR(150),
  ADD COLUMN IF NOT EXISTS role_title_en VARCHAR(150),
  ADD COLUMN IF NOT EXISTS specialization_th TEXT,
  ADD COLUMN IF NOT EXISTS specialization_en TEXT,
  ADD COLUMN IF NOT EXISTS skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS years_of_experience SMALLINT,
  ADD COLUMN IF NOT EXISTS working_hours VARCHAR(50) NOT NULL DEFAULT '08:00 - 17:00';


-- ----------------------------------------------------------------------------
-- 3. HR.WORK_ASSIGNMENTS: MULTI-SHIFT SUPPORT & NON-OVERLAPPING GUARD (user_id)
-- ----------------------------------------------------------------------------

ALTER TABLE hr.work_assignments
  ADD COLUMN IF NOT EXISTS shift_date DATE,
  ADD COLUMN IF NOT EXISTS start_time VARCHAR(5),
  ADD COLUMN IF NOT EXISTS end_time VARCHAR(5),
  ADD COLUMN IF NOT EXISTS hours NUMERIC(5, 2),
  ADD COLUMN IF NOT EXISTS slot_type VARCHAR(20) NOT NULL DEFAULT 'custom',
  ADD COLUMN IF NOT EXISTS location VARCHAR(80) NOT NULL DEFAULT 'main_engine_room',
  ADD COLUMN IF NOT EXISTS task_description TEXT,
  ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'scheduled';

-- In v49, uq_work_assignments_user_work_order is a UNIQUE INDEX (not a table constraint)
DROP INDEX IF EXISTS hr.uq_work_assignments_user_work_order;

-- Prevent duplicate rows when external callers omit shift_date (shift_date IS NULL),
-- while allowing multiple scheduled shifts per (user_id, work_order_id) when shift_date is set
CREATE UNIQUE INDEX IF NOT EXISTS uq_work_assignments_user_wo_unscheduled
  ON hr.work_assignments (user_id, work_order_id)
  WHERE work_order_id IS NOT NULL AND shift_date IS NULL;

CREATE INDEX IF NOT EXISTS idx_work_assignments_user_date
  ON hr.work_assignments (user_id, shift_date);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_work_assignments_time_order'
      AND conrelid = 'hr.work_assignments'::regclass
  ) THEN
    ALTER TABLE hr.work_assignments
      ADD CONSTRAINT chk_work_assignments_time_order
      CHECK (start_time IS NULL OR end_time IS NULL OR start_time < end_time)
      NOT VALID;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION hr.prevent_work_assignment_overlap()
RETURNS TRIGGER AS $$
DECLARE
  v_conflict RECORD;
BEGIN
  IF NEW.status = 'cancelled' OR NEW.user_id IS NULL OR NEW.shift_date IS NULL OR NEW.start_time IS NULL OR NEW.end_time IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.start_time >= NEW.end_time THEN
    RAISE EXCEPTION 'เวลาเริ่มงาน (%) ต้องมาก่อนเวลาเสร็จงาน (%)', NEW.start_time, NEW.end_time;
  END IF;

  SELECT id, work_order_id, start_time, end_time
    INTO v_conflict
    FROM hr.work_assignments
   WHERE id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
     AND user_id = NEW.user_id
     AND shift_date = NEW.shift_date
     AND status <> 'cancelled'
     AND start_time IS NOT NULL
     AND end_time IS NOT NULL
     AND start_time < NEW.end_time
     AND NEW.start_time < end_time
   LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION 'ตารางงานชนกัน: ช่างมีคิวงานวันที่ % เวลา % - % น. อยู่แล้ว',
      NEW.shift_date, v_conflict.start_time, v_conflict.end_time
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_work_assignments_no_overlap ON hr.work_assignments;
CREATE TRIGGER trg_work_assignments_no_overlap
  BEFORE INSERT OR UPDATE ON hr.work_assignments
  FOR EACH ROW
  EXECUTE FUNCTION hr.prevent_work_assignment_overlap();


-- ----------------------------------------------------------------------------
-- 4. SAFE WORK ORDER DELETE OR CANCEL FUNCTION (chk_work_sessions_one_target)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION operations.cancel_or_delete_work_order(p_work_order_id UUID)
RETURNS TEXT AS $$
DECLARE
  v_has_sessions BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM hr.work_sessions WHERE work_order_id = p_work_order_id
  ) INTO v_has_sessions;

  IF v_has_sessions THEN
    UPDATE operations.work_orders
       SET status = 'cancelled', updated_at = NOW()
     WHERE id = p_work_order_id;
    RETURN 'cancelled';
  ELSE
    DELETE FROM operations.work_orders WHERE id = p_work_order_id;
    RETURN 'deleted';
  END IF;
END;
$$ LANGUAGE plpgsql;

COMMIT;
