import { Link } from "react-router-dom";
import { useLanguage } from "@/contexts/language.tsx";

export default function NotFoundPage() {
  const { lang } = useLanguage();
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 text-center">
      <h1 className="font-display text-[48px] font-bold leading-none text-ink">404</h1>
      <p className="text-sm text-ink-muted">
        {lang === "th" ? "ไม่พบหน้าที่คุณต้องการ" : "This page doesn't exist."}
      </p>
      <Link to="/dashboard" className="inline-flex h-9 items-center rounded-(--radius-md) bg-accent px-4 text-sm font-semibold text-accent-ink hover:bg-accent-hover">
        {lang === "th" ? "กลับไปหน้าแดชบอร์ด" : "Back to Dashboard"}
      </Link>
    </div>
  );
}
