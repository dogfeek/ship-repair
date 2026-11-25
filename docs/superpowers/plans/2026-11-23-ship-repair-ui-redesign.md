# Ship Repair UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เปลี่ยนหน้าตาแอปเป็นโทน 60% off-white / 30% deep navy / 10% turquoise แบบไม่แตะ logic/API

**Architecture:** ใช้ชื่อ design token เดิมใน `index.css` เป็นจุดเปลี่ยนกลาง เพิ่ม component นำเสนอ `PageHeader`/`Panel` แล้วสลับ class ในแต่ละหน้า

**Tech Stack:** React 19, Vite 7, Tailwind 4, Radix, lucide-react, sonner (ไม่เพิ่ม runtime dependency)

**Spec:** `docs/superpowers/specs/2026-11-23-ship-repair-ui-redesign-design.md`

## Global Constraints

- ห้ามแตะ `src/api`, `src/contexts`, `src/hooks`, `.env`, backend
- ใช้ชื่อ token เดิม (`--canvas`, `--surface`, `--chrome`, `--ink`, `--accent`)
- สี status สงวนไว้ใช้กับสถานะเท่านั้น
- turquoise เข้ม `#0F766E` สำหรับข้อความ/ปุ่ม, สด `#14B8A6` สำหรับเส้น/จุด/focus
- รักษา focus ring, contrast AA, keyboard nav
- ไม่เปลี่ยน layout ไปเป็น sidebar (ยังเป็น top bar)

## Review Focus

1. `bg-chrome` ที่ใช้เป็น skeleton/row-hover จะเข้มเกิน → ต้องเปลี่ยนเป็น `bg-line/40`
2. ข้อความบน navy top bar ต้องเป็นสีขาว/ขาวจาง
3. active nav ต้องเห็น turquoise underline
4. ปุ่ม primary hover ต้องไม่เหลือ `#2443b8`
5. ต้อง build ผ่านโดยไม่เพิ่ม error ใหม่

---

### Task 1: tokens + base CSS + hardcoded hex

**Files:** `src/index.css`, `src/components/ui/Button.tsx`, `src/pages/NotFoundPage.tsx`, `src/components/drawers/ProjectDrawer.tsx`

- [ ] **Step 1:** ใน `:root` เปลี่ยน `--canvas:#f6f7f9`, `--chrome:#0b1b33`, `--ink:#0b1b33`, `--ink-muted:#4a5a73`, `--line:#dde2e9`, `--accent:#0f766e`, `--accent-tint:#e8fbf7`; เพิ่ม `--navy-800`, `--teal-500`, `--accent-hover:#0b5f59`, `--focus-ring:#14b8a6`
- [ ] **Step 2:** ใน `@theme inline` เพิ่ม alias `--color-accent-hover`, `--color-focus-ring` ถ้าจำเป็น
- [ ] **Step 3:** แก้ hardcoded hover `#2443b8` ใน Button.tsx และ NotFoundPage.tsx → `hover:bg-accent-hover`; แก้ `#2b4fd6` ใน ProjectDrawer COLORS → `#0f766e`
- [ ] **Step 4:** ตรวจด้วย `grep` ว่าไม่เหลือ `#2443b8` / `#2b4fd6`

### Task 2: component นำเสนอ + state polish

**Files:** create `src/components/ui/PageHeader.tsx`, `src/components/ui/Panel.tsx`; modify `Input.tsx`, `Field.tsx`, `Tag.tsx`

- [ ] **Step 1:** สร้าง `PageHeader({title, description?, actions?})` – h1 navy, eyebrow turquoise สั้น, slot action
- [ ] **Step 2:** สร้าง `Panel({children, className?})` – `bg-surface border border-line rounded-(--radius-lg) shadow-sm`
- [ ] **Step 3:** Input focus → `border-accent ring-2 ring-focus-ring/30`
- [ ] **Step 4:** Field label/error ใช้ token เดิม
- [ ] **Step 5:** Tag selected ใช้ `bg-accent-tint text-accent`

### Task 3: shell + login

**Files:** `src/components/AppShell.tsx`, `src/pages/LoginPage.tsx`

- [ ] **Step 1:** top bar → `bg-chrome`, logo/ข้อความขาว, nav active underline `border-focus-ring`
- [ ] **Step 2:** skeleton/row hover `bg-chrome` → `bg-line/40` (ใน AppShell logout hover เป็น `bg-white/10`)
- [ ] **Step 3:** Login card: หัวข้อ navy, logo turquoise, เส้น turquoise ใต้หัวข้อ, ปุ่ม primary turquoise

### Task 4: pages

**Files:** `VesselsPage`, `ClientsPage`, `WorkTypesPage`, `VesselDetailPage`, `ProjectDetailPage`, `NotFoundPage`

- [ ] **Step 1:** หัวหน้า → `<PageHeader title=... actions=...>`
- [ ] **Step 2:** wrapper หลัก/การ์ด → `<Panel>` (เฉพาะที่เป็นการ์ดจริง)
- [ ] **Step 3:** skeleton `bg-chrome` → `bg-line/40`, row hover `hover:bg-chrome` → `hover:bg-line/40`
- [ ] **Step 4:** ห้ามเปลี่ยน hook/props/logic

### Task 5: tools + verification

- [ ] **Step 1:** `npm i -D prettier eslint-config-prettier`, เพิ่ม `.prettierrc.json` และ script `format`
- [ ] **Step 2:** `npm run build` → ต้องไม่เพิ่ม error ใหม่
- [ ] **Step 3:** `npm run lint` → ต้องไม่เพิ่ม error ใหม่
- [ ] **Step 4:** screenshot หน้า login + หลัง login ด้วย headless Edge ตรวจ 60/30/10
