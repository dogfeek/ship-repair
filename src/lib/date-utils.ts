export function toLocalDateKey(value: string | null | undefined): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return trimmed.slice(0, 10);
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
}

export function parseAndFormatWorkDate(dateStr: string, lang: "th" | "en") {
  try {
    const d = new Date(dateStr + "T00:00:00");
    if (isNaN(d.getTime())) {
      return { fullDate: dateStr, relative: "", dayOfWeek: "", monthDay: dateStr, isToday: false, isUpcoming: false };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(d);
    target.setHours(0, 0, 0, 0);

    const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    let relative = "";
    if (diffDays === 0) relative = lang === "th" ? "วันนี้" : "Today";
    else if (diffDays === 1) relative = lang === "th" ? "พรุ่งนี้" : "Tomorrow";
    else if (diffDays === -1) relative = lang === "th" ? "เมื่อวาน" : "Yesterday";
    else if (diffDays > 1) relative = lang === "th" ? `อีก ${diffDays} วัน` : `In ${diffDays} days`;
    else relative = lang === "th" ? `${Math.abs(diffDays)} วันก่อน` : `${Math.abs(diffDays)} days ago`;

    const dayOfWeek = d.toLocaleDateString(lang === "th" ? "th-TH" : "en-US", { weekday: "long" });
    const fullDate = d.toLocaleDateString(lang === "th" ? "th-TH" : "en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const monthDay = d.toLocaleDateString(lang === "th" ? "th-TH" : "en-US", {
      month: "short",
      day: "numeric",
    });

    return {
      fullDate,
      relative,
      dayOfWeek,
      monthDay,
      isToday: diffDays === 0,
      isUpcoming: diffDays >= 0,
    };
  } catch {
    return { fullDate: dateStr, relative: "", dayOfWeek: "", monthDay: dateStr, isToday: false, isUpcoming: false };
  }
}
