import { useEffect, useState } from "react";
import { useLanguage } from "@/contexts/language.tsx";
import { cn } from "@/lib/utils.ts";

/**
 * Truncates long text cleanly (without leaving lone ellipses on blank lines)
 * and provides an inline "อ่านทั้งหมด / Read more" toggle.
 */
export function ExpandableText({
  text,
  maxChars = 140,
  maxLines = 3,
  singleLinePreview = false,
  className,
  stopPropagation = false,
}: {
  text: string;
  maxChars?: number;
  maxLines?: number;
  singleLinePreview?: boolean;
  className?: string;
  stopPropagation?: boolean;
}) {
  const { lang } = useLanguage();
  const [expanded, setExpanded] = useState(false);

  const safeText = typeof text === "string" ? text : text == null ? "" : String(text);

  useEffect(() => {
    setExpanded(false);
  }, [safeText]);

  const normalizedSingle = safeText.replace(/\s+/g, " ").trim();
  const lines = safeText.split("\n").map((l) => l.trimEnd());
  const isOverflowing = singleLinePreview
    ? normalizedSingle.length > maxChars
    : safeText.length > maxChars || lines.length > maxLines;

  if (!isOverflowing) {
    return (
      <p className={cn(singleLinePreview ? "truncate" : "whitespace-pre-wrap", className)}>
        {singleLinePreview ? normalizedSingle : safeText}
      </p>
    );
  }

  let preview: string;
  if (singleLinePreview) {
    preview = normalizedSingle.slice(0, maxChars).trimEnd();
  } else {
    preview = lines.slice(0, maxLines).join("\n").trimEnd();
    if (preview.length > maxChars) {
      preview = preview.slice(0, maxChars).trimEnd();
    }
  }

  return (
    <p className={cn(expanded ? "whitespace-pre-wrap" : singleLinePreview ? "leading-snug" : "whitespace-pre-wrap", className)}>
      <span>{expanded ? text : `${preview}…`}</span>
      <button
        type="button"
        onClick={(e) => {
          if (stopPropagation) e.stopPropagation();
          setExpanded((prev) => !prev);
        }}
        className="ml-1.5 inline-flex items-center text-[11.5px] font-semibold text-accent hover:underline cursor-pointer"
      >
        {expanded
          ? lang === "th"
            ? "ย่อลง"
            : "Show less"
          : lang === "th"
            ? "อ่านทั้งหมด"
            : "Read more"}
      </button>
    </p>
  );
}
