import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 text-center">
      <h1 className="font-display text-[56px] font-normal leading-none tracking-[0.01em] text-ink">404</h1>
      <p className="text-sm text-ink-muted">This page doesn't exist.</p>
      <Link to="/vessels" className="inline-flex h-9 items-center rounded-(--radius-md) bg-accent px-4 text-sm font-semibold text-accent-ink hover:bg-accent-hover">
        Back to Vessels
      </Link>
    </div>
  );
}
