export type ApiResponse<T> = {
  success: boolean;
  message: string;
  data?: T;
  error?: { code?: string };
};

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  const json = (await response.json().catch(() => null)) as ApiResponse<T> | null;
  if (!response.ok || !json?.success) {
    throw new Error(json?.message ?? "Request failed");
  }
  return json.data as T;
}

export const csvDownloadFilename = (prefix: string, at: Date = new Date()): string =>
  `${prefix}-${at.toISOString().slice(0, 10)}.csv`;

const filenameFromDisposition = (disposition: string | null): string | null => {
  if (!disposition) return null;

  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return utf8Match[1].trim();
    }
  }

  const match = /filename="?([^";]+)"?/i.exec(disposition);
  return match?.[1]?.trim() ?? null;
};

/**
 * Download a server-generated file (for example a CSV export) using the
 * authenticated browser session. JSON error responses are surfaced as normal
 * request errors so the calling page can show a message.
 */
export async function apiDownload(path: string, fallbackFilename: string): Promise<void> {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    cache: "no-store",
  });

  if (!response.ok) {
    const json = (await response.json().catch(() => null)) as ApiResponse<unknown> | null;
    throw new Error(json?.message ?? `Download failed (${response.status})`);
  }

  const blob = await response.blob();
  const filename =
    filenameFromDisposition(response.headers.get("Content-Disposition")) ??
    fallbackFilename;

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
