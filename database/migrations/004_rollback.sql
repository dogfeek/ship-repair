-- ============================================================================
-- ROLLBACK FOR 004_db_first_alignment.sql (v49)
-- ============================================================================

BEGIN;

DROP FUNCTION IF EXISTS operations.cancel_or_delete_work_order(UUID);

DROP TRIGGER IF EXISTS trg_work_assignments_no_overlap ON hr.work_assignments;
DROP FUNCTION IF EXISTS hr.prevent_work_assignment_overlap();
ALTER TABLE hr.work_assignments DROP CONSTRAINT IF EXISTS chk_work_assignments_time_order;
DROP INDEX IF EXISTS hr.idx_work_assignments_user_date;
DROP INDEX IF EXISTS hr.uq_work_assignments_user_wo_unscheduled;

ALTER TABLE hr.work_assignments
  DROP COLUMN IF EXISTS shift_date,
  DROP COLUMN IF EXISTS start_time,
  DROP COLUMN IF EXISTS end_time,
  DROP COLUMN IF EXISTS hours,
  DROP COLUMN IF EXISTS slot_type,
  DROP COLUMN IF EXISTS location,
  DROP COLUMN IF EXISTS task_description,
  DROP COLUMN IF EXISTS status;

-- Restore original v49 unique index
CREATE UNIQUE INDEX IF NOT EXISTS uq_work_assignments_user_work_order
  ON hr.work_assignments USING btree (user_id, work_order_id)
  WHERE (work_order_id IS NOT NULL);

ALTER TABLE core.employees
  DROP COLUMN IF EXISTS role_title_th,
  DROP COLUMN IF EXISTS role_title_en,
  DROP COLUMN IF EXISTS specialization_th,
  DROP COLUMN IF EXISTS specialization_en,
  DROP COLUMN IF EXISTS skills,
  DROP COLUMN IF EXISTS years_of_experience,
  DROP COLUMN IF EXISTS working_hours;

ALTER TABLE projects.projects DROP CONSTRAINT IF EXISTS chk_projects_dates_within_berth;

COMMIT;
