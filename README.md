<div align="center">

# ⚓ Ship Repair Operations System (`ship-repair-frontend`)

**ระบบบริหารจัดการงานซ่อมบำรุงเรือครบวงจรสำหรับอู่ซ่อมเรือ Cirrus Marine**  
เชื่อมต่อกับ **EMS Backend (NestJS REST API + PostgreSQL)** แบบ Real-time ทั้งระบบ

![React](https://img.shields.io/badge/React-19.2-0b1f3a?style=flat-square&logo=react&logoColor=2dd4bf)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-0b1f3a?style=flat-square&logo=typescript&logoColor=2dd4bf)
![Vite](https://img.shields.io/badge/Vite-7.3-0b1f3a?style=flat-square&logo=vite&logoColor=2dd4bf)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-0b1f3a?style=flat-square&logo=tailwindcss&logoColor=2dd4bf)
![TanStack Query](https://img.shields.io/badge/TanStack_Query-v5-0b1f3a?style=flat-square)
![Vercel](https://img.shields.io/badge/Deploy-Vercel-0b1f3a?style=flat-square&logo=vercel&logoColor=2dd4bf)

</div>

---

## ภาพรวมระบบ (Overview)

`ship-repair-frontend` คือเว็บพอร์ทัลหลักสำหรับทีมบริหารและปฏิบัติการอู่ซ่อมเรือ ครอบคลุมตั้งแต่ทะเบียนเรือ โครงการซ่อมเรือ ใบสั่งงาน (Work Orders) การจัดตารางจ่ายงานช่างแบบ Timeline การเบิก–คืนอะไหล่กับคลังสินค้ากลาง ไปจนถึงการตรวจรับรายงานภาคสนามและรูปถ่ายจากแอปมือถือของช่าง

- **Single Source of Truth:** ดึงและบันทึกข้อมูลผ่าน REST API ทั้งหมด (ไม่มี `localStorage` sidecar สำหรับข้อมูลธุรกิจ)
- **Unified Auth & RBAC:** ใช้ระบบล็อกอินร่วมกับ `ems-backend` (`ems_sso` cookie + Bearer Token) พร้อมสิทธิ์รายหน้าและรายปุ่ม (`src/lib/permissions.ts`)
- **Design System:** ใช้ธีม **Cirrus Marine 60/30/10** (`#0b1f3a` Deep Navy, `#0d9488` / `#2dd4bf` Teal, `#f6f8fa` Off-white) และรองรับ **2 ภาษา (TH / EN)** แบบ Real-time

---

## ความสามารถหลัก (Key Features)

| หมวดงาน | รายละเอียดความสามารถ |
|---|---|
| **เรือ โครงการ & ใบสั่งงาน** | จัดการทะเบียนเรือ, โครงการซ่อม, ใบเสนอราคาอ้างอิง (`Quotations`), และล็อกกรอบเวลา 3 ระดับ (`เรือเข้า-ออกท่า → โครงการ → ใบสั่งงาน → วันจ่ายงานช่าง`) |
| **จ่ายงานช่าง & Timeline** | กระดาน `TechnicianTimelineBoard` รองรับหลายกะต่อวัน, ตรวจเวลาชนกันอัตโนมัติ, แสดงสถานะวันลา (`Leave Guard`), และดึงเวลาลงงานจริง (`Work Sessions`) |
| **เบิก–คืนอะไหล่คลังสินค้า** | เชื่อม Cloud Warehouse API (`/inventory/items`, `/inventory/requisitions`, `/inventory/returns`), แสดงยอดคงเหลือจริง, นโยบายการคืน, รูปหลักฐาน, และเมนูแยก **`เบิก–คืนอะไหล่`** แบบ 2 ชั้นตามใบสั่งงาน |
| **รายงานภาคสนาม & รูปถ่าย** | รับรายงานช่างจากแอปมือถือ, แยกหัวข้อปัญหา/ข้อเสนอแนะ/ส่งงานช้า, แสดงรูปถ่ายผ่าน Token (`AuthenticatedImage`), กด `Approve` / `Request Revision` และส่งออกรายงาน |
| **คำนวณต้นทุน & ลูกค้า** | เครื่องคำนวณต้นทุนใบสั่งงาน (`Cirrus Costing`), ทะเบียนลูกค้า (`CRM`), และหมวดหมู่งานซ่อม (`Work Types`) |
| **Productivity & UX** | ค้นหาด่วนด้วย `Ctrl/Cmd + K` (`CommandPalette`), คีย์ลัด `g + ...`, กระดิ่งแจ้งเตือน (`NotificationBell`), และ Code Splitting |

---

## แผนผังหน้าจอ (Routes)

| เส้นทาง URL | หน้าจอ | หน้าที่หลัก |
|---|---|---|
| `/login` | `LoginPage` | เข้าสู่ระบบด้วยบัญชี EMS (`ems_sso` + Bearer Token) |
| `/dashboard` | `DashboardPage` | ภาพรวมปฏิบัติการอู่, งานเร่งด่วน, บอร์ดสถานะ และทีมช่าง |
| `/vessels` | `VesselsPage` | รายการเรือทั้งหมด (ค้นหา / สร้าง / แก้ไข / ลบ) |
| `/vessels/:vesselId` | `VesselDetailPage` | ข้อมูลเรือ, โครงการซ่อม, ใบเสนอราคา และต้นทุนรวม |
| `/vessels/:vesselId/projects/:projectId` | `ProjectDetailPage` | KPI โครงการ, ตาราง Work Orders, ตัวกรองหลายมิติ และแท็บยกเลิกแล้ว |
| `/vessels/:vesselId/projects/:projectId/work-orders/:workOrderId` | `WorkOrderDetailPage` | ศูนย์กลางใบสั่งงาน (Dispatches, Scope, อะไหล่, รายงานช่าง & คำนวณต้นทุน) |
| `/requisitions` | `RequisitionsPage` | รายการใบสั่งงานสำหรับติดตามการเบิก–คืนอะไหล่ทั้งอู่ |
| `/requisitions/:workOrderId` | `WorkOrderRequisitionsPage` | รายการเบิก–คืนอะไหล่เฉพาะใบสั่งงานที่เลือก |
| `/clients` | `ClientsPage` | จัดการข้อมูลลูกค้า / บริษัทเจ้าของเรือ (`CRM`) |
| `/technicians` | `TechniciansPage` | รายชื่อช่าง, สถานะวันลา, ตารางงานรายบุคคล และ Timeline |
| `/reports` · `/reports/:reportId` | `FieldReportsPage` · `FieldReportDetailPage` | รายงานช่างภาคสนาม, รูปถ่าย, Approve / Request Revision |
| `/settings` | `WorkTypesPage` | ตั้งค่าหมวดหมู่งานซ่อม (`operations.work_types`) |

---

## Tech Stack

| หมวดหมู่ | เทคโนโลยี | เวอร์ชัน |
|---|---|---|
| **UI Core** | React · React DOM · TypeScript | `19.2.4` · `5.9.3` |
| **Build Tool** | Vite (`@vitejs/plugin-react-swc`) | `7.3.1` |
| **Routing & Server State** | React Router DOM · TanStack Query | `7.13.1` · `5.90.21` |
| **Forms & Validation** | React Hook Form · Zod | `7.71.2` · `3.25.76` |
| **Styling & UI** | Tailwind CSS v4 · Radix UI · Lucide · Motion · Sonner | `4.2.1` |

---

## เริ่มต้นใช้งาน (Quick Start)

### 1. ตั้งค่า Environment
คัดลอกไฟล์ `.env.example` เป็น `.env`:

```bash
cp .env.example .env
```

```env
VITE_API_BASE_URL=https://api.cirrusmarine.site/api/v1/ems
# VITE_ERROR_REPORT_URL=https://example.com/api/client-errors
```

### 2. ติดตั้ง Dependencies และรัน Dev Server

```bash
npm ci
npm run dev
```

เปิดใช้งานได้ที่ `http://localhost:6001` (กำหนดไว้ใน `vite.config.ts`)

### 3. คำสั่งตรวจสอบและ Build

```bash
npx tsc -b        # ตรวจสอบ TypeScript ทั้งโปรเจกต์
npm run lint      # ตรวจสอบ ESLint
npm run build     # Build สำหรับ Production (tsc -b && vite build)
npm run format    # จัดรูปแบบโค้ดด้วย Prettier
```

> **หมายเหตุ (Windows PowerShell):** หากติด Execution Policy เวลาเรียก `npm` หรือ `npx` ให้รันผ่าน `cmd /c "npm run dev"` หรือ `cmd /c "npm run build"`

---

## โครงสร้างโฟลเดอร์ (Project Structure)

```text
ship-repair-system-main/
├── src/
│   ├── api/            # REST API clients & TanStack Query hooks (vessels, work-orders, inventory, qc, ...)
│   ├── components/     # AppShell, Timeline, WarehouseRequisitionPanel, Drawers & UI primitives
│   ├── contexts/       # CurrentUserProvider (Auth/RBAC) & LanguageProvider (TH/EN)
│   ├── lib/            # Permissions, i18n, costing, print/export helpers, date utils
│   └── pages/          # Page components ตามเส้นทางใน src/App.tsx
├── database/           # SQL Migrations (001–005) และ DB Alignment Matrix
├── docs/
│   ├── architecture/   # ภาพรวมระบบ, API Spec, Migration Guide และเอกสารส่งมอบ
│   ├── reports/        # รายงานความคืบหน้ารายวัน (Progress Reports)
│   └── superpowers/    # สเปกและแผนออกแบบภายใน
├── vercel.json         # SPA rewrite rules (ป้องกัน 404 เมื่อกด Refresh/F5 บน Vercel)
└── vite.config.ts      # Dev server (port 6001) และ manualChunks
```

---

## เอกสารเพิ่มเติม (Documentation)

- [docs/README.md](docs/README.md) — **ดัชนีเอกสารทั้งหมด** (อ่านเพื่อหาไฟล์ที่ต้องการได้เร็วที่สุด)
- [docs/architecture/PROJECT_HANDOFF.md](docs/architecture/PROJECT_HANDOFF.md) — สรุปงานที่พัฒนาแล้ว ข้อจำกัดปัจจุบัน และ Backlog ต่อยอด
- [docs/architecture/SYSTEM_OVERVIEW.md](docs/architecture/SYSTEM_OVERVIEW.md) — ภาพรวมสถาปัตยกรรมและ Flow การทำงานทั้งระบบ
- [docs/architecture/API_ENDPOINTS_NEEDED.md](docs/architecture/API_ENDPOINTS_NEEDED.md) — ข้อกำหนด Endpoint และ Mapping กับฐานข้อมูล
- [docs/architecture/INTEGRATION_HANDOFF.md](docs/architecture/INTEGRATION_HANDOFF.md) — เอกสารเชื่อมต่อระหว่าง Web Ship Repair กับ Backend
- [docs/architecture/MIGRATION_PHASE3_GUIDE.md](docs/architecture/MIGRATION_PHASE3_GUIDE.md) — คู่มือ Migration Phase 3
- [docs/reports/PROGRESS_REPORT_11_12.md](docs/reports/PROGRESS_REPORT_11_12.md) — รายงานความคืบหน้าล่าสุด (11 ธ.ค. 2026)
