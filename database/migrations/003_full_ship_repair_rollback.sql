-- ============================================================================
-- CIRRUS MARINE EMS - ROLLBACK SCRIPT FOR FULL MIGRATION 003
-- File: 003_full_ship_repair_rollback.sql
-- Description: Safely reverts all objects created in 003_full_ship_repair_migration.sql
-- ============================================================================

BEGIN;

-- 1. Drop view
DROP VIEW IF EXISTS operations.v_technician_dispatches;

-- 2. Drop trigger & function
DROP TRIGGER IF EXISTS trg_work_assignments_updated_at ON hr.work_assignments;
DROP FUNCTION IF EXISTS hr.set_work_assignments_updated_at();

-- 3. Drop junction table & indexes
DROP TABLE IF EXISTS operations.work_order_technicians;

DROP INDEX IF EXISTS hr.idx_work_assignments_job_code;
DROP INDEX IF EXISTS hr.idx_work_assignments_collision_lookup;
DROP INDEX IF EXISTS hr.idx_work_assignments_wo_lookup;

-- 4. Revert columns added to hr.work_assignments
ALTER TABLE hr.work_assignments
  DROP CONSTRAINT IF EXISTS uq_work_assignments_job_code,
  DROP CONSTRAINT IF EXISTS chk_work_assignments_slot_type,
  DROP CONSTRAINT IF EXISTS chk_work_assignments_status,
  DROP COLUMN IF EXISTS job_code,
  DROP COLUMN IF EXISTS shift_date,
  DROP COLUMN IF EXISTS start_time,
  DROP COLUMN IF EXISTS end_time,
  DROP COLUMN IF EXISTS hours,
  DROP COLUMN IF EXISTS slot_type,
  DROP COLUMN IF EXISTS role,
  DROP COLUMN IF EXISTS location,
  DROP COLUMN IF EXISTS task_instruction,
  DROP COLUMN IF EXISTS status,
  DROP COLUMN IF EXISTS check_in_time,
  DROP COLUMN IF EXISTS check_out_time,
  DROP COLUMN IF EXISTS updated_at;

-- 5. Revert columns added to operations.work_orders
ALTER TABLE operations.work_orders
  DROP CONSTRAINT IF EXISTS chk_work_orders_progress_range,
  DROP COLUMN IF EXISTS progress;

COMMIT;
