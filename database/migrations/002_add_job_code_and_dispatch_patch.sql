-- ============================================================================
-- CIRRUS MARINE EMS - MIGRATION PATCH
-- File: 002_add_job_code_and_dispatch_patch.sql
-- Target Database: Cirrus Marine EMS Master Database (schema_dump_42with_data.sql)
-- Compatible with: PostgreSQL 13, 14, 15, 16, 17, 18+
-- Description:
--   Extends existing tables in Master Database to support:
--   1. Unique Technician Job Codes (e.g. JC-261126-0014-M01) for Mobile Login & Check-in
--   2. Shift Scheduling & Working Hours (08:00 - 17:00, Full Day / Morning / Afternoon / Custom)
--   3. Vessel Work Locations & Task Instructions
--   4. Work Order Progress (0 - 100%)
--   5. Many-to-many Work Order <-> Technicians junction table
--   6. High-performance indexes for schedule collision detection
--
-- Safety:
--   - 100% IDEMPOTENT (Can be safely executed multiple times without errors)
--   - Wrapped in a single BEGIN ... COMMIT transaction
--   - Non-destructive (Does NOT drop or alter existing columns or data)
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. EXTEND hr.work_assignments (Add Job Code & Shift Scheduling)
-- ----------------------------------------------------------------------------

-- Add Job Code (Unique identifier for mobile technician check-in and daily reporting)
ALTER TABLE hr.work_assignments
  ADD COLUMN IF NOT EXISTS job_code VARCHAR(100),
  ADD COLUMN IF NOT EXISTS shift_date DATE DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS start_time VARCHAR(10) DEFAULT '08:00',
  ADD COLUMN IF NOT EXISTS end_time VARCHAR(10) DEFAULT '17:00',
  ADD COLUMN IF NOT EXISTS hours NUMERIC(5, 2) DEFAULT 8.00,
  ADD COLUMN IF NOT EXISTS slot_type VARCHAR(50) DEFAULT 'full_day',
  ADD COLUMN IF NOT EXISTS location VARCHAR(100) DEFAULT 'main_engine_room',
  ADD COLUMN IF NOT EXISTS task_instruction TEXT,
  ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'scheduled',
  ADD COLUMN IF NOT EXISTS check_in_time TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS check_out_time TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Add UNIQUE constraint on job_code if not already present
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'uq_work_assignments_job_code' 
      AND conrelid = 'hr.work_assignments'::regclass
  ) THEN
    ALTER TABLE hr.work_assignments 
      ADD CONSTRAINT uq_work_assignments_job_code UNIQUE (job_code);
  END IF;
END $$;

-- Add CHECK constraint on slot_type
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'chk_work_assignments_slot_type' 
      AND conrelid = 'hr.work_assignments'::regclass
  ) THEN
    ALTER TABLE hr.work_assignments 
      ADD CONSTRAINT chk_work_assignments_slot_type 
      CHECK (slot_type IN ('morning', 'afternoon', 'full_day', 'custom'));
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. EXTEND operations.work_orders (Add Progress Percentage)
-- ----------------------------------------------------------------------------

ALTER TABLE operations.work_orders
  ADD COLUMN IF NOT EXISTS progress INTEGER DEFAULT 0;

-- Add check constraint for progress range (0 - 100%)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'chk_work_orders_progress_range' 
      AND conrelid = 'operations.work_orders'::regclass
  ) THEN
    ALTER TABLE operations.work_orders 
      ADD CONSTRAINT chk_work_orders_progress_range 
      CHECK (progress >= 0 AND progress <= 100);
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. CREATE operations.work_order_technicians (Junction Table)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS operations.work_order_technicians (
  work_order_id UUID NOT NULL REFERENCES operations.work_orders(id) ON DELETE CASCADE,
  technician_id UUID NOT NULL REFERENCES core.users(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (work_order_id, technician_id)
);

ALTER TABLE operations.work_order_technicians OWNER TO postgres;

-- ----------------------------------------------------------------------------
-- 4. PERFORMANCE & CONFLICT DETECTION INDEXES
-- ----------------------------------------------------------------------------

-- Fast Job Code lookup for mobile app QR scan & login
CREATE INDEX IF NOT EXISTS idx_work_assignments_job_code 
  ON hr.work_assignments (job_code);

-- Ultra-fast Schedule Collision Detection (Check if technician is already booked on date/time)
CREATE INDEX IF NOT EXISTS idx_work_assignments_collision_lookup 
  ON hr.work_assignments (user_id, shift_date, start_time, end_time) 
  WHERE status != 'cancelled';

-- Index for fetching all dispatches under a work order
CREATE INDEX IF NOT EXISTS idx_work_assignments_wo_lookup 
  ON hr.work_assignments (work_order_id, status);

-- Index for technician work order assignments
CREATE INDEX IF NOT EXISTS idx_wo_technicians_tech_id 
  ON operations.work_order_technicians (technician_id);

-- ----------------------------------------------------------------------------
-- 5. AUTOMATIC TRIGGER FOR updated_at
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION hr.set_work_assignments_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_work_assignments_updated_at ON hr.work_assignments;
CREATE TRIGGER trg_work_assignments_updated_at
  BEFORE UPDATE ON hr.work_assignments
  FOR EACH ROW
  EXECUTE FUNCTION hr.set_work_assignments_updated_at();

COMMIT;

-- ============================================================================
-- VERIFICATION QUERY (Run this after migration to verify columns)
-- ============================================================================
-- SELECT column_name, data_type, column_default 
-- FROM information_schema.columns 
-- WHERE table_schema = 'hr' AND table_name = 'work_assignments'
--   AND column_name IN ('job_code', 'shift_date', 'start_time', 'end_time', 'hours', 'slot_type', 'location', 'task_instruction');
