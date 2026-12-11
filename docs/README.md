# ศูนย์รวมเอกสารโปรเจกต์ (`docs/`)

เอกสารทั้งหมดถูกจัดแยกตามหมวดหมู่เพื่อให้เปิดอ่านและส่งต่อได้ง่ายเมื่อย้ายเครื่องหรือมีผู้พัฒนาเข้ามารับช่วงต่อ:

---

## 1. [`architecture/`](architecture/) — โครงสร้างระบบ, API Spec และการส่งมอบงาน
| ไฟล์ | เนื้อหา |
|---|---|
| [PROJECT_HANDOFF.md](architecture/PROJECT_HANDOFF.md) | **อ่านไฟล์นี้ก่อน** — สรุปฟีเจอร์ทั้งหมด, Routes/RBAC, ข้อจำกัดปัจจุบัน, Backlog และโปรเจกต์คู่ขนาน (`cirrus-accounting-web`) |
| [SYSTEM_OVERVIEW.md](architecture/SYSTEM_OVERVIEW.md) | ภาพรวมสถาปัตยกรรม, Design System, Flow การทำงานหลัก 6 ระบบ |
| [API_ENDPOINTS_NEEDED.md](architecture/API_ENDPOINTS_NEEDED.md) | สเปก API Endpoints และ Mapping กับตาราง PostgreSQL |
| [INTEGRATION_HANDOFF.md](architecture/INTEGRATION_HANDOFF.md) | บันทึกการเชื่อมต่อระหว่าง Frontend กับ NestJS Backend / DB |
| [MIGRATION_PHASE3_GUIDE.md](architecture/MIGRATION_PHASE3_GUIDE.md) | คู่มือรัน SQL Migration Phase 3 (`005`) |

---

## 2. [`reports/`](reports/) — รายงานความคืบหน้ารายวัน (Progress Reports)
เรียงจากล่าสุดไปเก่า:
- [PROGRESS_REPORT_11_12.md](reports/PROGRESS_REPORT_11_12.md) — **11 ธ.ค. 2026:** Fallback ชื่อช่าง (`username`/`email`), จัดระเบียบ `docs/`, Recharts บน Dashboard, บีบหน้าเบิก–คืนอะไหล่ (`max-w-5xl`), จับคู่รูปและ `work_session` ในรายงานช่าง
- [PROGRESS_REPORT_10_12.md](reports/PROGRESS_REPORT_10_12.md) — **10 ธ.ค. 2026:** แก้ Vercel 404 (`vercel.json`), เมนูแยก `เบิก–คืนอะไหล่` 2 ชั้น, ตัวกรอง `คืนครบแล้ว`, ระบบชื่อเล่นช่าง (`nickname`), และสร้างเว็บฝ่ายบัญชี (`cirrus-accounting-web`)
- [PROGRESS_REPORT_09_12.md](reports/PROGRESS_REPORT_09_12.md) — **9 ธ.ค. 2026:** แยกใบเบิก–คืนต่อใบสั่งงาน, ล็อกวันเวลาคืนอัตโนมัติ, ตารางเบิก–คืน 5 คอลัมน์
- [PROGRESS_REPORT_30_02.md](reports/PROGRESS_REPORT_30_02.md) — **30 พ.ย. – 2 ธ.ค. 2026:** Operations Portal, หน้ารายละเอียดรายงาน, วันลา, ใบเสนอราคา, เชื่อมคลังสินค้าจริง
- [PROGRESS_REPORT_26_28.md](reports/PROGRESS_REPORT_26_28.md) — **26 – 28 พ.ย. 2026:** รายงานช่าง DB-First, ปฏิทินจ่ายงาน และระบบเบิกพัสดุ

---

## 3. [`superpowers/`](superpowers/) — สเปกและแผนออกแบบภายใน
- [plans/2026-11-23-ship-repair-ui-redesign.md](superpowers/plans/2026-11-23-ship-repair-ui-redesign.md)
- [specs/2026-11-23-ship-repair-ui-redesign-design.md](superpowers/specs/2026-11-23-ship-repair-ui-redesign-design.md)
