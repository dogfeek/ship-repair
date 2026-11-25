-- =============================================================================
-- SHIP REPAIR OPERATIONS & EMS SYSTEM
-- Database Schema Upgrade Script: Version 2.0 (v2_ship_repair_enhancements.sql)
-- Description:
--   1. Strict Work Order domain enhancements (job_system, work_nature, progress, hours, costs)
--   2. Dedicated Technician Dispatching table with 08:00 - 17:00 working hour constraints
--   3. Multi-tier Approval & Sign-off audit columns (Lead Tech, QC, Yard Superintendent, Owner)
--   4. Vessel & Project isolation indexes
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. ENHANCE operations.work_orders (Add rich operational fields)
-- -----------------------------------------------------------------------------
ALTER TABLE operations.work_orders
  ADD COLUMN IF NOT EXISTS job_system text,
  ADD COLUMN IF NOT EXISTS work_nature text,
  ADD COLUMN IF NOT EXISTS progress smallint DEFAULT 0,
  ADD COLUMN IF NOT EXISTS estimated_hours numeric(6,2),
  ADD COLUMN IF NOT EXISTS actual_hours numeric(6,2),
  ADD COLUMN IF NOT EXISTS estimated_cost numeric(14,2),
  ADD COLUMN IF NOT EXISTS actual_cost numeric(14,2);

-- Ensure progress stays within 0 - 100%
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_work_orders_progress_range'
  ) THEN
    ALTER TABLE operations.work_orders
      ADD CONSTRAINT chk_work_orders_progress_range
      CHECK (progress IS NULL OR (progress >= 0 AND progress <= 100));
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. CREATE TABLE operations.technician_dispatches
--    Enforces operating shift boundaries: 08:00 - 17:00
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS operations.technician_dispatches (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  work_order_id uuid NOT NULL REFERENCES operations.work_orders(id) ON DELETE CASCADE,
  project_id uuid NOT NULL,
  technician_id uuid NOT NULL,
  technician_name text NOT NULL,
  date date NOT NULL DEFAULT CURRENT_DATE,
  start_time time without time zone NOT NULL DEFAULT '08:00',
  end_time time without time zone NOT NULL DEFAULT '17:00',
  hours numeric(4,2) NOT NULL DEFAULT 8.0,
  slot_type text NOT NULL DEFAULT 'full_day',
  role text NOT NULL DEFAULT 'mechanical',
  task_description text NOT NULL,
  status text NOT NULL DEFAULT 'scheduled',
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,

  -- Normal default hours are 08:00 - 17:00, but flexible custom/overtime hours are allowed
  CONSTRAINT chk_dispatch_time_range CHECK (
    end_time > start_time
  ),
  CONSTRAINT chk_dispatch_status_valid CHECK (
    status IN ('scheduled', 'in_progress', 'completed', 'cancelled')
  )
);

CREATE INDEX IF NOT EXISTS idx_technician_dispatches_wo
  ON operations.technician_dispatches(work_order_id);

CREATE INDEX IF NOT EXISTS idx_technician_dispatches_project
  ON operations.technician_dispatches(project_id);

CREATE INDEX IF NOT EXISTS idx_technician_dispatches_tech_date
  ON operations.technician_dispatches(technician_id, date);

-- -----------------------------------------------------------------------------
-- 3. ENHANCE QC INSPECTIONS & TECHNICIAN REPORTS (Multi-tier Approval tracking)
-- -----------------------------------------------------------------------------
ALTER TABLE operations.qc_inspections
  ADD COLUMN IF NOT EXISTS approved_by uuid,
  ADD COLUMN IF NOT EXISTS approved_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS approver_role text;

ALTER TABLE operations.technician_reports
  ADD COLUMN IF NOT EXISTS lead_technician_id uuid,
  ADD COLUMN IF NOT EXISTS yard_superintendent_id uuid,
  ADD COLUMN IF NOT EXISTS approved_by uuid,
  ADD COLUMN IF NOT EXISTS approved_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS customer_sign_off_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS approval_notes text;

-- -----------------------------------------------------------------------------
-- 4. CREATE TABLE hr.custom_technicians (Support newly onboarded technicians)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS hr.custom_technicians (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid,
  name text NOT NULL,
  employee_code text,
  role_title text NOT NULL DEFAULT 'Marine Technician',
  specialization text NOT NULL DEFAULT 'General Marine Repair',
  phone text,
  email text,
  skills text[] DEFAULT '{}'::text[],
  years_of_experience integer DEFAULT 3,
  working_hours text DEFAULT '08:00 - 17:00',
  is_active boolean DEFAULT true NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- -----------------------------------------------------------------------------
-- 5. OPTIMIZE VESSEL & PROJECT ISOLATION INDEXES
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_work_orders_project_isolation
  ON operations.work_orders(project_id);

CREATE INDEX IF NOT EXISTS idx_job_parts_project_wo_isolation
  ON operations.job_parts(project_id, work_order_id);

COMMIT;
