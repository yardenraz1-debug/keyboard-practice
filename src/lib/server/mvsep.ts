// MVSEP (mvsep.com): pulls the piano out of a song and writes its notes as MIDI with Transkun, a piano
// transcription model. A free registered account allows 50 jobs a day, one at a time, files up to 10
// minutes. The account's API token is MVSEP_API_TOKEN in Vercel (never on the phone).
import "server-only";

/** Transkun (Piano -> MIDI); add_opt1: 1 = pull the piano out first, 0 = the recording is only piano. */
export const TRANSKUN = 113;

export class MvsepError extends Error {
  constructor(
    message: string,
    public kind: "no-token" | "bad-token" | "rejected" | "busy" | "network",
    public detail = "",
  ) {
    super(message);
  }
}

export function mvsepToken(): string {
  return (process.env.MVSEP_API_TOKEN ?? "").trim().replace(/^MVSEP_API_TOKEN\s*=\s*/i, "").replace(/^["'`]+|["'`]+$/g, "").replace(/\s+/g, "");
}
export const mvsepEnabled = () => !!mvsepToken();
const base = () => (process.env.MVSEP_API?.trim() || "https://mvsep.com/api").replace(/\/+$/, "");

async function call(path: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(`${base()}/${path}`, { ...init, signal: AbortSignal.timeout(init.timeoutMs ?? 30_000), headers: { Accept: "application/json", "User-Agent": "keyboard-practice/1.0", ...(init.headers ?? {}) } });
  } catch (e) {
    throw new MvsepError("אין חיבור ל-MVSEP כרגע, אפשר לנסות שוב בעוד רגע", "network", (e as Error).message);
  }
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  const message = String(((body.data as Record<string, unknown> | undefined)?.message as string | undefined) ?? body.message ?? body.error ?? text.slice(0, 200));
  if (res.status === 401 || /invalid api|api key|api_token/i.test(res.status >= 400 ? message : ""))
    throw new MvsepError("ה-MVSEP_API_TOKEN ב-Vercel לא תקין. צריך להעתיק אותו שוב מהחשבון ב-mvsep.com (API).", "bad-token", message);
  if (res.status === 429) throw new MvsepError("MVSEP עמוס כרגע, אפשר לנסות שוב בעוד כמה דקות", "busy", message);
  if (res.status >= 500) throw new MvsepError("MVSEP לא ענה כרגע, אפשר לנסות שוב בעוד רגע", "network", `${res.status} ${message}`);
  if (res.status >= 400 || body.success === false) throw new MvsepError(rejected(message), "rejected", `${res.status} ${message}`);
  return body;
}

/** MVSEP's reason in a sentence for her (the usual ones), or its own words. */
function rejected(message: string): string {
  if (/concurrent|already .*(process|running)|one job/i.test(message)) return "שיר אחר עוד בעבודה ב-MVSEP. אפשר להתחיל את הבא כשהוא יסתיים.";
  if (/daily|per day|limit/i.test(message)) return "נגמרו להיום העבודות החינמיות ב-MVSEP (50 ביום). אפשר לנסות שוב מחר.";
  if (/length|long|duration|minutes/i.test(message)) return "השיר ארוך מדי: בחשבון החינמי עד 10 דקות.";
  if (/size|large|big/i.test(message)) return "הקובץ גדול מדי בשביל MVSEP.";
  if (/format|unsupported|decode|corrupt/i.test(message)) return "MVSEP לא הצליח לקרוא את קובץ השמע. אפשר לנסות MP3 או M4A.";
  return `MVSEP לא קיבל את השיר: ${message}`;
}

/** Send a song (a link MVSEP downloads it from). Answers the job's hash. */
export async function createTranscription(input: { url: string; pianoOnly: boolean; webhookUrl?: string }): Promise<string> {
  const token = mvsepToken();
  if (!token) throw new MvsepError("קריאת שירים עוד לא מוגדרת: חסר MVSEP_API_TOKEN ב-Vercel", "no-token");
  const form = new FormData();
  form.set("api_token", token);
  form.set("sep_type", String(TRANSKUN));
  form.set("add_opt1", input.pianoOnly ? "0" : "1");
  form.set("output_format", "0");
  form.set("is_demo", "0");
  form.set("url", input.url);
  form.set("remote_type", "direct");
  if (input.webhookUrl) form.set("webhook_url", input.webhookUrl);
  const body = await call("separation/create", { method: "POST", body: form, timeoutMs: 120_000 });
  const hash = (body.data as { hash?: string } | undefined)?.hash;
  if (!hash) throw new MvsepError(rejected("no hash"), "rejected", JSON.stringify(body).slice(0, 300));
  return hash;
}

export interface MvsepJob {
  status: "waiting" | "processing" | "distributing" | "merging" | "done" | "failed" | "not_found" | string;
  /** Place in the queue, and how many wait (while waiting). */
  order?: number;
  queue?: number;
  message?: string;
  /** Output files when done (the MIDI). */
  files: { url: string; type?: string; download?: string }[];
}

export async function getJob(hash: string): Promise<MvsepJob> {
  const body = await call(`separation/get?hash=${encodeURIComponent(hash)}`);
  const data = (body.data ?? {}) as { current_order?: number; queue_count?: number; message?: string; files?: { url: string; type?: string; download?: string }[] };
  return {
    status: String(body.status ?? (body.success === false ? "not_found" : "waiting")),
    order: typeof data.current_order === "number" ? data.current_order : undefined,
    queue: typeof data.queue_count === "number" ? data.queue_count : undefined,
    message: data.message,
    files: Array.isArray(data.files) ? data.files.filter((f) => f && typeof f.url === "string") : [],
  };
}

/** Remove a finished job and its files from MVSEP (best effort). */
export async function deleteJob(hash: string): Promise<void> {
  const token = mvsepToken();
  if (!token) return;
  const form = new FormData();
  form.set("api_token", token);
  form.set("hash", hash);
  await call("separation/delete", { method: "POST", body: form, timeoutMs: 10_000 }).catch(() => undefined);
}

/** Is the token good? For the setup check: the account's name and credits, or why not. */
export async function checkToken(): Promise<string> {
  const token = mvsepToken();
  if (!token) return "חסר (לא חובה: צריך לתווים משיר)";
  try {
    const body = await call(`app/user?api_token=${encodeURIComponent(token)}`, { timeoutMs: 8000 });
    const d = (body.data ?? {}) as { name?: string; premium_minutes?: number; premium_enabled?: number };
    return `תקין (${d.name ?? "חשבון"}${d.premium_enabled ? `, קרדיטים: ${d.premium_minutes ?? 0}` : ", חינמי"})`;
  } catch (e) {
    return e instanceof MvsepError && (e.kind === "bad-token" || e.kind === "rejected") ? "לא תקין: MVSEP לא מכיר את הטוקן" : `לא הצלחתי לבדוק: ${(e as Error).message}`;
  }
}
