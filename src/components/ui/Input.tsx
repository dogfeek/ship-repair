import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils.ts";

const base =
  "w-full rounded-[6px] border border-line-strong bg-surface px-3.5 text-[13.5px] text-ink placeholder:text-ink-faint outline-none transition-colors duration-150 hover:border-ink-faint focus:border-accent focus:ring-2 focus:ring-focus-ring/25 disabled:bg-chrome disabled:text-ink-faint";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn(base, "h-10", className)} {...props} />
));
Input.displayName = "Input";

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(base, "py-2.5 leading-relaxed resize-none", className)} {...props} />
));
Textarea.displayName = "Textarea";
