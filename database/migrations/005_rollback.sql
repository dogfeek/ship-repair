-- ============================================================================
-- Rollback 005: Reverts 005_ship_repair_phase3_native_columns.sql
-- ============================================================================

BEGIN;

DROP INDEX IF EXISTS hr.idx_work_assignments_shift_date;
ALTER TABLE hr.work_assignments
  DROP COLUMN IF EXISTS location,
  DROP COLUMN IF EXISTS end_time,
  DROP COLUMN IF EXISTS start_time,
  DROP COLUMN IF EXISTS shift_date;

DROP INDEX IF EXISTS operations.idx_scheduled_jobs_work_order;
ALTER TABLE operations.scheduled_jobs
  DROP COLUMN IF EXISTS work_order_id;

ALTER TABLE operations.work_orders
  DROP COLUMN IF EXISTS progress,
  DROP COLUMN IF EXISTS work_nature,
  DROP COLUMN IF EXISTS job_system;

DROP TRIGGER IF EXISTS trg_technician_profiles_set_updated_at ON hr.technician_profiles;
DROP TABLE IF EXISTS hr.technician_profiles;

COMMIT;
