import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      position="top-right"
      toastOptions={{
        classNames: {
          toast: "rounded-(--radius-md)! border! border-line! bg-surface! text-ink! shadow-[0_8px_24px_rgba(18,22,29,0.14)]! font-sans!",
          title: "font-semibold!",
          success: "border-success/30! [&_[data-icon]]:text-success!",
          error: "border-danger/30! [&_[data-icon]]:text-danger!",
        },
      }}
    />
  );
}
