// Sheet-music photos -> notes. The phone uploads the pages here (private "scans" bucket), then the scan is
// handed to a GitHub Actions job (.github/workflows/scan.yml, scanner/scan_job.py) that reads them with homr
// and writes the MusicXML back to the row. When the phone asks and the scan is done, it becomes a score.
import "server-only";
import { db, must } from "./db";
import { AppError } from "./http";
import { aiEnabled } from "./gemini";
import { saveScore } from "./scores";

const BUCKET = "scans";
const MAX_PAGE = 4 * 1024 * 1024;

interface ScanRow {
  id: string;
  owner_id: string;
  title: string | null;
  pages: number;
  status: "uploading" | "queued" | "running" | "done" | "error";
  page: number;
  error: string | null;
  result: string | null;
  score_id: string | null;
  updated_at: string;
  created_at?: string;
}

export interface ScanStatus {
  id: string;
  status: ScanRow["status"];
  page: number;
  pages: number;
  error: string | null;
  scoreId: string | null;
}

const githubScanner = () => !!process.env.GH_SCAN_TOKEN?.trim();
/** A scanner on a home computer (scanner/worker.py) waits for scans; SCAN_WORKER=1 says one is set up. */
const homeScanner = () => process.env.SCAN_WORKER?.trim() === "1";
export const scannerConfigured = () => githubScanner() || homeScanner() || aiEnabled();
/** Which readers are set up: the homr scanner (GitHub Actions or a home computer) and/or AI. */
export const scanEngines = () => ({ homr: githubScanner() || homeScanner(), ai: aiEnabled() });

/** GitHub refused to run the homr job lately (e.g. a billing problem on the account): when, or null. */
export async function homrBlockedAt(): Promise<string | null> {
  if (!githubScanner()) return null;
  const row = must(await db().from("app_settings").select("value").eq("key", "homr_blocked").maybeSingle()) as { value: string } | null;
  return row && Date.now() - new Date(row.value).getTime() < 24 * 60 * 60_000 ? row.value : null;
}

/**
 * Did GitHub run the job for this scan? A run that ended without success while the scan never started
 * means GitHub didn't start it (billing, Actions turned off...). Answers the reason, or null.
 */
async function githubRefused(since: string): Promise<string | null> {
  const api = process.env.GH_API?.trim() || "https://api.github.com";
  const repo = process.env.GH_REPO?.trim() || "yardenraz1-debug/keyboard-practice";
  try {
    const res = await fetch(`${api}/repos/${repo}/actions/workflows/scan.yml/runs?per_page=5`, {
      headers: { Authorization: `Bearer ${process.env.GH_SCAN_TOKEN?.trim()}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const { workflow_runs: runs = [] } = (await res.json()) as { workflow_runs?: { status: string; conclusion: string | null; created_at: string }[] };
    const mine = runs.find((r) => new Date(r.created_at).getTime() >= new Date(since).getTime() - 10_000);
    if (mine && mine.status === "completed" && mine.conclusion !== "success") return mine.conclusion ?? "failure";
  } catch {
    /* can't tell */
  }
  return null;
}

/** When the home computer's scanner last said it's on (it writes "scanner_seen" every minute). */
export async function scannerLastSeen(): Promise<string | null> {
  if (!homeScanner()) return null;
  const row = must(await db().from("app_settings").select("value").eq("key", "scanner_seen").maybeSingle()) as { value: string } | null;
  return row?.value ?? "1970-01-01T00:00:00Z"; // never connected yet = off
}

async function own(ownerId: string, id: string): Promise<ScanRow> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError("הסריקה לא נמצאה", 404);
  const row = must(await db().from("scans").select("*").eq("id", id).eq("owner_id", ownerId).maybeSingle()) as ScanRow | null;
  if (!row) throw new AppError("הסריקה לא נמצאה", 404);
  return row;
}

export async function createScan(ownerId: string, input: { pages?: unknown; title?: unknown }): Promise<ScanStatus> {
  if (!scannerConfigured()) throw new AppError("קריאת תווים עוד לא מוגדרת (GEMINI_API_KEY, או הסורק: scanner/SETUP.md)");
  const pages = typeof input.pages === "number" ? Math.round(input.pages) : 0;
  if (pages < 1 || pages > 8) throw new AppError("אפשר 1 עד 8 עמודים");
  const title = typeof input.title === "string" ? input.title.replace(/\s+/g, " ").trim().slice(0, 120) || null : null;
  const row = must(await db().from("scans").insert({ owner_id: ownerId, pages, title }).select("*").single()) as ScanRow;
  return view(row);
}

export async function addPage(ownerId: string, id: string, n: number, data: Buffer): Promise<void> {
  const scan = await own(ownerId, id);
  if (scan.status !== "uploading") throw new AppError("הסריקה כבר התחילה");
  if (!(n >= 1 && n <= scan.pages)) throw new AppError("מספר עמוד לא תקין");
  if (!data.length || data.length > MAX_PAGE) throw new AppError("כל עמוד עד 4MB");
  const jpeg = data[0] === 0xff && data[1] === 0xd8;
  const png = data[0] === 0x89 && data[1] === 0x50;
  if (!jpeg && !png) throw new AppError("העמוד צריך להיות תמונה (JPEG או PNG)");
  const up = await db().storage.from(BUCKET).upload(`${ownerId}/${id}/page${n}.jpg`, data, { contentType: jpeg ? "image/jpeg" : "image/png", upsert: true });
  if (up.error) throw new Error(`storage: ${up.error.message}`);
}

/** Start the GitHub Actions job for this scan. */
async function dispatch(scanId: string) {
  const api = process.env.GH_API?.trim() || "https://api.github.com";
  const repo = process.env.GH_REPO?.trim() || "yardenraz1-debug/keyboard-practice";
  const res = await fetch(`${api}/repos/${repo}/actions/workflows/scan.yml/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.GH_SCAN_TOKEN?.trim()}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ref: process.env.GH_REF?.trim() || "main", inputs: { scan_id: scanId } }),
  });
  if (res.status === 204) return;
  if (res.status === 401 || res.status === 403) throw new AppError("ה-GitHub token של הסורק לא תקין או בלי הרשאה (Actions: Read and write). ראו scanner/SETUP.md");
  if (res.status === 404) throw new AppError("GitHub לא מצא את תהליך הסריקה (scan.yml) או את ה-repo. ראו scanner/SETUP.md");
  throw new AppError(`GitHub לא הפעיל את הסורק (${res.status})`);
}

export async function startScan(ownerId: string, id: string): Promise<ScanStatus> {
  const scan = await own(ownerId, id);
  if (scan.status !== "uploading") return view(scan);
  if (!githubScanner() && !homeScanner()) throw new AppError("הסורק (homr) לא מחובר. אפשר לקרוא את התווים עם AI.");
  const { data: files } = await db().storage.from(BUCKET).list(`${ownerId}/${id}`);
  if (files && files.length < scan.pages) throw new AppError("לא כל העמודים הועלו");
  must(await db().from("scans").update({ status: "queued", updated_at: new Date().toISOString() }).eq("id", id));
  if (githubScanner()) {
    try {
      await dispatch(id);
    } catch (e) {
      // With a home scanner the scan still waits for it; without one, the error is the answer.
      if (!homeScanner()) {
        await db().from("scans").update({ status: "error", error: e instanceof Error ? e.message : "dispatch" }).eq("id", id);
        throw e;
      }
      console.error("GitHub scanner not started:", e);
    }
  }
  return view({ ...scan, status: "queued" });
}

/** Where a scan is. A finished scan becomes a score the first time it's asked about. */
export async function scanStatus(ownerId: string, id: string): Promise<ScanStatus> {
  let scan = await own(ownerId, id);
  if (scan.status === "done" && !scan.score_id && scan.result) {
    const name = `${(scan.title ?? "תווים מצולמים").replace(/[\\/:*?"<>|]/g, " ")}.musicxml`;
    const score = await saveScore(ownerId, { fileName: name, data: Buffer.from(scan.result, "utf8"), source: "scan" });
    must(await db().from("scans").update({ score_id: score.id, result: null }).eq("id", id));
    scan = { ...scan, score_id: score.id };
  }
  // The GitHub job ended without ever taking the scan: GitHub didn't run it. Say so now, not in 15 minutes.
  if (scan.status === "queued" && githubScanner() && !homeScanner() && Date.now() - new Date(scan.updated_at).getTime() > 15_000) {
    const refused = await githubRefused(scan.created_at ?? scan.updated_at);
    if (refused) {
      const error = "GitHub לא הפעיל את הסורק (כנראה בעיית חיוב בחשבון GitHub). אפשר לקרוא את התווים עם AI.";
      await db().from("scans").update({ status: "error", error: `${error} || run ${refused}` }).eq("id", id).eq("status", "queued");
      await db().from("app_settings").upsert({ key: "homr_blocked", value: new Date().toISOString(), updated_at: new Date().toISOString() }, { onConflict: "key" });
      scan = { ...scan, status: "error", error };
    }
  }
  // A job that never started or got stuck. A home scanner may be off for a while: a queued scan waits a day.
  // (An AI reading moves on page by page, each in under 5 minutes.)
  const idle = Date.now() - new Date(scan.updated_at).getTime();
  const queueLimit = homeScanner() ? 24 * 60 * 60_000 : 15 * 60_000;
  if ((scan.status === "queued" && idle > queueLimit) || (scan.status === "running" && idle > 20 * 60_000)) {
    const error = "הסורק לא סיים בזמן. אפשר לנסות שוב.";
    await db().from("scans").update({ status: "error", error }).eq("id", id);
    scan = { ...scan, status: "error", error };
  }
  return view(scan);
}

function view(s: Pick<ScanRow, "id" | "status" | "page" | "pages" | "error" | "score_id">): ScanStatus {
  // The technical part of an error ("message || what each model answered") stays on the server.
  const error = s.status === "error" && s.error ? s.error.split(" || ")[0] : null;
  return { id: s.id, status: s.status, page: s.page, pages: s.pages, error, scoreId: s.score_id };
}
