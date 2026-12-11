// Provisional frontend adapter for JWT-protected `/storage/files/*` endpoints.
// Fetches protected media with `Authorization: Bearer <token>` and converts to
// a revocable Blob URL; can be simplified or removed if the backend switches
// to public/pre-signed URLs later.
import { useEffect, useState, type MouseEventHandler } from "react";
import { ImageOff } from "lucide-react";
import { getAuthToken } from "@/api/client.ts";
import { isProtectedApiUrl } from "@/lib/authenticated-file.ts";
import { cn } from "@/lib/utils.ts";

interface AuthenticatedImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  onClick?: MouseEventHandler<HTMLImageElement>;
  loading?: "eager" | "lazy";
}

export function AuthenticatedImage({
  src,
  alt,
  className,
  fallbackClassName,
  onClick,
  loading,
}: AuthenticatedImageProps) {
  const needsAuthFetch = isProtectedApiUrl(src);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | "error" | null>(null);

  useEffect(() => {
    if (!needsAuthFetch) {
      setBlobUrl(null);
      setErrorStatus(null);
      return;
    }

    const controller = new AbortController();
    let createdUrl: string | null = null;
    setBlobUrl(null);
    setErrorStatus(null);

    const token = getAuthToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    fetch(src, {
      method: "GET",
      headers,
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(String(res.status));
        }
        const blob = await res.blob();
        if (controller.signal.aborted) return;
        if (blob.size === 0 || (blob.type && !blob.type.startsWith("image/"))) {
          throw new Error("Invalid image payload");
        }
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        const parsed = err instanceof Error ? Number(err.message) : NaN;
        setErrorStatus(Number.isFinite(parsed) && parsed > 0 ? parsed : "error");
      });

    return () => {
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [src, needsAuthFetch]);

  if (!needsAuthFetch) {
    return errorStatus !== null ? (
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-1 bg-chrome/70 px-2 py-3 text-center text-[11px] text-ink-faint",
          fallbackClassName,
        )}
        title="Photo unavailable"
      >
        <ImageOff className="h-4 w-4 shrink-0 opacity-70" />
        <span className="line-clamp-2 leading-tight">Photo unavailable</span>
      </div>
    ) : (
      <img
        src={src}
        alt={alt}
        className={className}
        onClick={onClick}
        onError={() => setErrorStatus("error")}
        loading={loading}
      />
    );
  }

  if (errorStatus !== null) {
    const label =
      typeof errorStatus === "number"
        ? `Photo unavailable (${errorStatus})`
        : "Photo unavailable";
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-1 bg-chrome/70 px-2 py-3 text-center text-[11px] text-ink-faint",
          fallbackClassName,
        )}
        title={label}
      >
        <ImageOff className="h-4 w-4 shrink-0 opacity-70" />
        <span className="line-clamp-2 leading-tight">{label}</span>
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div
        className={cn("h-full w-full animate-pulse bg-chrome/60", fallbackClassName)}
        aria-label={alt}
      />
    );
  }

  return (
    <img
      src={blobUrl}
      alt={alt}
      className={className}
      onClick={onClick}
      onError={() => setErrorStatus("error")}
      loading={loading}
    />
  );
}
