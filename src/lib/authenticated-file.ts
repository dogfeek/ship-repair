// Provisional frontend helper for JWT-protected `/storage/files/*` endpoints.
// Fetches protected files with `Authorization: Bearer <token>` and opens or
// downloads them via a revocable Blob URL; easy to adjust or remove later.
import { BASE_URL, getAuthToken } from "@/api/client.ts";

export function isProtectedApiUrl(url: string): boolean {
  return Boolean(url) && url.startsWith(BASE_URL);
}

export async function fetchAuthenticatedImageAsDataUrl(url: string): Promise<string | null> {
  if (!isProtectedApiUrl(url)) return url;
  try {
    const token = getAuthToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(url, { method: "GET", headers });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function openAuthenticatedFile(
  url: string,
  filename = "attachment",
  download = false,
): Promise<void> {
  if (!isProtectedApiUrl(url)) {
    if (download) {
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }

  const token = getAuthToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { method: "GET", headers });
  if (!res.ok) {
    throw new Error(`Failed to load file (HTTP ${res.status})`);
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);

  if (download) {
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return;
  }

  window.open(objectUrl, "_blank", "noopener,noreferrer");
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}
