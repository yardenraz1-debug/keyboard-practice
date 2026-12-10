"use client";
// Small fetch helper for the screens. A "locked"/"no-user" answer sends the phone to /login.

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public reason?: string,
  ) {
    super(message);
  }
}

// When the app last changed something on the server: screens refresh their kept data after it (useApi.ts).
let changed = 0;
export const lastChange = () => changed;

export async function api<T = unknown>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const method = init?.method ?? (init?.body !== undefined ? "POST" : "GET");
  if (method !== "GET") changed = Date.now();
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiError("אין חיבור לאינטרנט", 0, "offline");
  }
  let data: Record<string, unknown> = {};
  try {
    data = await res.json();
  } catch {
    /* empty */
  }
  if (!res.ok) {
    const reason = data.reason as string | undefined;
    if (res.status === 401 && (reason === "locked" || reason === "no-user") && typeof window !== "undefined" && !location.pathname.startsWith("/login")) {
      location.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
    }
    throw new ApiError((data.error as string) || "שגיאה", res.status, reason);
  }
  return data as T;
}

export interface Me {
  configured: boolean;
  codeSet?: boolean;
  unlocked: boolean;
  user: { id: string; full_name: string; is_admin: boolean } | null;
  /** AI is set up (reading chord-sheet photos). */
  ai?: boolean;
  /** Songs -> piano sheet (MVSEP) is set up. */
  audio?: boolean;
  /** The sheet-music scanner is set up. */
  scanner?: boolean;
  /** Which sheet-music readers are set up: homr (GitHub Actions / home computer) and AI. */
  scanEngines?: { homr: boolean; ai: boolean; homrBlocked?: boolean };
  /** The home computer's scanner is on right now (null when there is none). */
  scannerOnline?: boolean | null;
}
