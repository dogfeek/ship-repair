import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast:
            "rounded-[10px]! border! border-[#1E3A5F]! border-b-2! border-b-[#2DD4BF]! bg-[#0B1F3A]! text-white! shadow-[0_10px_25px_-5px_rgba(11,31,58,0.28)]! font-sans!",
          title: "font-semibold! text-white!",
          description: "text-white/75!",
          success: "[&_[data-icon]]:text-[#2DD4BF]!",
          error: "border-b-[#EF4444]! [&_[data-icon]]:text-[#FCA5A5]!",
        },
      }}
    />
  );
}
