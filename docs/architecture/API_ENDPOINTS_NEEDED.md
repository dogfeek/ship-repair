# เอกสารข้อกำหนด API ทั้งหมดที่ระบบต้องการ (API Endpoints Needed Specification)
**สำหรับระบบ Ship Repair System & Cirrus EMS Integration**  
**เวอร์ชัน:** 1.1.0 | **อ้างอิงฐานข้อมูล:** `schema_dump_43with_data.sql` + Migration `003_full_ship_repair_migration.sql`  
**Base URL:** `https://api.cirrusmarine.site/api/v1/ems` (หรือ `http://localhost:3000/api/v1/ems`)  
**Header มาตรฐาน:** `Authorization: Bearer <JWT_ACCESS_TOKEN>` | `Content-Type: application/json`

---

## สารบัญหมวดหมู่ API (API Categories)

1. [หมวดที่ 1: การจัดการและจ่ายงานช่าง (Technician Dispatch & Job Codes)](#หมวดที่-1-การจัดการและจ่ายงานช่าง-technician-dispatch--job-codes)
2. [หมวดที่ 2: การเชื่อมต่อแอปช่างมือถือ (Mobile App Check-in & Sign-off)](#หมวดที่-2-การเชื่อมต่อแอปช่างมือถือ-mobile-app-check-in--sign-off)
3. [หมวดที่ 3: ระบบตรวจรับรองคุณภาพ QC (Yard QC Inspections & Checklist)](#หมวดที่-3-ระบบตรวจรับรองคุณภาพ-qc-yard-qc-inspections--checklist)
4. [หมวดที่ 4: การอนุมัติส่งมอบงานขั้นสุดท้าย (Final Delivery & Handover Sign-off)](#หมวดที่-4-การอนุมัติส่งมอบงานขั้นสุดท้าย-final-delivery--handover-sign-off)
5. [หมวดที่ 5: การจัดการใบสั่งงานซ่อม (Project Work Orders)](#หมวดที่-5-การจัดการใบสั่งงานซ่อม-project-work-orders)
6. [หมวดที่ 6: การเบิกใช้อะไหล่และตัดสต็อก (Job Parts & Warehouse Integration)](#หมวดที่-6-การเบิกใช้อะไหล่และตัดสต็อก-job-parts--warehouse-integration)
7. [ตารางสรุป Mapping ระหว่าง Endpoint กับ Database Tables](#ตารางสรุป-mapping-ระหว่าง-endpoint-กับ-database-tables)

---

## หมวดที่ 1: การจัดการและจ่ายงานช่าง (Technician Dispatch & Job Codes)

### 1.1 ดึงรายการมอบหมายงานช่าง (Get All Work Assignments / Dispatches)
* **Method:** `GET`
* **Path:** `/work-assignments`
* **Query Parameters:**
  * `workOrderId` (optional, UUID): กรองตามใบสั่งงาน
  * `projectId` (optional, UUID): กรองตามโครงการเรือ
  * `technicianId` (optional, UUID): กรองตามช่าง
  * `date` (optional, YYYY-MM-DD): กรองตามวันที่ปฏิบัติงาน
* **Database Source:** View `operations.v_technician_dispatches` (หรือ `hr.work_assignments` JOIN `operations.work_orders`)
* **Response `200 OK`:**
```json
[
  {
    "id": "c1f7b029-7c8a-49e2-bb05-592f6b4d0001",
    "jobCode": "JC-261201-0016-BV01",
    "workOrderId": "f51275bf-6bb6-4dfc-a496-c1e138a0c201",
    "projectId": "a1234567-bcde-4f01-9234-56789abcdef0",
    "vesselId": "v-001",
    "vesselName": "MV Ocean Star",
    "workOrderNumber": "WO-000016",
    "workOrderTitle": "Overhaul Main Engine Exhaust Valves",
    "technicianId": "1becbc4e-3577-4c25-994d-65be2f6ad328",
    "technicianName": "Bom V.2 (ช่างไฟฟ้า)",
    "date": "2026-12-01",
    "startTime": "08:00",
    "endTime": "17:00",
    "hours": 8.0,
    "slotType": "full_day",
    "role": "lead",
    "location": "main_engine_room",
    "taskDescription": "ถอดประกอบ ตรวจวัดระยะเคลียแรนซ์ และเปลี่ยนชุดซีลตามมาตรฐาน",
    "status": "completed",
    "createdAt": "2026-11-26T08:00:00.000Z"
  }
]
```

---

### 1.2 สร้างการจ่ายงานช่างพร้อมออก Job Code (Create Technician Dispatch)
* **Method:** `POST`
* **Path:** `/work-assignments`
* **Database Action:** 
  1. ตรวจสอบคิวเวลาชนกัน (Collision Check) ของช่างในวันและเวลาเดียวกัน
  2. สร้าง Record ใน `hr.work_assignments`
  3. บันทึกความสัมพันธ์ Many-to-Many ใน `operations.work_order_technicians`
* **Request Body:**
```json
{
  "workOrderId": "f51275bf-6bb6-4dfc-a496-c1e138a0c201",
  "projectId": "a1234567-bcde-4f01-9234-56789abcdef0",
  "technicianId": "1becbc4e-3577-4c25-994d-65be2f6ad328",
  "jobCode": "JC-261201-0016-BV01",
  "date": "2026-12-01",
  "startTime": "08:00",
  "endTime": "17:00",
  "slotType": "full_day",
  "role": "lead",
  "location": "main_engine_room",
  "taskDescription": "ถอดประกอบ ตรวจวัดระยะเคลียแรนซ์ และเปลี่ยนชุดซีลตามมาตรฐานความปลอดภัยทางเรือ"
}
```
* **Response `201 Created`:** คืนข้อมูล `TechnicianDispatch` ที่สร้างขึ้นพร้อม ID
* **Error `409 Conflict`:** กรณีช่างมีคิวงานอื่นในช่วงเวลานั้นอยู่แล้ว:
```json
{
  "statusCode": 409,
  "message": "ตารางงานชนกัน: ช่าง Bom V.2 มีคิวปฏิบัติงานบนเรือ 'MV Ocean Star' วันที่ 2026-12-01 (08:00 - 17:00 น.) อยู่แล้ว",
  "error": "Conflict"
}
```

---

### 1.3 ดึงรายชื่อช่างและพนักงานทั้งหมด (Get Team Members / Technicians)
* **Method:** `GET`
* **Path:** `/team-members` (หรือ `/core/users?isTechnician=true`)
* **Database Source:** `core.employees` JOIN `core.users`
* **Response `200 OK`:**
```json
[
  {
    "id": "1becbc4e-3577-4c25-994d-65be2f6ad328",
    "name": "Bom V.2 (ช่างไฟฟ้า)",
    "isActive": true,
    "isTechnician": true,
    "profile": {
      "employeeCode": "26061601",
      "department": "Marine Electrical & Automation",
      "roleTitle": { "th": "ช่างไฟฟ้าและอิเล็กทรอนิกส์เรือ", "en": "Marine Electrical & Automation" },
      "phone": "+66 86 554 9912",
      "workingHours": "08:00 - 17:00"
    }
  }
]
```

---

## หมวดที่ 2: การเชื่อมต่อแอปช่างมือถือ (Mobile App Check-in & Sign-off)

### 2.1 ช่างกด Check-in เริ่มงานผ่านแอปมือถือ (Technician Check-In)
* **Method:** `POST`
* **Path:** `/work-sessions`
* **Database Target:** `hr.work_sessions`
* **Request Body:**
```json
{
  "userId": "1becbc4e-3577-4c25-994d-65be2f6ad328",
  "workOrderId": "f51275bf-6bb6-4dfc-a496-c1e138a0c201",
  "projectId": "a1234567-bcde-4f01-9234-56789abcdef0",
  "jobCode": "JC-261201-0016-BV01",
  "checkInAt": "2026-12-01T08:05:00.000Z",
  "latitude": 13.598210,
  "longitude": 100.589120,
  "locationAccuracy": 4.5,
  "selfieStorageKey": "uploads/attendance/checkin-bv01-261201.jpg",
  "notes": "เข้าทำงานที่ห้องเครื่องยนต์ใหญ่ ดรายด็อก 2"
}
```
* **Response `201 Created`:**
```json
{
  "id": "session-uuid-001",
  "status": "active",
  "checkInAt": "2026-12-01T08:05:00.000Z",
  "workOrderId": "f51275bf-6bb6-4dfc-a496-c1e138a0c201"
}
```

---

### 2.2 ช่างกด Check-out จบงานผ่านแอปมือถือ (Technician Check-Out)
* **Method:** `PATCH`
* **Path:** `/work-sessions/:sessionId`
* **Database Target:** `hr.work_sessions`
* **Request Body:**
```json
{
  "checkOutAt": "2026-12-01T17:00:00.000Z",
  "status": "completed",
  "checkOutLatitude": 13.598215,
  "checkOutLongitude": 100.589125,
  "notes": "เสร็จสิ้นภารกิจประจำวัน รอผลตรวจจาก QC"
}
```
* **Response `200 OK`:** ระบบคำนวณ `durationMinutes` (เช่น `480.00` นาที หรือ 8 ชม.) อัตโนมัติ

---

### 2.3 ส่งรายงานและลายเซ็นดิจิทัลจากแอปช่าง (Submit Field Report & Digital Signature)
* **Method:** `POST`
* **Path:** `/technician-reports`
* **Database Target:** `operations.technician_reports`
* **Request Body:**
```json
{
  "workOrderId": "f51275bf-6bb6-4dfc-a496-c1e138a0c201",
  "projectId": "a1234567-bcde-4f01-9234-56789abcdef0",
  "technicianId": "1becbc4e-3577-4c25-994d-65be2f6ad328",
  "workSessionId": "session-uuid-001",
  "workDescription": "ถอดประกอบฝาสูบและวาล์วไอเสียเพื่อทำความสะอาดเขม่าและเปลี่ยนซีล",
  "findings": "พบเขม่าสะสมที่วาล์วไอเสียมากกว่าปกติ แต่ผิวหน้าสัมผัสวาล์วยังอยู่ในสภาพสมบูรณ์",
  "recommendations": "แนะนำให้เปลี่ยนถ่ายไส้กรองและตั้งระยะวาล์วใหม่ทุกๆ 500 ชม.",
  "hoursWorked": 8.0,
  "overtimeHours": 0.0,
  "photos": [
    {
      "url": "https://storage.cirrusmarine.site/photos/wo16-valves-before.jpg",
      "caption": "สภาพวาล์วก่อนทำความสะอาด",
      "uploadedAt": "2026-12-01T10:30:00.000Z"
    },
    {
      "url": "https://storage.cirrusmarine.site/photos/wo16-valves-after.jpg",
      "caption": "ประกอบชุดซีลใหม่และทดสอบแรงดันแล้ว",
      "uploadedAt": "2026-12-01T16:15:00.000Z"
    }
  ],
  "customerSignature": "8a4f9b2e7c10d3f6d41804269e8b6b2fa9513364f849",
  "signatureTimestamp": "2026-12-01T16:45:00.000Z",
  "status": "submitted"
}
```
* **Response `201 Created`:** คืน Record รายงาน `reportNumber` เช่น `TR-2026-0016`

---

### 2.4 ดึงรายงานผลช่างสำหรับใบสั่งงาน (Get Reports by Work Order)
* **Method:** `GET`
* **Path:** `/projects/:projectId/technician-reports`
* **Query Parameters:** `workOrderId` (optional, UUID)
* **Database Source:** `operations.technician_reports`
* **Response `200 OK`:** คืน Array ของ `TechnicianReport`

---

## หมวดที่ 3: ระบบตรวจรับรองคุณภาพ QC (Yard QC Inspections & Checklist)

### 3.1 ดึงรายการผลตรวจ QC ของโครงการ / ใบสั่งงาน (Get Project QC Inspections)
* **Method:** `GET`
* **Path:** `/projects/:projectId/qc-inspections`
* **Query Parameters:** `workOrderId` (optional, UUID)
* **Database Source:** `operations.qc_inspections` JOIN `operations.qc_checklist_items`
* **Response `200 OK`:**
```json
[
  {
    "id": "qc-uuid-001",
    "projectId": "a1234567-bcde-4f01-9234-56789abcdef0",
    "workOrderId": "f51275bf-6bb6-4dfc-a496-c1e138a0c201",
    "inspectionNumber": "QC-2026-081",
    "title": "การตรวจรับรองคุณภาพระบบวาล์วและแรงดัน (Yard QC Inspection)",
    "type": "process",
    "status": "passed",
    "scheduledDate": "2026-11-25",
    "completedDate": "2026-11-25T10:30:00.000Z",
    "inspectorId": "user-uuid-qc-officer",
    "inspectorName": "วิศวกรตรวจการคุณภาพ (QC Engineer)",
    "overallScore": 98.0,
    "findings": "ผ่านเกณฑ์มาตรฐานความปลอดภัยทางเรือทุกรายการ",
    "correctiveActions": "ไม่มี (อนุมัติส่งต่อขั้นสุดท้าย)",
    "checklistItems": [
      {
        "id": "item-01",
        "category": "Pressure Test",
        "description": "Pressure & Leak Test (25 Bar)",
        "result": "passed",
        "notes": "ทนแรงดัน 25 บาร์ต่อเนื่อง 30 นาที ไม่พบรอยรั่วซึม"
      },
      {
        "id": "item-02",
        "category": "Alignment",
        "description": "Shaft Alignment",
        "result": "passed",
        "notes": "0.02 mm (< 0.05)"
      },
      {
        "id": "item-03",
        "category": "Torque",
        "description": "Bolt Torque Verification",
        "result": "passed",
        "notes": "ขันแน่นทอร์กน็อตหน้าแปลนตามสเปกโรงงาน"
      }
    ]
  }
]
```

---

### 3.2 บันทึกผลตรวจ QC ใหม่ (Record QC Inspection)
* **Method:** `POST`
* **Path:** `/projects/:projectId/qc-inspections`
* **Database Target:** `operations.qc_inspections` + `operations.qc_checklist_items`
* **Request Body:**
```json
{
  "workOrderId": "f51275bf-6bb6-4dfc-a496-c1e138a0c201",
  "title": "การตรวจรับรองคุณภาพงานซ่อมระบบวาล์วไอเสีย",
  "type": "final",
  "status": "passed",
  "scheduledDate": "2026-11-25",
  "completedDate": "2026-11-25T10:30:00.000Z",
  "overallScore": 98.0,
  "findings": "งานเรียบร้อยสมบูรณ์พร้อมทดสอบเดินเรือ",
  "checklistItems": [
    {
      "category": "Pressure Test",
      "description": "Pressure & Leak Test (25 Bar)",
      "result": "passed",
      "notes": "25 Bar PASS"
    },
    {
      "category": "Alignment",
      "description": "Shaft Alignment",
      "result": "passed",
      "notes": "0.02 mm (< 0.05)"
    },
    {
      "category": "Torque",
      "description": "Bolt Torque Verification",
      "result": "passed",
      "notes": "PASS"
    }
  ]
}
```
* **Response `201 Created`:** คืน Record การตรวจ QC พร้อม ID และเลขที่ `inspectionNumber`

---

## หมวดที่ 4: การอนุมัติส่งมอบงานขั้นสุดท้าย (Final Delivery & Handover Sign-off)

### 4.1 ผู้จัดการอู่เรืออนุมัติปิดใบงาน (Superintendent Approval)
* **Method:** `POST`
* **Path:** `/projects/:projectId/work-orders/:workOrderId/superintendent-approve`
* **Database Action:** อัปเดต `operations.work_orders.status = 'completed'` และบันทึก Log การอนุมัติ
* **Request Body:**
```json
{
  "approverName": "Owen (Yard Superintendent / Marine Engineer)",
  "comments": "ตรวจรับรองตามผล QC ผ่านเกณฑ์มาตรฐาน",
  "approvedAt": "2026-11-26T11:00:00.000Z"
}
```
* **Response `200 OK`:**
```json
{
  "workOrderId": "f51275bf-6bb6-4dfc-a496-c1e138a0c201",
  "status": "completed",
  "superintendentApproved": true,
  "approvedAt": "2026-11-26T11:00:00.000Z"
}
```

---

### 4.2 ตัวแทนเจ้าของเรือ / กัปตันลงนามรับมอบ (Customer Handover Sign-off)
* **Method:** `POST`
* **Path:** `/projects/:projectId/handover-signoff`
* **Database Target:** `portal.client_feedback` หรือ `projects.projects`
* **Request Body:**
```json
{
  "representativeName": "ตัวแทนเจ้าของเรือ / กัปตัน (Authorized Vessel Representative)",
  "vesselId": "v-001",
  "acceptanceStatus": "accepted",
  "digitalSignature": "c782e44f190a6d21e84a51...",
  "signedAt": "2026-11-26T11:15:00.000Z",
  "notes": "ตรวจรับสภาพเรือเรียบร้อย พร้อมสำหรับ Sea Trial"
}
```
* **Response `200 OK`:**
```json
{
  "projectId": "a1234567-bcde-4f01-9234-56789abcdef0",
  "deliveryStatus": "fully_approved",
  "isReadyForSeaTrial": true
}
```

---

## หมวดที่ 5: การจัดการใบสั่งงานซ่อม (Project Work Orders)

### 5.1 ดึงรายการ Work Orders ทั้งหมดของโครงการ (Get Work Orders)
* **Method:** `GET`
* **Path:** `/projects/:projectId/work-orders`
* **Database Source:** `operations.work_orders` LEFT JOIN `operations.work_order_technicians`
* **Response `200 OK`:**
```json
[
  {
    "id": "f51275bf-6bb6-4dfc-a496-c1e138a0c201",
    "projectId": "a1234567-bcde-4f01-9234-56789abcdef0",
    "number": "WO-000016",
    "title": "Overhaul Main Engine Exhaust Valves",
    "description": "ถอดประกอบฝาสูบและวาล์วไอเสีย",
    "workTypeId": "wt-001",
    "jobSystem": "main_engine",
    "workNature": "rebuild",
    "priority": "high",
    "status": "in_progress",
    "scheduleStart": "2026-11-26",
    "scheduleEnd": "2026-11-30",
    "estimatedHours": "10.00",
    "actualHours": "8.00",
    "billable": true,
    "assignedTo": "1becbc4e-3577-4c25-994d-65be2f6ad328",
    "technicians": [
      {
        "id": "1becbc4e-3577-4c25-994d-65be2f6ad328",
        "name": "Bom V.2"
      }
    ],
    "createdAt": "2026-11-26T01:30:00.000Z"
  }
]
```

---

### 5.2 สร้าง Work Order ใหม่ (Create Work Order)
* **Method:** `POST`
* **Path:** `/projects/:projectId/work-orders`
* **Database Target:** `operations.work_orders`
* **Request Body:**
```json
{
  "title": "Overhaul Main Engine Exhaust Valves",
  "description": "ถอดประกอบฝาสูบและวาล์วไอเสีย",
  "workTypeId": "wt-001",
  "jobSystem": "main_engine",
  "workNature": "rebuild",
  "priority": "high",
  "status": "open",
  "scheduleStart": "2026-11-26",
  "scheduleEnd": "2026-11-30",
  "estimatedHours": 10.0,
  "billable": true,
  "notes": "ต้องประสานงานกับช่างเครื่องยนต์"
}
```
* **Response `201 Created`:** คืน Work Order ที่มี `number` ถูก Generate อัตโนมัติ (เช่น `WO-000017`)

---

### 5.3 อัปเดต Work Order (Update Work Order)
* **Method:** `PATCH`
* **Path:** `/projects/:projectId/work-orders/:workOrderId`
* **Request Body:** รองรับ Partial Update (ส่งเฉพาะฟิลด์ที่ต้องการเปลี่ยน เช่น `status`, `priority`, `estimatedHours`, `actualHours`, `scheduleStart`, `scheduleEnd`, `assignedTo`, `notes`)
*(หมายเหตุ: ฟิลด์ progress ถูกถอดออกจาก operations.work_orders เพื่อให้สอดคล้องกับ UX จริงที่ช่างเป็นผู้รายงานงานจริง และระบบคำนวณ % ความคืบหน้ารวมของโครงการจากจำนวนใบงานที่เสร็จสิ้นแทน)*

---

## หมวดที่ 6: การเบิกใช้อะไหล่และตัดสต็อก (Job Parts & Warehouse Integration)

### 6.1 ดึงรายการอะไหล่ที่เบิกใช้ในโครงการ (Get Job Parts)
* **Method:** `GET`
* **Path:** `/projects/:projectId/job-parts`
* **Query Parameters:** `workOrderId` (optional, UUID)
* **Database Source:** `operations.job_parts` JOIN `inventory.items`
* **Response `200 OK`:**
```json
[
  {
    "id": "part-uuid-001",
    "projectId": "a1234567-bcde-4f01-9234-56789abcdef0",
    "workOrderId": "f51275bf-6bb6-4dfc-a496-c1e138a0c201",
    "itemId": "item-uuid-valve-seal",
    "partName": "Exhaust Valve Spindle & Seal Kit",
    "partNumber": "MAN-B&W-35MC-V01",
    "quantity": 2,
    "unit": "SET",
    "unitPrice": 4500.0,
    "totalPrice": 9000.0,
    "status": "reserved",
    "warehouseId": "wh-main-01",
    "warehouseName": "Main Yard Warehouse Berth 2",
    "reservedAt": "2026-11-26T09:00:00.000Z"
  }
]
```

---

### 6.2 เพิ่มการเบิกอะไหล่และจองสต็อก (Add Job Part & Reserve Stock)
* **Method:** `POST`
* **Path:** `/projects/:projectId/job-parts`
* **Database Action:** สร้างใน `operations.job_parts` และสร้างการจองใน `inventory.stock_reservations`
* **Request Body:**
```json
{
  "workOrderId": "f51275bf-6bb6-4dfc-a496-c1e138a0c201",
  "itemId": "item-uuid-valve-seal",
  "quantity": 2,
  "warehouseId": "wh-main-01",
  "notes": "เบิกเปลี่ยนตามรอบ Overhaul"
}
```

---

## ตารางสรุป Mapping ระหว่าง Endpoint กับ Database Tables

| Endpoint URL | HTTP Method | Database Table / View ที่เกี่ยวข้อง |
|---|---|---|
| `/work-assignments` | `GET` | View `operations.v_technician_dispatches` |
| `/work-assignments` | `POST` | `hr.work_assignments` + `operations.work_order_technicians` |
| `/work-assignments/:id` | `PATCH`, `DELETE` | `hr.work_assignments` |
| `/team-members` | `GET` | `core.employees` + `core.users` |
| `/work-sessions` | `POST` | `hr.work_sessions` (Check-in พร้อม GPS) |
| `/work-sessions/:id` | `PATCH` | `hr.work_sessions` (Check-out & คำนวณชั่วโมงทำงาน) |
| `/technician-reports` | `POST`, `GET` | `operations.technician_reports` (รายงาน & ลายเซ็นช่าง) |
| `/projects/:id/qc-inspections` | `GET`, `POST` | `operations.qc_inspections` + `operations.qc_checklist_items` |
| `/projects/:id/work-orders/:woId/superintendent-approve` | `POST` | `operations.work_orders.status` |
| `/projects/:id/handover-signoff` | `POST` | `projects.projects` + `portal.client_feedback` |
| `/projects/:id/work-orders` | `GET`, `POST` | `operations.work_orders` + `operations.work_order_technicians` |
| `/projects/:id/work-orders/:id` | `GET`, `PATCH`, `DELETE` | `operations.work_orders` |
| `/projects/:id/job-parts` | `GET`, `POST`, `DELETE` | `operations.job_parts` + `inventory.stock_reservations` |

---
**หมายเหตุสำหรับทีม Backend:**  
ไฟล์ Migration คำสั่ง SQL ที่ตรงกับโครงสร้าง Endpoint ด้านบนนี้ทั้งหมด ได้จัดเตรียมไว้ให้แล้วที่:  
`C:\Users\PC\Downloads\003_full_ship_repair_migration.sql` สามารถรันเข้าฐานข้อมูลหลักได้ทันทีอย่างปลอดภัย (Wrap Transaction + Idempotent IF NOT EXISTS)
