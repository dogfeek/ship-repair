# Ship Repair UI Redesign — Page-level, low-impact (design)

วันที่: 2026-11-23  
โปรเจกต์: `D:\ship-repair-system-main` (React 19 + Vite 7 + Tailwind 4)

## Intent / ทำไม

ต้องการยกระดับหน้าตาแอปจาก “สะอาดแต่โล่ง” เป็นระบบภาพที่ชัดเจนตามสัดส่วนสีที่กำหนด:
**60% ขาวไม่สุด / 30% deep navy / 10% turquoise** โดย **ไม่เปลี่ยนพฤติกรรมแอป** ไม่แตะ API/context/hook/mutation และไม่สร้างความเสี่ยงต่อข้อมูล

## Goals

1. เปลี่ยนโทนทั้งแอปตาม 60/30/10 ด้วย design token เดิม (`--canvas`, `--surface`, `--chrome`, `--ink`, `--accent`)
2. ปรับ `AppShell` ให้เป็น **navy top bar** (ไม่เปลี่ยนเป็น sidebar — โครงสร้างเดิมตั้งใจใช้ top bar เพราะมี 3 destination หลัก)
3. เพิ่ม component นำเสนอใหม่ 2 ตัว (`PageHeader`, `Panel`) แล้วใช้แทน markup ซ้ำ ๆ ในหน้าต่าง ๆ
4. ปรับ state ของ component พื้นฐาน (Button/Input/Field/Tag) ให้มี focus/hover/disabled ที่ชัดเจนและเข้าถึงได้
5. ติดตั้งเฉพาะเครื่องมือที่ช่วยทำงานโดยไม่เพิ่ม dependency รันไทม์

## Non-goals

- ไม่เปลี่ยนโครงสร้างนำทาง (ยังเป็น top bar + breadcrumb เหมือนเดิม)
- ไม่เพิ่ม sidebar, dashboard ใหม่, กราฟ, หรือ illustration หนัก ๆ
- ไม่แตะ `src/api/`, `src/contexts/`, `src/hooks/`, `src/lib/`, backend หรือ `.env`
- ไม่เปลี่ยนข้อความ/-label/logic ของฟอร์มหรือตาราง
- ไม่ลง daisyUI / Flowbite / shadcn CLI / Storybook (มี component คล้าย shadcn อยู่แล้วใน `src/components/ui/`)

## Constraints

- ต้องใช้ชื่อ token เดิมเป็น source of truth (ใน `@theme inline` มี `--color-* : var(--*)` อยู่แล้ว)
- **Ruling ระหว่างทำ:** `--chrome` ยังเป็นเทาอ่อน (`#eef1f5`) เพราะถูกใช้เป็น hover/skeleton/gadget surface หลายสิบจุด ถ้าเปลี่ยนเป็น navy จะเข้มเกิน → เพิ่ม `--navbar: var(--navy-900)` ใช้กับ top bar และ table header แทน (ยังได้ navy 30% ตามโทน)
- สี status (`--danger`, `--success`, `--urgent`, `--progress`) **สงวนสำหรับสถานะ** ห้ามใช้ตกแต่ง
- turquoise สด `#14B8A6` ใช้กับข้อความขาวไม่ได้ (contrast ต่ำ) → ใช้ `#0F766E` สำหรับพื้นหลังปุ่ม/ข้อความ และ `#14B8A6` สำหรับเส้น/จุด/focus เท่านั้น
- ต้องรักษา focus ring, keyboard nav, contrast ตาม WCAG AA
- ฟอนต์เดิม Manrope + IBM Plex Mono ใช้ต่อ (โหลดใน `index.html` แล้ว)

## Approaches

| ทางเลือก | ข้อดี | ข้อเสีย |
|---|---|---|
| A. เปลี่ยน token อย่างเดียว | แก้ 4 ไฟล์ ~20 บรรทัด, ย้อนง่ายสุด | ได้แค่ re-skin ไม่ใช่ redesign |
| **B. token + shell + component นำเสนอ + สลับ class ตามหน้า (เลือก)** | หน้าตาเปลี่ยนระดับหน้าจริง แต่ logic ไม่ถูกแตะ | แตะ ~15 ไฟล์ ต้องระวัง class ที่ใช้ซ้ำ |
| C. ออกแบบ layout ใหม่ทั้งหมด | เปลี่ยนโครงสร้างได้อิสระ | กระทบสูง เสี่ยงต่อ regression |

เลือก **B** เพราะตรงตามที่ผู้ใช้ต้องการ (“ออกแบบใหม่ระดับหน้าแต่ไม่ส่งผลกระทบมาก”)

## Design — tokens (3 ชั้น)

```css
/* Primitive */
--paper-50: #f6f7f9;   /* ขาวไม่สุด */
--paper-0: #ffffff;    /* การ์ด */
--navy-900: #0b1b33;   /* deep navy */
--navy-800: #142945;
--teal-700: #0f766e;   /* turquoise เข้ม */
--teal-500: #14b8a6;   /* turquoise สด */
--teal-50: #e8fbf7;

/* Semantic (ใช้ชื่อเดิม) */
--canvas: var(--paper-50);
--surface: var(--paper-0);
--chrome: var(--navy-900);
--ink: var(--navy-900);
--ink-muted: #4a5a73;
--accent: var(--teal-700);
--accent-ink: #ffffff;
--accent-tint: var(--teal-50);
--line: #dde2e9;

/* Component */
--nav-active-bar: var(--teal-500);
--button-primary-hover: #0b5f59;
--focus-ring: var(--teal-500);
```

การใช้งาน 10% turquoise: active nav underline, focus ring, ปุ่ม primary, selected pill, ไอคอนเด่นเท่านั้น

## Design — shell & components

### `src/components/AppShell.tsx`
- top bar (`<header>`) จาก `bg-surface` → `bg-chrome` (navy) สูง 56px เหมือนเดิม
- logo anchor icon เป็น `--teal-500`, ข้อความ “Ship Repair” สีขาว
- NavLink: ข้อความ `text-white/70`, active → `text-white` + `border-nav-active-bar`
- user name → `text-white/70`, logout button hover → `bg-white/10`
- `<main>` ยัง `bg-canvas` เหมือนเดิม

### Component ใหม่ (presentational only)
- `src/components/ui/PageHeader.tsx` — props: `title: string`, `description?: string`, `actions?: ReactNode`; เรียบ h1 + eyebrow เส้น turquoise สั้น ๆ + slot ปุ่ม
- `src/components/ui/Panel.tsx` — props: `children`, `className?`, `padding?: 'sm'|'md'`; การ์ดขาว `bg-surface border border-line rounded-(--radius-lg)` + เงาเบา ๆ

### Component เดิมที่ปรับ state
- `Button.tsx`: primary hover `#0b5f59` (แทน `#2443b8`), เพิ่ม `focus-visible:ring-2 focus-visible:ring-(--focus-ring)`; secondary border ใช้ `--line`
- `Input.tsx`, `Field.tsx`: focus border turquoise + ring, error state ใช้ `--danger`
- `Tag.tsx`: variantSelected ใช้ `--accent-tint` + `--accent`
- `Toaster.tsx`: ให้ toast เข้ากับ navy/turquoise (ถ้าปรับได้โดยไม่แตะ sonner API)

### Hardcoded ที่ต้องเก็บ
- `src/pages/NotFoundPage.tsx:8` hover `#2443b8` → `var(--button-primary-hover)`
- `src/components/drawers/ProjectDrawer.tsx:40` `COLORS` เปลี่ยน `#2b4fd6` → `#0f766e` (ยังเป็น palette ไม่ใช่ status)

## Design — page-by-page (สลับ class/ห่อ component เท่านั้น)

| ไฟล์ | การเปลี่ยน |
|---|---|
| `LoginPage.tsx` | card ขาวบน `bg-canvas`, หัวข้อ navy, logo turquoise, ปุ่ม primary turquoise, เพิ่มเส้น turquoise ใต้หัวข้อ + footer เล็ก ๆ (ไม่เพิ่ม illustration หนัก) |
| `VesselsPage.tsx` | ใช้ `PageHeader`, รายการห่อ `Panel`, search input ใช้ token เดิม |
| `ClientsPage.tsx` | ใช้ `PageHeader` + `Panel` |
| `WorkTypesPage.tsx` | ใช้ `PageHeader` + `Panel` |
| `VesselDetailPage.tsx` | ใช้ `PageHeader` + `Panel` สำหรับ section |
| `ProjectDetailPage.tsx` | ใช้ `PageHeader` + `Panel` สำหรับ section |
| `NotFoundPage.tsx` | ใช้ token ใหม่ + แก้ hover hardcoded |

ห้ามเปลี่ยนการเรียก hook, ไม่เพิ่ม/ลบ props ของ component เดิม (ยกเว้น PageHeader/Panel ที่เป็นของใหม่)

## Tools / plugins

**ไม่ลงซ้ำ (มีอยู่แล้ว):** Tailwind 4 + `@tailwindcss/vite`, `tw-animate-css`, `lucide-react`, Radix, `clsx` + `tailwind-merge`, `sonner`, Google Fonts

**ลงเพิ่ม (dev-only):**
```bash
npm i -D prettier eslint-config-prettier
```
เพิ่ม script `"format": "prettier --write src"` และ `.prettierrc.json`

**VS Code extensions:** Tailwind CSS IntelliSense, Prettier, Color Highlight, Error Lens  
**Browser:** axe DevTools / Accessibility Insights, Lighthouse  
**ข้าม:** shadcn CLI, daisyUI, Flowbite, Storybook

## Verification

- `npm run build` ผ่าน (ต้องไม่เพิ่ม error ใหม่; ถ้ามี error เก่าให้แยกแจ้ง)
- `npm run lint` ต้องไม่เพิ่ม error ใหม่จากไฟล์ที่แก้
- เปิด `http://localhost:6001/login` และหน้าหลักด้วย headless browser → ตรวจ screenshot ว่าได้สี 60/30/10
- ตรวจ focus ring ด้วย keyboard Tab
- ตรวจ contrast ของข้อความบน navy ด้วย axe

## ความเสี่ยง

- `bg-chrome` ถูกใช้เป็น placeholder skeleton loading (`VesselsPage.tsx:68`) → ถ้า chrome กลายเป็น navy skeleton จะเข้มผิด; ต้องเปลี่ยน skeleton ไปใช้ `bg-line` หรือ `bg-canvas` แทน
- `hover:bg-chrome` ในแถวตาราง/`Button secondary` จะกลายเป็น hover navy → ต้องเปลี่ยนเป็น `hover:bg-line/40` หรือ `bg-accent-tint`
- ข้อความสีขาวต้องครบทุกจุดบน navy top bar

## สิ่งที่เหลือให้ builder

สร้าง token + PageHeader/Panel + ปรับ shell/components/pages ตามตาราง, รัน build/lint/screenshot, แล้วสรุปไฟล์ที่เปลี่ยน
