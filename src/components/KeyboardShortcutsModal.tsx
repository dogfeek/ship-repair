import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Keyboard, X } from "lucide-react";
import { useLanguage } from "@/contexts/language.tsx";

type ShortcutItem = {
  keys: string[];
  label: { th: string; en: string };
};

const GENERAL_SHORTCUTS: ShortcutItem[] = [
  { keys: ["Ctrl", "K"], label: { th: "เปิดค้นหาด่วน (Command Palette)", en: "Open Quick Search (Command Palette)" } },
  { keys: ["/"], label: { th: "โฟกัสช่องค้นหาในหน้าปัจจุบัน", en: "Focus search bar on current page" } },
  { keys: ["["], label: { th: "ย่อ / ขยายแถบเมนูด้านซ้าย", en: "Toggle sidebar collapse" } },
  { keys: ["?"], label: { th: "แสดงหน้าต่างคีย์ลัดนี้", en: "Show keyboard shortcuts" } },
];

const NAV_SHORTCUTS: ShortcutItem[] = [
  { keys: ["G", "D"], label: { th: "ไปที่แดชบอร์ดปฏิบัติงาน", en: "Go to Operations Dashboard" } },
  { keys: ["G", "V"], label: { th: "ไปที่รายการเรือ", en: "Go to Vessels" } },
  { keys: ["G", "P"], label: { th: "ไปที่เบิก–คืนอะไหล่", en: "Go to Requisitions" } },
  { keys: ["G", "C"], label: { th: "ไปที่ข้อมูลลูกค้า", en: "Go to Clients" } },
  { keys: ["G", "T"], label: { th: "ไปที่ช่างเทคนิค", en: "Go to Technicians" } },
  { keys: ["G", "R"], label: { th: "ไปที่ศูนย์รายงานภาคสนาม", en: "Go to Field Reports" } },
  { keys: ["G", "S"], label: { th: "ไปที่ตั้งค่าหมวดหมู่งาน", en: "Go to Work Types Settings" } },
];

function KeyCap({ children }: { children: string }) {
  return (
    <kbd className="inline-flex min-w-[24px] items-center justify-center rounded-[5px] border border-line-strong bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink shadow-[0_1px_0_0_var(--border-strong)]">
      {children}
    </kbd>
  );
}

export function KeyboardShortcutsModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { lang } = useLanguage();

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0B1F3A]/30 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in data-[state=closed]:animate-out data-[state=closed]:fade-out" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[88vh] w-[92vw] max-w-[520px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[10px] border border-line border-t-2 border-t-navbar bg-surface shadow-[0_20px_50px_-12px_rgba(11,31,58,0.28)] focus:outline-none data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95">
          {/* Crisp Light Architectural Header */}
          <div className="relative flex shrink-0 items-start justify-between border-b border-line bg-surface px-6 py-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-[7px] border border-line bg-canvas text-ink-muted">
                <Keyboard className="h-4 w-4" />
              </span>
              <div>
                <DialogPrimitive.Title className="font-display text-[17px] font-bold tracking-[-0.015em] text-ink">
                  {lang === "th" ? "คีย์ลัดการใช้งาน (Shortcuts)" : "Keyboard Shortcuts"}
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="text-[12px] text-ink-muted">
                  {lang === "th" ? "ทำงานเร็วขึ้นโดยไม่ต้องละมือจากคีย์บอร์ด" : "Navigate and act faster without leaving the keyboard"}
                </DialogPrimitive.Description>
              </div>
            </div>
            <DialogPrimitive.Close
              aria-label={lang === "th" ? "ปิด" : "Close"}
              className="flex h-8 w-8 items-center justify-center rounded-[7px] text-ink-faint transition-colors hover:bg-chrome hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring cursor-pointer"
            >
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>

          <div className="space-y-5 overflow-y-auto p-6">
            <div>
              <h3 className="mb-2.5 font-label text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-faint">
                {lang === "th" ? "ทั่วไป" : "General"}
              </h3>
              <div className="divide-y divide-line rounded-(--radius-md) border border-line bg-surface">
                {GENERAL_SHORTCUTS.map((item) => (
                  <div key={item.keys.join("+")} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <span className="text-[13px] text-ink">{item.label[lang]}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <span key={k} className="inline-flex items-center gap-1">
                          {idx > 0 && <span className="text-[10px] text-ink-faint">+</span>}
                          <KeyCap>{k}</KeyCap>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-2.5 font-label text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-faint">
                {lang === "th" ? "นำทางด่วน (กด G แล้วตามด้วยตัวอักษร)" : "Quick Navigation (Press G then key)"}
              </h3>
              <div className="divide-y divide-line rounded-(--radius-md) border border-line bg-surface">
                {NAV_SHORTCUTS.map((item) => (
                  <div key={item.keys.join("-")} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <span className="text-[13px] text-ink">{item.label[lang]}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <span key={k} className="inline-flex items-center gap-1">
                          {idx > 0 && <span className="text-[10px] text-ink-faint">→</span>}
                          <KeyCap>{k}</KeyCap>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
