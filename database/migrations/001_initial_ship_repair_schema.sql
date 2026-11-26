-- ============================================================================
-- SHIP REPAIR OPERATIONS MANAGEMENT SYSTEM
-- PostgreSQL Database Migration: 001_initial_ship_repair_schema.sql
-- Compatible with PostgreSQL 13+ (PostgreSQL 14, 15, 16, 17)
-- ============================================================================

BEGIN;

-- Enable UUID Extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. SCHEMAS INITIALIZATION
-- ----------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS projects;
CREATE SCHEMA IF NOT EXISTS operations;
CREATE SCHEMA IF NOT EXISTS hr;
CREATE SCHEMA IF NOT EXISTS crm;

-- ----------------------------------------------------------------------------
-- 2. COMMON HELPER FUNCTIONS (Auto updated_at)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_current_timestamp_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 3. AUTH SCHEMA (Users & Authentication)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS auth.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(255),
  email VARCHAR(255) UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(50) NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth.user_roles (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES auth.roles(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, role_id)
);

-- ----------------------------------------------------------------------------
-- 4. CRM SCHEMA (Clients & Commercial Owners)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS crm.clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  company_name VARCHAR(255),
  email VARCHAR(255),
  phone VARCHAR(50),
  address TEXT,
  city VARCHAR(100),
  country VARCHAR(100) DEFAULT 'Thailand',
  website VARCHAR(255),
  industry VARCHAR(100) DEFAULT 'Maritime Transport',
  status VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('lead', 'prospect', 'active', 'inactive', 'churned')),
  pipeline_stage VARCHAR(50) NOT NULL DEFAULT 'qualified' CHECK (pipeline_stage IN ('new', 'contacted', 'qualified', 'proposal', 'negotiation', 'won', 'lost')),
  tags TEXT[],
  assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  deal_value NUMERIC(15, 2) DEFAULT 0.00,
  last_contact_date DATE,
  next_follow_up_date DATE,
  source VARCHAR(100),
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 5. PROJECTS SCHEMA (Vessels & Repair Projects)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS projects.vessels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL UNIQUE,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vessel_id UUID NOT NULL REFERENCES projects.vessels(id) ON DELETE CASCADE,
  client_id UUID REFERENCES crm.clients(id) ON DELETE SET NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  status VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('planning', 'active', 'on_hold', 'completed', 'cancelled')),
  priority VARCHAR(50) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  color VARCHAR(20) NOT NULL DEFAULT '#0f766e',
  start_date DATE,
  due_date DATE,
  budget NUMERIC(15, 2) DEFAULT 0.00,
  berth_arrival_date DATE,
  berth_departure_date DATE,
  port_name VARCHAR(255),
  owner_name VARCHAR(255),
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. HR SCHEMA (Technicians & Personnel)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS hr.team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  employee_code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  role_title_th VARCHAR(255) NOT NULL,
  role_title_en VARCHAR(255) NOT NULL,
  specialization_th VARCHAR(255),
  specialization_en VARCHAR(255),
  skills TEXT[],
  certifications TEXT[],
  phone VARCHAR(50),
  email VARCHAR(255),
  years_of_experience INTEGER DEFAULT 0,
  working_hours VARCHAR(50) NOT NULL DEFAULT '08:00 - 17:00',
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_technician BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. OPERATIONS SCHEMA (Work Orders, Work Types, Parts & Inspections)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS operations.work_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code INTEGER NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Sequence for Work Order Number (e.g. 000001, 000002)
CREATE SEQUENCE IF NOT EXISTS operations.work_order_number_seq START 1;

CREATE TABLE IF NOT EXISTS operations.work_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects.projects(id) ON DELETE CASCADE,
  work_type_id UUID REFERENCES operations.work_types(id) ON DELETE SET NULL,
  number VARCHAR(50) NOT NULL UNIQUE DEFAULT LPAD(nextval('operations.work_order_number_seq')::TEXT, 6, '0'),
  title VARCHAR(255) NOT NULL,
  description TEXT,
  type VARCHAR(50) NOT NULL DEFAULT 'other',
  job_system VARCHAR(100) CHECK (job_system IN (
    'electrical_electronic',
    'generator_power',
    'engine_room_pumps_auxiliary',
    'cooling',
    'water_maker',
    'plumbing',
    'cleaning',
    'others'
  )),
  work_nature VARCHAR(100) CHECK (work_nature IN (
    'service',
    'repair',
    'new_installation',
    'rebuild',
    'additional_work'
  )),
  priority VARCHAR(50) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status VARCHAR(50) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'on_hold', 'completed', 'cancelled')),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  asset_id UUID,
  assigned_to UUID REFERENCES hr.team_members(id) ON DELETE SET NULL,
  requested_by VARCHAR(255),
  schedule_start DATE NOT NULL,
  schedule_end DATE NOT NULL,
  billable BOOLEAN NOT NULL DEFAULT true,
  completed_date TIMESTAMPTZ,
  estimated_hours NUMERIC(8, 2) DEFAULT 0.00,
  actual_hours NUMERIC(8, 2) DEFAULT 0.00,
  estimated_cost NUMERIC(15, 2) DEFAULT 0.00,
  actual_cost NUMERIC(15, 2) DEFAULT 0.00,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Many-to-many relationship: Work Orders <-> Technicians
CREATE TABLE IF NOT EXISTS operations.work_order_technicians (
  work_order_id UUID NOT NULL REFERENCES operations.work_orders(id) ON DELETE CASCADE,
  technician_id UUID NOT NULL REFERENCES hr.team_members(id) ON DELETE CASCADE,
  PRIMARY KEY (work_order_id, technician_id)
);

-- Technician Shift Dispatches & Job Code assignment
CREATE TABLE IF NOT EXISTS hr.work_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_order_id UUID NOT NULL REFERENCES operations.work_orders(id) ON DELETE CASCADE,
  technician_id UUID NOT NULL REFERENCES hr.team_members(id) ON DELETE CASCADE,
  job_code VARCHAR(100) NOT NULL UNIQUE,
  role VARCHAR(50) NOT NULL DEFAULT 'mechanical' CHECK (role IN (
    'lead', 'mechanical', 'electrical', 'hydraulic', 'hull_welder', 'inspector', 'assistant'
  )),
  date DATE NOT NULL,
  start_time VARCHAR(10) NOT NULL DEFAULT '08:00',
  end_time VARCHAR(10) NOT NULL DEFAULT '17:00',
  hours NUMERIC(5, 2) NOT NULL DEFAULT 8.00,
  slot_type VARCHAR(50) NOT NULL DEFAULT 'full_day' CHECK (slot_type IN ('morning', 'afternoon', 'full_day', 'custom')),
  status VARCHAR(50) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'cancelled')),
  location VARCHAR(100),
  task_instruction TEXT,
  notes TEXT,
  check_in_time TIMESTAMPTZ,
  check_out_time TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Job Parts & Warehouse Requisitions
CREATE TABLE IF NOT EXISTS operations.job_parts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects.projects(id) ON DELETE CASCADE,
  work_order_id UUID REFERENCES operations.work_orders(id) ON DELETE SET NULL,
  part_name VARCHAR(255) NOT NULL,
  part_no VARCHAR(100),
  unit VARCHAR(50) NOT NULL DEFAULT 'ชิ้น',
  source VARCHAR(100) NOT NULL DEFAULT 'คลังสินค้าหลัก',
  status VARCHAR(50) NOT NULL DEFAULT 'planned' CHECK (status IN (
    'planned', 'requested', 'issued', 'used', 'returned', 'cancelled'
  )),
  quantity_planned NUMERIC(10, 2) NOT NULL DEFAULT 1.00,
  quantity_requested NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  quantity_issued NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  quantity_used NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  quantity_returned NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  unit_cost NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
  unit_sell NUMERIC(15, 2),
  total_cost NUMERIC(15, 2) DEFAULT 0.00,
  warehouse_requisition_no VARCHAR(100),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- QC Inspections
CREATE TABLE IF NOT EXISTS operations.qc_inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects.projects(id) ON DELETE CASCADE,
  work_order_id UUID REFERENCES operations.work_orders(id) ON DELETE SET NULL,
  inspection_number VARCHAR(50) NOT NULL UNIQUE,
  title VARCHAR(255) NOT NULL,
  type VARCHAR(50) NOT NULL CHECK (type IN ('incoming', 'process', 'final', 'safety', 'audit', 'product')),
  status VARCHAR(50) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'passed', 'failed', 'conditional', 'cancelled')),
  scheduled_date DATE NOT NULL,
  completed_date DATE,
  inspector_name VARCHAR(255) NOT NULL,
  overall_score NUMERIC(5, 2),
  findings TEXT,
  corrective_actions TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Field Technician Reports
CREATE TABLE IF NOT EXISTS operations.technician_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects.projects(id) ON DELETE CASCADE,
  work_order_id UUID REFERENCES operations.work_orders(id) ON DELETE SET NULL,
  report_number VARCHAR(50) NOT NULL UNIQUE,
  technician_id UUID REFERENCES hr.team_members(id) ON DELETE SET NULL,
  technician_name VARCHAR(255) NOT NULL,
  date DATE NOT NULL,
  hours_worked NUMERIC(6, 2) NOT NULL DEFAULT 8.00,
  overtime_hours NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
  work_description TEXT NOT NULL,
  findings TEXT,
  recommendations TEXT,
  status VARCHAR(50) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved')),
  photo_urls TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 8. INDEXES FOR HIGH QUERY PERFORMANCE
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_vessels_name ON projects.vessels(name);
CREATE INDEX IF NOT EXISTS idx_projects_vessel_id ON projects.projects(vessel_id);
CREATE INDEX IF NOT EXISTS idx_projects_client_id ON projects.projects(client_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects.projects(status);

CREATE INDEX IF NOT EXISTS idx_work_orders_project_id ON operations.work_orders(project_id);
CREATE INDEX IF NOT EXISTS idx_work_orders_status ON operations.work_orders(status);
CREATE INDEX IF NOT EXISTS idx_work_orders_work_type ON operations.work_orders(work_type_id);
CREATE INDEX IF NOT EXISTS idx_work_orders_schedules ON operations.work_orders(schedule_start, schedule_end);

CREATE INDEX IF NOT EXISTS idx_work_assignments_tech_date ON hr.work_assignments(technician_id, date);
CREATE INDEX IF NOT EXISTS idx_work_assignments_work_order ON hr.work_assignments(work_order_id);
CREATE INDEX IF NOT EXISTS idx_work_assignments_job_code ON hr.work_assignments(job_code);

CREATE INDEX IF NOT EXISTS idx_job_parts_project ON operations.job_parts(project_id);
CREATE INDEX IF NOT EXISTS idx_job_parts_work_order ON operations.job_parts(work_order_id);
CREATE INDEX IF NOT EXISTS idx_clients_status ON crm.clients(status);

-- ----------------------------------------------------------------------------
-- 9. AUTO-UPDATE TIMESTAMP TRIGGERS
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN
    SELECT schemaname || '.' || tablename
    FROM pg_tables
    WHERE schemaname IN ('auth', 'projects', 'operations', 'hr', 'crm')
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_set_updated_at ON %s;', t);
    EXECUTE format('CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON %s FOR EACH ROW EXECUTE FUNCTION public.set_current_timestamp_updated_at();', t);
  END LOOP;
END;
$$;

-- ----------------------------------------------------------------------------
-- 10. INITIAL SEED DATA (Standard Work Types & Technicians)
-- ----------------------------------------------------------------------------
INSERT INTO operations.work_types (code, name) VALUES
  (101, 'โอเวอร์ฮอลเครื่องยนต์หลัก (Main Engine Overhaul)'),
  (102, 'ระบบไฟฟ้าและเครื่องกำเนิดไฟ (Electrical & Generators)'),
  (103, 'ระบบไฮดรอลิกและหางเสือ (Hydraulics & Steering)'),
  (104, 'ตัวเรือและงานเชื่อมโครงสร้าง (Hull & Structural Welding)'),
  (105, 'ระบบปรับอากาศและท่อทางเดินน้ำ (HVAC & Marine Piping)'),
  (106, 'งานขัดพ่นทรายและทาสีใต้ท้องเรือ (Sandblasting & Antifouling)')
ON CONFLICT (code) DO NOTHING;

INSERT INTO hr.team_members (id, employee_code, name, role_title_th, role_title_en, specialization_th, specialization_en, skills, certifications, phone, email, years_of_experience) VALUES
  ('80882333-58a6-492c-8b04-e26d4e8ad3be', '2609261', 'ประเสริฐ ช่างกล (Prasert Mechanical)', 'หัวหน้าช่างเครื่องกลเรือ', 'Lead Marine Mechanical', 'ระบบขับเคลื่อนและเครื่องยนต์เรือ', 'Propulsion & Marine Engines', ARRAY['Shaft Alignment', 'Engine Overhaul', 'Propeller Seal', 'Stern Tube Inspection'], ARRAY['Marine Engine Class 1', 'SKF Shaft Alignment'], '+66 81 445 2819', 'm.technician@cirrus.local', 12),
  ('6b08aadd-86ab-42f4-84af-c8c76f382b0f', '2610101', 'สมชาย ไฮดรอลิก (Somchai Hydraulics)', 'ช่างระบบไฮดรอลิก & หางเสือ', 'Hydraulics & Steering Specialist', 'ระบบไฮดรอลิกเรือ หางเสือ และกว้านสมอ', 'Hydraulics, Steering & Winch Systems', ARRAY['Hydraulic Pump Rebuild', 'Valve Calibration', 'Hose Fabrication', 'Cylinder Reseal'], ARRAY['Parker Hydraulics Certified'], '+66 89 223 8810', 'yu.technician@cirrus.local', 6),
  ('1becbc4e-3577-4c25-994d-65be2f6ad328', '26061601', 'กิตติศักดิ์ ไฟฟ้า (Kittisak Electrical)', 'ช่างไฟฟ้า & อิเล็กทรอนิกส์เรือ', 'Marine Electrical & Automation', 'ระบบไฟกำลัง สวิตช์บอร์ด & เจนเนอเรเตอร์', 'Switchboards, Power & Generators', ARRAY['Generator Sync', 'Insulation Meggering', 'PLC Automation', 'Navigation Power'], ARRAY['Marine Electrical Engineer 2nd Class'], '+66 86 554 9912', 'bom.technician@cirrus.local', 9),
  ('a2dcc816-647a-4192-9f85-1573c559e408', '2610161', 'อนุชา ปรับอากาศ (Anucha Marine HVAC)', 'ช่างระบบปรับอากาศ & ท่อและวาล์ว', 'Marine HVAC & Piping Specialist', 'ระบบ Chiller, แอร์เรือ, ระบบท่อน้ำทะเล & ปั๊มสูบถ่าย', 'Marine HVAC, Cooling & Bilge Pumps', ARRAY['Marine Chiller Service', 'Pipe Fitting', 'Centrifugal Pump Overhaul'], ARRAY['Refrigerant Handling Certified'], '+66 84 771 3340', 'nii.technician@cirrus.local', 7),
  ('95bed314-8681-40aa-ac53-d37134d2567f', '26060601', 'ธนากร งานเชื่อม (Thanakorn Welding)', 'ช่างเชื่อมโครงสร้าง & ตัวเรือ', 'Marine Hull & Coded Welder', 'งานเชื่อมเหล็กและอะลูมิเนียมเรือ', 'Steel & Aluminum Hull Fabrication', ARRAY['SMAW/TIG Welding', 'Plate Renewal', 'Zinc Anode Fitting'], ARRAY['AWS Coded Welder'], '+66 82 334 1188', 'touch@cirrus.local', 10)
ON CONFLICT (employee_code) DO NOTHING;

COMMIT;
