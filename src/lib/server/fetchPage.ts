// Fetch a song page on the server with a normal browser identity (from Recipe Book).
import "server-only";

const BROWSER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "he-IL,he;q=0.9,en-US;q=0.8,en;q=0.7",
  "Cache-Control": "no-cache",
  "Upgrade-Insecure-Requests": "1",
};

const MAX_BYTES = 5 * 1024 * 1024;

export class FetchError extends Error {
  constructor(
    message: string,
    public code: "bad-url" | "blocked-host" | "http" | "timeout" | "too-big" | "not-html" | "network",
    public httpStatus?: number,
  ) {
    super(message);
  }
}

/** Only public http(s) URLs: the server must not be used to reach private addresses. */
export function checkUrl(input: string): URL {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    throw new FetchError("זה לא נראה כמו קישור תקין", "bad-url");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new FetchError("רק קישורי http/https", "bad-url");
  const h = u.hostname.toLowerCase();
  if (
    h === "localhost" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    h === "[::1]" ||
    h.startsWith("[fc") ||
    h.startsWith("[fd") ||
    h.startsWith("[fe80")
  )
    throw new FetchError("כתובת פנימית חסומה", "blocked-host");
  return u;
}

/** Find the charset from the header or the first bytes of the page (old Hebrew sites use windows-1255). */
function detectCharset(contentType: string | null, head: Uint8Array): string {
  const fromHeader = contentType?.match(/charset=["']?([\w-]+)/i)?.[1];
  if (fromHeader) return fromHeader.toLowerCase();
  const ascii = new TextDecoder("latin1").decode(head.slice(0, 4096));
  const fromMeta = ascii.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1];
  return (fromMeta || "utf-8").toLowerCase();
}

function decode(bytes: Uint8Array, charset: string): string {
  const aliases: Record<string, string> = { "iso-8859-8-i": "iso-8859-8", "visual": "iso-8859-8", "cp1255": "windows-1255" };
  try {
    return new TextDecoder(aliases[charset] || charset).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

export interface FetchedPage {
  html: string;
  finalUrl: string;
  status: number;
}

export async function fetchPage(url: string, timeoutMs = 12000): Promise<FetchedPage> {
  const u = checkUrl(url);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(u.toString(), { headers: BROWSER_HEADERS, redirect: "follow", signal: ctrl.signal });
  } catch (e) {
    clearTimeout(timer);
    if ((e as Error).name === "AbortError") throw new FetchError("האתר לא ענה בזמן", "timeout");
    throw new FetchError("לא הצלחתי להתחבר לאתר", "network");
  }
  try {
    // Redirect targets must also be public.
    checkUrl(res.url || u.toString());
    if (!res.ok) throw new FetchError(`האתר החזיר שגיאה ${res.status}`, "http", res.status);
    const ct = res.headers.get("content-type");
    if (ct && !/html|xml|text\/plain/i.test(ct)) throw new FetchError("הקישור לא מוביל לדף אינטרנט", "not-html");
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BYTES) {
          await reader.cancel();
          throw new FetchError("הדף גדול מדי", "too-big");
        }
        chunks.push(value);
      }
    }
    const bytes = new Uint8Array(size);
    let off = 0;
    for (const c of chunks) {
      bytes.set(c, off);
      off += c.byteLength;
    }
    const html = decode(bytes, detectCharset(ct, bytes));
    return { html, finalUrl: res.url || u.toString(), status: res.status };
  } catch (e) {
    if ((e as Error).name === "AbortError") throw new FetchError("האתר לא ענה בזמן", "timeout");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
