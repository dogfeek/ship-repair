import { Camera, Fingerprint } from "lucide-react";
import { AuthenticatedImage } from "@/components/AuthenticatedImage.tsx";
import { toStorageFileUrl, type WorkSession } from "@/api/work-sessions.ts";
import { useLanguage } from "@/contexts/language.tsx";
import { cn } from "@/lib/utils.ts";

function formatShortTime(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ReportPhotoGallery({
  reportPhotoUrls,
  session,
  onPreview,
  compact = false,
}: {
  reportPhotoUrls?: readonly string[];
  session?: WorkSession | null;
  onPreview: (url: string) => void;
  compact?: boolean;
}) {
  const { lang } = useLanguage();

  const attendancePhotos: {
    kind: "checkin" | "checkout";
    url: string;
    timestamp: string | null;
  }[] = [];

  const checkInUrl = toStorageFileUrl(session?.checkInSelfieStorageKey);
  if (checkInUrl) {
    attendancePhotos.push({
      kind: "checkin",
      url: checkInUrl,
      timestamp: formatShortTime(session?.checkInAt),
    });
  }

  const checkOutUrl = toStorageFileUrl(session?.checkOutSelfieStorageKey);
  if (checkOutUrl && checkOutUrl !== checkInUrl) {
    attendancePhotos.push({
      kind: "checkout",
      url: checkOutUrl,
      timestamp: formatShortTime(session?.checkOutAt),
    });
  }

  const attendanceSet = new Set(attendancePhotos.map((p) => p.url));
  const sitePhotos: string[] = [];
  const seenSite = new Set<string>();
  for (const rawUrl of reportPhotoUrls ?? []) {
    if (typeof rawUrl !== "string") continue;
    const trimmed = toStorageFileUrl(rawUrl.trim());
    if (!trimmed || attendanceSet.has(trimmed) || seenSite.has(trimmed)) continue;
    seenSite.add(trimmed);
    sitePhotos.push(trimmed);
  }

  if (attendancePhotos.length === 0 && sitePhotos.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      {attendancePhotos.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            <Fingerprint className="h-3.5 w-3.5 text-emerald-600" />
            <span>
              {lang === "th"
                ? `รูปยืนยันเข้า–ออกงาน (${attendancePhotos.length})`
                : `Attendance Photos (${attendancePhotos.length})`}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {attendancePhotos.map((item) => (
              <button
                key={`${item.kind}-${item.url}`}
                type="button"
                onClick={() => onPreview(item.url)}
                className="cursor-pointer group flex flex-col overflow-hidden rounded-lg border border-line bg-canvas/60 text-left transition hover:border-accent/60 hover:shadow-xs"
              >
                <div className="relative aspect-4/3 w-full overflow-hidden bg-chrome">
                  <AuthenticatedImage
                    src={item.url}
                    alt={item.kind === "checkin" ? "Check-In photo" : "Check-Out photo"}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                  <span
                    className={cn(
                      "absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-2xs",
                      item.kind === "checkin" ? "bg-emerald-600/90" : "bg-sky-600/90",
                    )}
                  >
                    {item.kind === "checkin"
                      ? lang === "th"
                        ? "เช็กอิน"
                        : "Check-In"
                      : lang === "th"
                        ? "เช็กเอาต์"
                        : "Check-Out"}
                  </span>
                </div>
                {item.timestamp && (
                  <div className="border-t border-line/70 px-2 py-1 font-mono text-[10.5px] text-ink-muted truncate">
                    {item.timestamp}
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {sitePhotos.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            <Camera className="h-3.5 w-3.5 text-accent" />
            <span>
              {lang === "th"
                ? `รูปถ่ายหน้างาน (${sitePhotos.length})`
                : `Site Photos (${sitePhotos.length})`}
            </span>
          </div>
          <div
            className={cn(
              "grid",
              compact ? "grid-cols-3 gap-2" : "grid-cols-2 gap-3 sm:grid-cols-4",
            )}
          >
            {sitePhotos.map((url, idx) => (
              <button
                key={`site-${idx}-${url}`}
                type="button"
                onClick={() => onPreview(url)}
                className="cursor-pointer group relative aspect-4/3 overflow-hidden rounded-lg border border-line bg-chrome transition hover:border-accent/60 hover:shadow-xs"
              >
                <AuthenticatedImage
                  src={url}
                  alt={`Site photo ${idx + 1}`}
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                />
                <span className="absolute bottom-1.5 right-1.5 rounded bg-slate-900/70 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-white">
                  #{idx + 1}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
