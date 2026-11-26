-- ============================================================================
-- CIRRUS MARINE EMS - SHIP REPAIR SYSTEM FULL MIGRATION
-- File: 003_full_ship_repair_migration.sql
-- Description:
--   ชุด Migration แบบสมบูรณ์ รวมทุกสิ่งที่สร้างและพัฒนาในระบบ Ship Repair System
--   เพื่อนำไปติดตั้งต่อยอดบนฐานข้อมูลหลักของ Cirrus Marine EMS (schema_dump_42with_data.sql)
--
-- ครอบคลุมฟังก์ชันทั้งหมด:
--   1. Work Orders Extensions (Progress 0-100%, Job System, Work Nature, Assigned To)
--   2. Technician Dispatch & Job Code System (Job Code, กะเวลา 08:00-17:00, ตำแหน่งบนเรือ, คำสั่งงาน)
--   3. Many-to-Many Work Order Technicians Junction Table
--   4. Performance & Collision Detection Indexes (ระบบตรวจตารางงานชนกัน & ค้นหา Job Code ทันที)
--   5. Consolidated View: operations.v_technician_dispatches (รวมข้อมูลงาน เรือ และช่าง พร้อมใช้ทำ API)
--   6. Auto-updated Trigger Functions
--
-- ความปลอดภัย (Enterprise Safety):
--   - Wrapped in a single BEGIN ... COMMIT transaction
--   - 100% IDEMPOTENT (รันซ้ำได้ปลอดภัย ไม่ฟ้อง Error ด้วย IF NOT EXISTS)
--   - ไม่ลบข้อมูลเดิม ไม่กระทบตารางเดิมของบริษัท
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. OPERATIONS SCHEMA: WORK ORDERS ENHANCEMENTS
-- ----------------------------------------------------------------------------

-- 1.1 เพิ่มคอลัมน์ progress (0 - 100%) ในตาราง operations.work_orders
ALTER TABLE operations.work_orders
  ADD COLUMN IF NOT EXISTS progress INTEGER DEFAULT 0;

-- เพิ่ม Check constraint ให้ progress อยู่ระหว่าง 0 - 100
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

-- 1.2 ตรวจสอบให้แน่ใจว่าคอลัมน์ assigned_to เชื่อมโยงกับ core.users
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'operations' 
      AND table_name = 'work_orders' 
      AND column_name = 'assigned_to'
  ) THEN
    ALTER TABLE operations.work_orders 
      ADD COLUMN assigned_to UUID REFERENCES core.users(id) ON DELETE SET NULL;
  END IF;
END $$;


-- ----------------------------------------------------------------------------
-- 2. HR SCHEMA: TECHNICIAN DISPATCH & JOB CODE SYSTEM
-- ----------------------------------------------------------------------------

-- 2.1 เพิ่มคอลัมน์ใน hr.work_assignments สำหรับระบบ Job Code และกะการทำงาน
ALTER TABLE hr.work_assignments
  ADD COLUMN IF NOT EXISTS job_code VARCHAR(100),
  ADD COLUMN IF NOT EXISTS shift_date DATE DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS start_time VARCHAR(10) DEFAULT '08:00',
  ADD COLUMN IF NOT EXISTS end_time VARCHAR(10) DEFAULT '17:00',
  ADD COLUMN IF NOT EXISTS hours NUMERIC(5, 2) DEFAULT 8.00,
  ADD COLUMN IF NOT EXISTS slot_type VARCHAR(50) DEFAULT 'full_day',
  ADD COLUMN IF NOT EXISTS role VARCHAR(50) DEFAULT 'mechanical',
  ADD COLUMN IF NOT EXISTS location VARCHAR(100) DEFAULT 'main_engine_room',
  ADD COLUMN IF NOT EXISTS task_instruction TEXT,
  ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'scheduled',
  ADD COLUMN IF NOT EXISTS check_in_time TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS check_out_time TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 2.2 เพิ่ม UNIQUE constraint สำหรับ job_code (ป้องกันรหัสงานซ้ำกันในระบบ)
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

-- 2.3 เพิ่ม CHECK constraint สำหรับ slot_type (กะมาตรฐาน)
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

-- 2.4 เพิ่ม CHECK constraint สำหรับสถานะการมอบหมายงาน
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'chk_work_assignments_status' 
      AND conrelid = 'hr.work_assignments'::regclass
  ) THEN
    ALTER TABLE hr.work_assignments 
      ADD CONSTRAINT chk_work_assignments_status 
      CHECK (status IN ('scheduled', 'in_progress', 'completed', 'cancelled'));
  END IF;
END $$;


-- ----------------------------------------------------------------------------
-- 3. OPERATIONS SCHEMA: WORK ORDER TECHNICIANS (MANY-TO-MANY JUNCTION)
-- ----------------------------------------------------------------------------

-- ตารางลงทะเบียนช่างประจำใบสั่งงาน (กรณี 1 ใบสั่งงานมีช่างหลายคนร่วมปฏิบัติงาน)
CREATE TABLE IF NOT EXISTS operations.work_order_technicians (
  work_order_id UUID NOT NULL REFERENCES operations.work_orders(id) ON DELETE CASCADE,
  technician_id UUID NOT NULL REFERENCES core.users(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (work_order_id, technician_id)
);

ALTER TABLE operations.work_order_technicians OWNER TO postgres;


-- ----------------------------------------------------------------------------
-- 4. PERFORMANCE & SCHEDULE COLLISION INDEXES
-- ----------------------------------------------------------------------------

-- 4.1 Index ค้นหา Job Code รวดเร็ว สำหรับช่างสแกน QR Code / พิมพ์รหัสเข้างาน
CREATE INDEX IF NOT EXISTS idx_work_assignments_job_code 
  ON hr.work_assignments (job_code);

-- 4.2 Index สำหรับระบบ Collision Detection (เช็คคิวงานชนกันของช่างคนเดียวกันในวันและเวลานั้น)
CREATE INDEX IF NOT EXISTS idx_work_assignments_collision_lookup 
  ON hr.work_assignments (user_id, shift_date, start_time, end_time) 
  WHERE status != 'cancelled';

-- 4.3 Index สำหรับดึงรายการช่างและกะงานทั้งหมดใต้ Work Order
CREATE INDEX IF NOT EXISTS idx_work_assignments_wo_lookup 
  ON hr.work_assignments (work_order_id, status);

-- 4.4 Index สำหรับค้นหางานทั้งหมดที่เป็นของช่างคนนั้น
CREATE INDEX IF NOT EXISTS idx_wo_technicians_tech_id 
  ON operations.work_order_technicians (technician_id);


-- ----------------------------------------------------------------------------
-- 5. TRIGGER FOR AUTO-UPDATING updated_at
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


-- ----------------------------------------------------------------------------
-- 6. CONSOLIDATED VIEW: operations.v_technician_dispatches
-- View รวมข้อมูลกะงาน, ใบสั่งงาน, เรือ และชื่อช่าง ให้ฝั่ง Backend นำไปทำ API ได้ทันที
-- ----------------------------------------------------------------------------

CREATE OR REPLACE VIEW operations.v_technician_dispatches AS
SELECT 
  wa.id AS dispatch_id,
  wa.job_code,
  wa.work_order_id,
  wo.number AS work_order_number,
  wo.title AS work_order_title,
  wo.priority AS work_order_priority,
  wo.status AS work_order_status,
  wo.project_id,
  p.name AS project_name,
  v.id AS vessel_id,
  v.name AS vessel_name,
  wa.user_id AS technician_id,
  u.name AS technician_name,
  u.email AS technician_email,
  u.phone AS technician_phone,
  wa.shift_date AS date,
  wa.start_time,
  wa.end_time,
  wa.hours,
  wa.slot_type,
  wa.role,
  wa.location,
  wa.task_instruction,
  wa.status AS dispatch_status,
  wa.check_in_time,
  wa.check_out_time,
  wa.created_at,
  wa.updated_at
FROM hr.work_assignments wa
JOIN operations.work_orders wo ON wa.work_order_id = wo.id
LEFT JOIN projects.projects p ON wo.project_id = p.id
LEFT JOIN fleet.vessels v ON p.vessel_id = v.id
LEFT JOIN core.users u ON wa.user_id = u.id;

ALTER VIEW operations.v_technician_dispatches OWNER TO postgres;

COMMIT;

-- ============================================================================
-- VERIFICATION QUERY
-- ============================================================================
-- SELECT * FROM operations.v_technician_dispatches LIMIT 5;
