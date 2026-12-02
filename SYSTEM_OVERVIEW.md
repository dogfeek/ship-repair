# เอกสารโครงสร้างระบบและ Flow การทำงานฉบับสมบูรณ์ — Ship Repair Management System

> **โปรเจกต์**: `ship-repair-frontend` (`D:\ship-repair-system-main`)  
> **วัตถุประสงค์**: ระบบบริหารจัดการงานซ่อมเรือครบวงจร ตั้งแต่การจัดการข้อมูลเรือ โครงการซ่อมเรือ ใบสั่งงาน (Work Orders) การจัดตารางจ่ายงานช่าง การขอเบิกพัสดุ/อะไหล่ ไปจนถึงการรับรายงานผลการปฏิบัติงานจริงจากแอปมือถือของช่าง

> **สถานะปัจจุบัน (1 ธ.ค. 2026):** เอกสารส่วนระบบจัดเก็บข้อมูลและข้อมูลช่างด้านล่างเป็นภาพจากรุ่นก่อน ปัจจุบันรายการงาน/รายงาน/สต็อก/ช่างโหลดและบันทึกผ่าน REST API; `localStorage` ใช้เก็บ token เข้าสู่ระบบกับภาษาที่เลือกเท่านั้น ไม่มี business-data sidecar ใน frontend ตามที่ค้นใน `src/` แล้ว ตรวจสถานะ DB จริงไม่ได้หากไม่มี API session ที่มีสิทธิ์

---

## 1. ภาพรวมสถาปัตยกรรมและ Tech Stack

### 1.1 เทคโนโลยีหลัก (`package.json`)
| หมวดหมู่ | แพ็กเกจ / เทคโนโลยี | เวอร์ชัน | หน้าที่หลัก |
|---|---|---|---|
| **UI Core** | React / React DOM | `^19.2.4` | พัฒนา SPA Component-based UI |
| **Language** | TypeScript | `~5.9.3` | ตรวจสอบ Type Safety ทั้งโปรเจกต์ |
| **Build Tool** | Vite (`@vitejs/plugin-react-swc`) | `^7.3.1` | Dev Server (`--host`, Port `6001`) และ Production Bundler |
| **Routing** | React Router DOM | `^7.13.1` | Nested Routing และ Route Guard |
| **Server State** | TanStack Query (`@tanstack/react-query`) | `^5.90.21` | Fetching, Caching, Background Refetch, Cache Invalidation |
| **Form & Schema** | React Hook Form + Zod + `@hookform/resolvers` | `^7.71.2` / `^3.25.76` | จัดการฟอร์มและการตรวจสอบเงื่อนไขซับซ้อน (Date Bounds, Stock Limit) |
| **UI Primitives** | Radix UI (`Select`, `Dialog`, `Popover`, `Checkbox`, `DropdownMenu`, `AlertDialog`) | Latest | Accessible UI Components |
| **Styling** | Tailwind CSS v4 (`@tailwindcss/vite`) + `clsx` + `tailwind-merge` | `^4.2.1` | Utility-first CSS และ Design Tokens |
| **Icons & Alerts** | `lucide-react` / `sonner` | `^0.575.0` / `^2.0.7` | ไอคอนและ Toast แจ้งเตือน |

### 1.2 แผนภาพสถาปัตยกรรมระบบ (System Architecture)

```mermaid
flowchart TB
    subgraph Client["Web Browser - Ship Repair Frontend (React 19 + Vite)"]
        UI["Pages & Drawers (TH / EN)"]
        TQ["TanStack Query Cache"]
        AC["apiClient / apiClientWithCookies"]
        LS["Browser localStorage (Dispatches, Extras, JobParts Fallback)"]
    end

    subgraph Backend["EMS Backend (NestJS REST API)"]
        API["https://api.cirrusmarine.site/api/v1/ems"]
        Auth["JwtAuthGuard / ems_sso Cookie"]
    end

    subgraph DB["PostgreSQL Database"]
        P["projects.vessels / projects.projects"]
        O["operations.work_orders / operations.work_types / operations.technician_reports / operations.job_parts"]
        H["hr.work_sessions / hr.team_members"]
        C["crm.clients"]
        S["Storage (Uploads & Photos)"]
    end

    Mob["Mobile Technician App"] -->|"POST /technician-reports + Photos"| API
    UI --> TQ
    TQ --> AC
    UI <--> LS
    AC -->|"Bearer Token + JSON"| API
    API --> Auth
    Auth --> P
    Auth --> O
    Auth --> H
    Auth --> C
    Auth --> S
```

### 1.3 แนวทางการออกแบบ (Design System)
- **Maritime 60/30/10 Palette**:
  - **60% Surface / Canvas**: พื้นหลังสีสว่าง Off-white (`bg-surface`, `bg-chrome`) อ่านง่ายสบายตา
  - **30% Deep Navy (`#0b1b33`)**: Hero Banner หัวหน้าโครงการ, หัวใบสั่งงาน, และปุ่มสถานะ Active
  - **10% Turquoise (`#40E0D0` / `--accent`)**: ปุ่ม Action หลัก, ขอบเน้น, และไอคอนสำคัญ
- **High-Contrast Light Canvas**: ปรับป้าย `StatusTag`, `PriorityTag`, และกล่องรายงาน (`Issues Found`, `Pending Work / Recommendations`) ให้ใช้สีตัวอักษรเข้มบนพื้นอ่อนโดยตรง ไม่ใช้ `dark:text-*-100/300` ที่จะจางเมื่อผู้ใช้เปิด OS Dark Mode
- **2 ภาษาสมบูรณ์ (`LanguageContext`)**: สลับภาษาไทย (`th`) และอังกฤษ (`en`) ได้แบบ Real-time ทั้งระบบ

---

## 2. โครงสร้างโฟลเดอร์และไฟล์ทั้งหมด (`src/`)

### 2.1 ไฟล์ระดับ Root (`src/`)
- `main.tsx` — ติดตั้ง `QueryClientProvider`, `LanguageProvider`, `CurrentUserProvider`, `Toaster`, และ `ErrorBoundary`
- `App.tsx` — กำหนดเส้นทาง (Routes) และครอบด้วย `RequireAuth` + `AppShell`
- `index.css` — CSS Variables (`--ink`, `--accent`, `--surface`, `--chrome`, `--line`, `--radius-*`) และ Tailwind theme

### 2.2 หน้าจอหลัก (`src/pages/`)
| ไฟล์ | เส้นทาง URL | หน้าที่และความรับผิดชอบ |
|---|---|---|
| `LoginPage.tsx` | `/login` | เข้าสู่ระบบด้วย `ems_sso` cookie + Bearer token |
| `VesselsPage.tsx` | `/vessels` | แสดงรายการเรือทั้งหมด, ค้นหา, สร้าง/แก้ไข/ลบเรือ |
| `VesselDetailPage.tsx` | `/vessels/:vesselId` | แสดงข้อมูลเรือและรายการโครงการซ่อมเรือของเรือนั้น พร้อมปุ่มสร้างโครงการ |
| `ProjectDetailPage.tsx` | `/vessels/:vesselId/projects/:projectId` | แสดง Hero KPI ของโครงการ (จำนวนใบงาน, ความคืบหน้า, ชั่วโมง, งบ/อะไหล่), ตาราง Work Orders, Multi-axis Filter (Status Pills + Priority + Search), แท็บ **"ยกเลิกแล้ว"**, และตัวจัดการ Error ลบใบงานติด constraint |
| `WorkOrderDetailPage.tsx` | `/vessels/:vesselId/projects/:projectId/work-orders/:workOrderId` | ศูนย์กลางจัดการใบสั่งงาน 4 แท็บ: **1) Technician Dispatches**, **2) Scope & Specs**, **3) Parts Requisition**, **4) Field Reports** (รวมสรุปทีมช่าง Assigned Crew และ Photo Lightbox) |
| `TechniciansPage.tsx` | `/technicians` | แสดงรายชื่อช่างทั้งหมด, สถานะ/ความเชี่ยวชาญ, เพิ่มช่างใหม่, และเปิดดูตารางงานรายคน/รวม |
| `ClientsPage.tsx` | `/clients` | จัดการลูกค้า / บริษัทเจ้าของเรือ (`lead`, `prospect`, `active`, `inactive`, `churned`) |
| `WorkTypesPage.tsx` | `/settings` | ตั้งค่าหมวดหมู่งานซ่อม (`operations.work_types`) |
| `NotFoundPage.tsx` | `*` | หน้า 404 กรณีไม่พบเส้นทาง |

### 2.3 Drawers และ Modals (`src/components/drawers/`, `src/components/modals/`)
| ไฟล์ | หน้าที่ |
|---|---|
| `VesselDrawer.tsx` | สร้าง/แก้ไขข้อมูลเรือ |
| `ProjectDrawer.tsx` | สร้าง/แก้ไขโครงการ พร้อม Validation วันเริ่ม–ส่งมอบห้ามเกินวันเรือเข้า–ออกท่า |
| `WorkOrderDrawer.tsx` | สร้าง/แก้ไขใบสั่งงาน (Scope, หมวดหมู่งาน `workTypeId`, Status/Priority, ช่วงเวลาถูกล็อกตามโครงการ, ชั่วโมง/ต้นทุน, Billable, Notes) — ป้องกัน Reset ทับตอนพิมพ์ด้วย `isInitializedRef` |
| `DispatchTechnicianDrawer.tsx` | จ่ายงาน & ออก Job Code ให้ช่าง: บังคับกรอกคำสั่งงานด้านบนสุด, ดูคิวงานเดิมในวันนั้น, ปุ่มช่วงเวลาว่าง 1 คลิก, Dropdown เวลาแยกสีเขียว/แดง และล็อกเวลาชน |
| `JobPartDrawer.tsx` | ขอเบิกพัสดุจากแคตตาล็อกคลัง พร้อมเช็กสต็อกคงเหลือจริงและบล็อกการขอเกินคลัง |
| `TechnicianScheduleDrawer.tsx` | ดูตารางงานทั้งหมดของช่างรายบุคคล |
| `AllDispatchesDrawer.tsx` | ดูภาพรวมคิวงานช่างทั้งหมดในอู่ |
| `AddTechnicianDrawer.tsx` | เพิ่มช่างเทคนิคใหม่ลง `localStorage` |
| `ClientDrawer.tsx` / `WorkTypeDrawer.tsx` | สร้าง/แก้ไขข้อมูลลูกค้าและหมวดหมู่งาน |
| `WarehouseIntegrationModal.tsx` | แสดงรายละเอียดการเชื่อมโยงใบเบิกพัสดุกับระบบคลังภายนอก |
| `TechnicianApiModal.tsx` | *(ไฟล์ยังคงอยู่ แต่ถอดปุ่มเรียกใช้ออกจาก `WorkOrderDetailPage` แล้วตามความต้องการ)* |

### 2.4 API Client & Data Hooks (`src/api/`)
| ไฟล์ | หน้าที่ |
|---|---|
| `client.ts` | `apiClient` (Bearer JSON) และ `apiClientWithCookies` (`credentials: "include"`), แปลง NestJS error เป็น `ApiError`, ดัก `401` และรายงาน `5xx` |
| `auth.ts` / `users.ts` | จัดการ Session Login/Logout และข้อมูล User |
| `vessels.ts` | CRUD `/vessels` |
| `vessel-projects.ts` | CRUD `/vessels/:vesselId/projects` |
| `project-work-orders.ts` | CRUD `/projects/:projectId/work-orders`, `sanitizeForBackend`, normalize `technicians: []`, `ems_wo_extras_store` |
| `work-types.ts` | CRUD `/work-types` |
| `clients.ts` | CRUD `/crm/clients` |
| `team-members.ts` | ดึง `/team-members` ผสานกับ `DEFAULT_PRESET_MEMBERS` และ `TECHNICIAN_METADATA` + `ems_custom_technicians_store` |
| `technician-dispatches.ts` | จัดการคิวงานช่าง, `generateJobCode`, `checkTechnicianScheduleConflict`, `getTechnicianDayDispatches`, `getAvailableTimeRanges`, `computeHours`, `unrecordDeletedWorkOrder` |
| `project-qc.ts` | ดึงรายงานช่างจาก Backend (`operations.technician_reports`), จับคู่ใบงาน/ช่าง, และ `parseTechnicianReportDescription` |
| `job-parts.ts` | CRUD `/projects/:projectId/job-parts` พร้อม fallback `localStorage`, `WAREHOUSE_CATALOG_ITEMS`, normalize `totalCost` |

### 2.5 Shared Components, Contexts และ Utilities
- `src/components/AppShell.tsx` — Layout หลัก + Sidebar/Navbar + User menu
- `src/components/auth/RequireAuth.tsx` — ป้องกันหน้าต้อง Login ก่อนเข้าใช้งาน
- `src/components/Breadcrumb.tsx` — แถบนำทางลำดับชั้น เรือ → โครงการ → ใบสั่งงาน
- `src/components/ErrorBoundary.tsx` — ดักจับ Runtime Error และแสดงกล่อง Error Name / Message / Stack Trace เพื่อการตรวจสอบทันที
- `src/components/InlineEnumCell.tsx` — เปลี่ยน Status / Priority บนตารางและหน้า Detail ได้ทันทีใน 1 คลิก
- `src/components/TechnicianCell.tsx` / `TechnicianPicker.tsx` — แสดงรายชื่อช่างบนแถวตาราง
- `src/components/ui/Tag.tsx` — `StatusTag`, `PriorityTag`, `ClientStatusTag`, `PipelineTag` แบบ High-Contrast Pill
- `src/components/ui/Select.tsx` — Radix Select รองรับ `max-h-64 overflow-y-auto` และ `disabled` option styling
- `src/contexts/current-user.tsx` / `src/contexts/language.tsx` — Context ผู้ใช้งานปัจจุบันและภาษา
- `src/lib/form-errors.ts`, `src/lib/error-logger.ts`, `src/lib/i18n.ts`, `src/lib/utils.ts`

---

## 3. การยืนยันตัวตน, API Client และการจัดการ Error

1. **Authentication Flow**:
   - ใช้ร่วมกับ `ems-backend` ผ่าน Shared Cookie `ems_sso` (`apiClientWithCookies`) และ Bearer Token (`setAuthToken`)
   - หาก Endpoint ใดคืน `401 Unauthorized` ระบบจะเรียก `unauthorizedHandler()` เพื่อนำกลับไปหน้า `/login`
2. **Error Normalization (`ApiError`)**:
   - Backend NestJS คืนรูป `{ statusCode, message: string | string[], error }`
   - `parseResponse` รวม array `message` ด้วย `"; "` และโยน `ApiError` ออกไป
   - หากเกิด Network Error (Server ล่ม / หลุดเน็ต) จะแปลงเป็น `ApiError(0, ...)`
   - หากเกิด `5xx` จะบันทึกผ่าน `reportError` อัตโนมัติ
3. **Server Field Error Mapping (`applyServerFieldErrors`)**:
   - ฟอร์มที่เปิดจาก Drawer (`ProjectDrawer`, `WorkOrderDrawer`) จะ map error จาก Backend กลับเข้าช่องกรอกที่เกี่ยวข้อง หรือแสดงใน `<FormAlert />`
4. **React ErrorBoundary**:
   - หากเกิด Runtime Error บนหน้าจอ หน้า Recovery จะโชว์ปุ่ม `Reload page`, `Back to Vessels` พร้อมกล่องรายละเอียด Error + Stack Trace

---

## 4. Routing & ลำดับชั้นหน้าจอ (`App.tsx`)

```mermaid
flowchart TD
    Root["/"] -->|Redirect| Vessels["/vessels (VesselsPage)"]
    Login["/login (LoginPage)"] --> Vessels

    subgraph Protected["RequireAuth + AppShell"]
        Vessels --> VesselDetail["/vessels/:vesselId (VesselDetailPage)"]
        VesselDetail --> ProjectDetail["/vessels/:vesselId/projects/:projectId (ProjectDetailPage)"]
        ProjectDetail --> WorkOrderDetail["/vessels/:vesselId/projects/:projectId/work-orders/:workOrderId (WorkOrderDetailPage)"]
        Vessels --> Clients["/clients (ClientsPage)"]
        Vessels --> Technicians["/technicians (TechniciansPage)"]
        Vessels --> Settings["/settings (WorkTypesPage)"]
    end
```

---

## 5. ตารางสรุป API Endpoints, ตารางฐานข้อมูล และ TanStack Query Keys

| Module | Hook | HTTP Method & Endpoint | ตาราง DB (PostgreSQL) / แหล่งเก็บ | Query Key |
|---|---|---|---|---|
| **Vessels** | `useVessels`, `useVessel`, `useCreate/Update/DeleteVessel` | `GET/POST /vessels`, `GET/PATCH/DELETE /vessels/:id` | `projects.vessels` | `["vessels"]` |
| **Projects** | `useVesselProjects`, `useVesselProject`, `useCreate/Update/DeleteVesselProject` | `GET/POST /vessels/:vesselId/projects`, `GET/PATCH/DELETE .../projects/:id` | `projects.projects` | `["vessels", vesselId, "projects"]` |
| **Work Orders** | `useProjectWorkOrders`, `useProjectWorkOrder`, `useCreate/Update/DeleteProjectWorkOrder` | `GET/POST /projects/:projectId/work-orders`, `GET/PATCH/DELETE .../work-orders/:id` | `operations.work_orders` (+ `ems_wo_extras_store`) | `["projects", projectId, "work-orders"]` |
| **Work Types** | `useWorkTypes`, `useCreate/Update/DeleteWorkType` | `GET/POST /work-types`, `PATCH/DELETE /work-types/:id` | `operations.work_types` | `["work-types"]` |
| **Clients** | `useClients`, `useClient`, `useCreate/Update/DeleteClient` | `GET/POST /crm/clients`, `GET/PATCH/DELETE /crm/clients/:id` | `crm.clients` | `["clients"]` |
| **Team / Techs** | `useTeamMembers`, `useTechnicians`, `useCreateTechnician` | `GET /team-members` (+ Preset + LocalStorage) | `hr.team_members` / `core.users` | `["team-members"]` |
| **Tech Reports** | `useProjectTechnicianReports` | `GET /technician-reports` (และ fallback endpoint อื่นๆ) | `operations.technician_reports` | `["technician-reports", projectId, woId, woNo]` |
| **Job Parts** | `useProjectJobParts`, `useCreateJobPart`, `useDeleteJobPart` | `GET/POST/DELETE /projects/:projectId/job-parts` (+ LocalStorage fallback) | `operations.job_parts` | `["projects", projectId, "job-parts"]` |
| **Dispatches** | `useAllDispatches`, `useWorkOrderDispatches`, `useCreate/Update/DeleteDispatch` | LocalStorage (`ems_technician_dispatches_store`) + Reconcile กับ `/work-orders` | LocalStorage | `["technician-dispatches", ...]` |

---

## 6. เจาะลึก Flow การทำงาน 6 ระบบหลัก

### 6.1 Flow 1: โครงการ → ใบสั่งงาน → การล็อกกรอบระยะเวลา 3 ระดับ

```mermaid
flowchart LR
    B["ระดับ 1: เรือเข้า–ออกท่า\nberthArrivalDate .. berthDepartureDate"] --> P["ระดับ 2: ระยะเวลาโครงการ\nstartDate .. dueDate"]
    P --> W["ระดับ 3: ระยะเวลาใบสั่งงาน\nscheduleStart .. scheduleEnd"]
    W --> D["ระดับ 4: วันมอบหมายงานช่าง\nDispatch date"]
```

1. **ระดับโครงการ (`ProjectDrawer.tsx`)**:
   - บังคับ `berthArrivalDate <= berthDepartureDate`
   - ช่อง `startDate` และ `dueDate` มี `min={berthArrivalDate}`, `max={berthDepartureDate}` พร้อม Zod `.refine(...)` ป้องกันไม่ให้เริ่มก่อนเรือเข้าหรือส่งมอบหลังเรือออก
   - นำช่อง `Project Accent Color` ออกแล้ว (ส่งค่าเริ่มต้น `#0f766e` ให้ Backend อัตโนมัติ)
2. **ระดับใบสั่งงาน (`WorkOrderDrawer.tsx`)**:
   - รับ `projectStartDate` (`project.startDate || project.berthArrivalDate`) และ `projectEndDate` (`project.dueDate || project.berthDepartureDate`)
   - เมื่อเปิดสร้างใบงานใหม่ ระบบจะ clamp วันที่เริ่มต้นให้อยู่ภายในกรอบโครงการอัตโนมัติ
   - ช่อง `scheduleStart` และ `scheduleEnd` มี `min`/`max` และเช็กใน `onSubmit` ห้ามเกินกรอบโครงการ
   - ตัดช่อง `ระบบเรือ (jobSystem)` และ `ลักษณะงาน (workNature)` ที่ไม่มีใน DB ออก เหลือเฉพาะ **`หมวดหมู่งาน (workTypeId)`** ที่มีใน `operations.work_types` จริง และนำส่วนเลือกช่างตอนสร้างใบงานออกเพื่อให้ไปจัดสรรในหน้า Detail แทน
3. **ระดับจ่ายงานช่าง (`DispatchTechnicianDrawer.tsx`)**:
   - รับ `workOrderStartDate` และ `workOrderEndDate`
   - ช่องวันที่มอบหมายงานมี `min`/`max` และเช็กใน `handleSubmit` ห้ามอยู่นอกช่วง `scheduleStart .. scheduleEnd` ของใบสั่งงาน

---

### 6.2 Flow 2: ระบบจ่ายงานช่าง (Technician Dispatch) และรับหลายงานต่อวันแบบไม่ทับเวลา

```mermaid
flowchart TD
    Start["กด 'กระจายงานให้ช่าง' หรือ 'ปรับแก้งาน & เวลา'"] --> Step1["1. กรอกคำสั่งงาน / เลือกเทมเพลต (อยู่บนสุด & บังคับกรอก)"]
    Step1 --> Step2["2. เลือกช่างเทคนิค & วันที่ปฏิบัติงาน"]
    Step2 --> CheckDay{"ช่างมีคิวงานอื่นในวันนั้น?"}
    CheckDay -- "มีคิวเดิม" --> ShowSlots["แสดงคิวเดิม + คำนวณ 'ช่วงเวลาที่ยังว่าง' (>= 30 นาที)"]
    CheckDay -- "ไม่มี" --> SelectTime["เลือกกะมาตรฐาน (เช้า/บ่าย/เต็มวัน) หรือ 24 ชม."]
    ShowSlots --> ClickChip["คลิกปุ่มช่วงเวลาว่าง 1 คลิก หรือเลือกจาก Dropdown เวลา"]
    ClickChip --> SelectTime
    SelectTime --> ColorDropdown["Start/End Dropdown: จุดเขียว=ว่าง, จุดแดง+ขีดฆ่า=ติดงาน (disabled)"]
    ColorDropdown --> SubmitCheck{"start < end && ไม่ซ้อนทับ?"}
    SubmitCheck -- "ผ่าน" --> Save["บันทึก Dispatch + unrecordDeletedWorkOrder + สร้าง Job Code"]
    SubmitCheck -- "ไม่ผ่าน" --> Block["บล็อกปุ่มบันทึก + แสดงแถบ Alert สีแดง"]
```

- **กฎการตรวจสอบเวลาซ้อน (`checkTechnicianScheduleConflict`)**:
  - แปลงเวลาเป็นนาที (`timeToMinutes`): ซ้อนทับเมื่อ `startMin1 < endMin2 && startMin2 < endMin1`
  - **งานเวลาต่อกันได้**: เช่น `08:00–12:00` ต่อด้วย `12:00–17:00` (`12:00 < 12:00` เป็น `false`) ไม่ถือว่าทับซ้อน ช่างคนเดิมรับหลายงานในวันเดียวกันได้
  - ไม่นับ Dispatch ที่สถานะเป็น `cancelled`
- **สูตรคำนวณชั่วโมงทำงาน (`computeHours`)**:
  - `08:00–17:00` (`full_day`) = 8 ชม., `08:00–12:00` (`morning`) = 4 ชม., `13:00–17:00` (`afternoon`) = 4 ชม.
  - ช่วงเวลากำหนดเอง: หากคร่อมช่วงพักเที่ยง (`sh <= 12 && eh >= 13`) และระยะเวลารวม >= 5 ชม. (`300 นาที`) จะหักพักเที่ยง 1 ชม. อัตโนมัติ
- **Dropdown เวลา (`Select.tsx` + `DispatchTechnicianDrawer.tsx`)**:
  - เวลาที่ช่างติดงานอยู่แล้วจะขึ้น **จุดสีแดง + ขีดฆ่า + ป้าย `ติดงาน`/`ชนเวลา`** และถูก `disabled`
  - เวลาเสร็จงานจะกรองเฉพาะเวลาที่มากกว่า `startTime` เสมอ และถ้าเปลี่ยน `startTime` แล้วไปชน `endTime` เดิม ระบบจะขยับ `endTime` ไปยังเวลาว่างถัดไปให้อัตโนมัติ
- **รหัส Job Code (`generateJobCode`)**: รูปแบบ `JC-YYMMDD-XXXX-TTNN` (เช่น `JC-261202-0018-M01`)
- **การจัดการการ์ด `Assigned`**:
  - แม้ช่างจะถูกผูกมากับใบงานใน DB โดยยังไม่มี Dispatch record ก็ยังแสดงปุ่ม **"ปรับแก้งาน & เวลา"** (`openNewDispatchForTech`) และปุ่ม **"นำช่างออก"** (`handleRemoveAssignedTech`) ได้เสมอ
  - `reconcileDispatchesWithWorkOrders` และ `useCreateDispatch` จะเรียก `unrecordDeletedWorkOrder` เสมอ เพื่อไม่ให้ใบงานที่ยังใช้งานอยู่ค้างใน `ems_deleted_work_orders_store`

---

### 6.3 Flow 3: ระบบรับและแสดงผลรายงานช่าง (`operations.technician_reports`)

```mermaid
sequenceDiagram
    participant App as Mobile Technician App
    participant API as EMS Backend / PostgreSQL
    participant QC as project-qc.ts
    participant Page as WorkOrderDetailPage.tsx

    App->>API: POST /technician-reports (workDescription + photos)
    Page->>QC: useProjectTechnicianReports(projectId, woId, woNumber)
    QC->>API: GET /technician-reports
    API-->>QC: Raw Report Rows
    QC->>QC: normalizeTechnicianReport() + parseTechnicianReportDescription()
    QC-->>Page: Structured TechnicianReport (summary, issues, recommendations, lateMinutes, photoUrls)
    Page-->>Page: Render Card (Header + WorkType + Late Badge + Summary + Warning/Info Boxes + Photo Grid)
```

1. **การจับคู่ช่างกับรายงาน (`findReportForTech`)**:
   - ลำดับการจับคู่: 1) `jobCode` ตรงกัน → 2) `technicianId` ตรงกัน → 3) ชื่อช่าง (`technicianName`) ตรงกัน → 4) ใบงานมีช่างคนเดียวและ `workOrderId` / `workOrderNumber` ตรงกัน (พร้อม Guard ป้องกันไม่ให้รายงานของ Bom V.2 และ M สลับกัน)
2. **ตัวแยกข้อความ `parseTechnicianReportDescription(raw)`**:
   - ดึงเวลาส่งช้าจาก `[ส่งรายงานช้า / Late Report: +<N> min ...]` → `lateMinutes` และลบแท็กนี้ออกจากข้อความหลัก
   - แยก `[ปัญหาที่พบ / Issues]` → `issues`
   - แยก `[งานค้างต่อ / Recommendations]` → `recommendations`
   - ส่วนที่เหลือด้านบนสุด → `summary`
3. **การแสดงผลบนการ์ดรายงาน (`WorkOrderDetailPage.tsx`)**:
   - **Header**: เลขที่รายงาน, ป้าย `workType` (`SERVICE`/`REPAIR`/`MAINTENANCE`), และป้ายสีแดง **`ส่งรายงานช้า +N นาที`** (ถ้ามี)
   - **วัน & เวลา**: ใช้ `formatDateOnly` แปลง ISO timestamp (เช่น `2026-11-27T09:09:39.081Z`) ให้แสดงสะอาดเป็น `2026-11-27` และ `formatSubmittedAt` แสดงเวลาส่งจริง `YYYY-MM-DD HH:mm`
   - **คำสั่งงานที่มอบหมาย**: แสดงด้านบนกล่องรายงานเพื่อให้เทียบกับผลลัพธ์ได้ทันที
   - **กล่อง `ปัญหาที่พบ (Issues)`**: พื้นสีเหลืองอ่อน (`bg-amber-50`) ขอบส้ม ตัวอักษรเข้ม (`text-slate-900`)
   - **กล่อง `งานค้างต่อ / ข้อเสนอแนะ (Recommendations)`**: พื้นสีฟ้าอ่อน (`bg-sky-50`) ตัวอักษรเข้ม (`text-slate-900`)
   - **Photo Thumbnail Grid & Lightbox**: คลิกที่รูปถ่ายหน้างานเพื่อเปิดดูรูปขยายเต็มจอ
   - **Tier 2 (Yard QC Inspection) & Tier 3 (Final Delivery)**: ถูกปิด/ซ่อนไว้ชั่วคราวตามความต้องการปัจจุบัน

---

### 6.4 Flow 4: ระบบขอเบิกพัสดุและอะไหล่ (`job-parts.ts`, `JobPartDrawer.tsx`)

1. **แคตตาล็อกคลังสินค้า (`WAREHOUSE_CATALOG_ITEMS`)**: มีรายการอะไหล่เรือมาตรฐาน 12 รายการ พร้อม `partNo`, `unit`, `unitCost`, `unitSellPrice`, `source`, และ `inStock` ตั้งต้น
2. **การคำนวณสต็อกคงเหลือจริง (`getRemainingStock`)**:
   $$\text{คงเหลือจริง} = \max\left(0,\; \text{inStock} - \sum_{\text{status} \neq \text{cancelled}} \text{quantityRequested}\right)$$
3. **การป้องกันการเบิกเกินคลัง**:
   - ใน Dropdown แสดงยอดคงเหลือจริง (สีเขียวถ้ามีของ, สีแดง `หมดสต็อก (0)` ถ้าหมด)
   - ช่องกรอกจำนวนตั้ง `max={maxAvailableStock}` และตรวจสอบทั้ง UI (ขอบแดง + แถบเตือน + disable ปุ่ม) และใน `onSubmit`
4. **การคำนวณราคา & ตัดช่องใช้จริง**:
   - นำช่อง "จำนวนที่ใช้งานจริง (`quantityUsed`)" ออกจากฟอร์มและตาราง
   - คำนวณ `totalCost = quantityRequested * unitCost` ทั้งตอนสร้างและตอน normalize จาก API
5. **ปุ่มยกเลิกการขอ**: ในตารางเบิกพัสดุมีคอลัมน์ **จัดการ** พร้อมปุ่ม **"ยกเลิกการขอ"** (`useDeleteJobPart`) เพื่อยกเลิกรายการและคืนสต็อกให้ขอเบิกใหม่ได้ทันที

---

### 6.5 Flow 5: การลบและซ่อนใบสั่งงานที่ยกเลิก (`ProjectDetailPage.tsx`)

1. เมื่อกดลบใบสั่งงาน (`handleDelete`):
   - ยิง `DELETE /projects/:projectId/work-orders/:id`
   - หากสำเร็จ → ลบใบงานถาวรและล้าง local dispatches
   - หากติด Foreign Key / Check Constraint ของ PostgreSQL (`chk_work_sessions_one_target` ใน `hr.work_sessions` เพราะมีบันทึกเวลาทำงานช่างผูกอยู่แล้ว) → แสดง Confirm ขอเปลี่ยนสถานะเป็น **`cancelled`** แทน
2. **การซ่อนและเรียกดูย้อนหลัง**:
   - ตารางหลัก (`ทั้งหมด`), ตัวนับสถานะ, และ KPI ด้านบนจะกรอง `status !== "cancelled"` ออกทั้งหมด
   - เมื่อมีใบงานที่ `cancelled` อย่างน้อย 1 รายการ จะมีปุ่มแท็บสีแดง **"ยกเลิกแล้ว (Cancelled)"** ปรากฏขึ้นท้ายแถบสถานะให้กดเข้าไปดูหรือเปลี่ยนสถานะกลับมาใช้งานต่อได้

---

### 6.6 Flow 6: ระบบสี Status & Priority (`Tag.tsx`, `ProjectDetailPage.tsx`)

| ประเภท | ค่า (Value) | ป้ายภาษาไทย | สีที่ใช้ (High-Contrast Pill) |
|---|---|---|---|
| **Status** | `planning` | วางแผน | น้ำเงิน Indigo (`bg-indigo-100 text-indigo-900`) |
| **Status** | `open` | เปิดงาน | ฟ้า Sky (`bg-sky-100 text-sky-900`) |
| **Status** | `active` / `in_progress` | กำลังทำ / กำลังดำเนินการ | ม่วง Violet (`bg-violet-100 text-violet-900`) |
| **Status** | `on_hold` | พักงาน | เหลืองอำพัน Amber (`bg-amber-100 text-amber-900`) |
| **Status** | `completed` | เสร็จสิ้น | เขียว Emerald (`bg-emerald-100 text-emerald-900`) |
| **Status** | `cancelled` | ยกเลิก | แดงชมพู Rose (`bg-rose-100 text-rose-900`) |
| **Priority** | `low` | ต่ำ | เทา Slate (`bg-slate-100 text-slate-700`) + ขอบซ้าย Slate |
| **Priority** | `medium` | ปานกลาง | ฟ้า Sky (`bg-sky-100 text-sky-900`) + ขอบซ้าย Sky |
| **Priority** | `high` | สูง | ส้ม Orange (`bg-orange-100 text-orange-900`) + ขอบซ้าย Orange |
| **Priority** | `urgent` | ด่วนที่สุด | แดงเข้ม Red (`bg-red-100 text-red-900`) + ขอบซ้าย Red |

---

## 7. ข้อมูลช่างตั้งต้น (`team-members.ts`) และ LocalStorage Keys

### 7.1 รายชื่อช่างตั้งต้น (`DEFAULT_PRESET_MEMBERS`)
| ชื่อ | รหัสพนักงาน | UUID | ตำแหน่ง (TH) |
|---|---|---|---|
| **M** | `#2609261` | `80882333-58a6-492c-8b04-e26d4e8ad3be` | หัวหน้าช่างเครื่องกลเรือ |
| **Bom V.2** | `#26061601` | `1becbc4e-3577-4c25-994d-65be2f6ad328` | ช่างไฟฟ้า & อิเล็กทรอนิกส์เรือ |
| **Yu** | `#2610101` | `6b08aadd-86ab-42f4-84af-c8c76f382b0f` | ช่างระบบไฮดรอลิก & หางเสือ |
| **Nii** | `#2610161` | `a2dcc816-647a-4192-9f85-1573c559e408` | ช่างระบบปรับอากาศ & ท่อและวาล์ว |
| **Touch** | `#26060601` | `95bed314-8681-40aa-ac53-d37134d2567f` | ช่างเชื่อมโครงสร้าง & ตัวเรือ |

### 7.2 LocalStorage Keys ทั้งหมดในระบบ
| Key | ไฟล์ที่จัดการ | ข้อมูลที่เก็บ |
|---|---|---|
| `ems_technician_dispatches_store` | `technician-dispatches.ts` | รายการจ่ายงานช่าง (วัน, เวลาเริ่ม–สิ้นสุด, ชั่วโมง, Job Code, คำสั่งงาน) |
| `ems_deleted_work_orders_store` | `technician-dispatches.ts` | ID ใบงานที่ถูกลบ (ล้าง ID ที่ยัง Active ใน DB อัตโนมัติ) |
| `ems_deleted_dispatches_store` | `technician-dispatches.ts` | ID ของ Dispatch ที่ถูกลบ |
| `ems_project_job_parts_store` | `job-parts.ts` | รายการขอเบิกพัสดุกรณี Backend endpoint ยังไม่พร้อม (Fallback) |
| `ems_wo_extras_store` | `project-work-orders.ts` | ฟิลด์เสริมของ Work Order (`estimatedHours`, `estimatedCost`, ฯลฯ) |
| `ems_custom_technicians_store` | `team-members.ts` | ช่างเทคนิคที่เพิ่มเองจากหน้าเว็บ |
| `ems_project_qc_store` / `ems_project_tech_reports_store` | `project-qc.ts` | Fallback store สำหรับ QC / รายงานช่าง |

---

## 8. สรุปรายการสิ่งที่พัฒนาและแก้ไขทั้งหมด (Detailed Changelog)

1. **ระบบรายงานช่าง (`project-qc.ts`, `WorkOrderDetailPage.tsx`, `team-members.ts`)**:
   - เชื่อมรายงานจริงจาก `operations.technician_reports` และผสานรายชื่อช่าง Preset 5 คนให้เลือกใช้งานได้ครบ
   - พัฒนา `parseTechnicianReportDescription` ตามสเปก `REPORT_FORMAT_SPEC.md` แยก Header (`workType`, `ส่งรายงานช้า +N นาที`), `Summary`, กล่อง `ปัญหาที่พบ (Issues)`, กล่อง `งานค้างต่อ / ข้อเสนอแนะ`, และ Photo Grid + Lightbox
   - จัดรูปแบบวันที่ด้วย `formatDateOnly` (ตัด `T...Z` ออก) และแสดงเวลาส่งรายงานจริง `formatSubmittedAt`
   - ปิด/ซ่อนส่วน Tier 2 (QC) และ Tier 3 (Final Delivery) ชั่วคราว
2. **แก้ Bug หน้าจอค้างและ Crash (`WorkOrderDetailPage.tsx`, `WorkOrderDrawer.tsx`, `project-work-orders.ts`, `ErrorBoundary.tsx`)**:
   - แก้ Error `Rendered more hooks than during the previous render` โดยย้าย `useMemo` ทั้งหมดขึ้นมาก่อน `if (isLoading)` / `if (isError)`
   - Normalize `technicians: []` ใน `project-work-orders.ts` และดัก `(w.technicians || [])` กัน `undefined.map()`
   - แก้บั๊กพิมพ์ใน `WorkOrderDrawer.tsx` ไม่ได้ (ถูก `reset()` ทับทุกครั้งที่พิมพ์) ด้วย `EMPTY_DISPATCHES` และ `isInitializedRef`
   - เพิ่มการแสดง Error + Stack Trace ใน `ErrorBoundary.tsx`
3. **ปรับ UX ฟอร์มสร้างโครงการและใบสั่งงาน (`ProjectDrawer.tsx`, `WorkOrderDrawer.tsx`)**:
   - นำส่วน `3. Assigned Crew`, `ระบบเรือ (jobSystem)`, และ `ลักษณะงาน (workNature)` ออกจาก `WorkOrderDrawer.tsx` เหลือเฉพาะ `หมวดหมู่งาน (workTypeId)` ที่มีในฐานข้อมูลจริง
   - นำส่วน `Project Accent Color` ออกจาก `ProjectDrawer.tsx`
   - ลบปุ่ม `Technician API Specs` และ `เชื่อมต่อระบบช่าง (App API)` ออกจาก `WorkOrderDetailPage.tsx`
4. **ระบบตารางงานช่าง & ล็อกกรอบเวลา 3 ระดับ (`technician-dispatches.ts`, `DispatchTechnicianDrawer.tsx`, `ProjectDrawer.tsx`, `WorkOrderDrawer.tsx`, `Select.tsx`)**:
   - รองรับช่าง 1 คนรับหลายงานใน 1 วันโดยเวลาไม่ทับซ้อน, แสดงคิวเดิม + ปุ่มเวลาว่าง 1 คลิก, แยกสีจุดเขียว/แดงและล็อกเวลาชนใน Dropdown
   - ย้าย `รายละเอียดงานที่มอบหมาย / คำสั่งช่าง *` ไว้บนสุดของ `DispatchTechnicianDrawer` และบังคับกรอก พร้อมแสดงบนการ์ดทั้งสองแท็บ
   - แก้บั๊กการ์ด `Assigned` ให้กด `ปรับแก้งาน & เวลา` และ `นำช่างออก` ได้, ป้องกัน `ems_deleted_work_orders_store` ลบ dispatch ที่ยัง Active
   - เปลี่ยนกล่อง `LEAD TECHNICIAN` เป็น `ทีมช่างที่รับผิดชอบ (ASSIGNED CREW)` (แสดงรายชื่อ 1–2 คน หรือจำนวนคนเมื่อ 3+)
   - ล็อกกรอบเวลา: `Project` ≤ `Vessel Berth`, `Work Order` ≤ `Project`, และ `Dispatch` ≤ `Work Order`
5. **ระบบเบิกพัสดุและอะไหล่ (`job-parts.ts`, `JobPartDrawer.tsx`, `WorkOrderDetailPage.tsx`)**:
   - ล็อกไม่ให้ขอเบิกเกินสต็อกคงเหลือในคลัง, เพิ่มปุ่ม **"ยกเลิกการขอ"**, ตัดช่อง "จำนวนที่ใช้งานจริง" ออก, และคำนวณ `Total Cost` จากจำนวนที่ขอเบิก
6. **จัดการใบงานที่ลบไม่ได้ & สีสถานะ (`ProjectDetailPage.tsx`, `Tag.tsx`, `InlineEnumCell.tsx`)**:
   - ดัก error `chk_work_sessions_one_target` ให้เปลี่ยนสถานะเป็น `cancelled`, ซ่อนใบงานที่ยกเลิกออกจากตารางหลัก/KPI, และเพิ่มแท็บ **"ยกเลิกแล้ว"**
   - ปรับป้าย `StatusTag` / `PriorityTag` และกล่องรายงานให้เป็นสีคมชัดตัวอักษรเข้ม ไม่จางเมื่อเปิด OS Dark Mode

---

## 9. คำสั่งสำหรับรันและ Build ระบบ

```powershell
# เข้าโฟลเดอร์โปรเจกต์
Set-Location D:\ship-repair-system-main

# รัน Dev Server (เข้าได้ที่ http://localhost:6001 หรือ http://<IP>:6001)
npm run dev

# ตรวจสอบ TypeScript และ Build สำหรับ Production
npm run build

# ตรวจสอบ Code Lint และจัดรูปแบบโค้ด
npm run lint
npm run format
```

- **Environment Variable**: `VITE_API_BASE_URL` (ค่าเริ่มต้นชี้ไปที่ `https://api.cirrusmarine.site/api/v1/ems` หรือพอร์ต `3000` หากไม่กำหนด)
