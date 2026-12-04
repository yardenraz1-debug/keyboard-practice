// Setup check: /api/health. Says what is wrong with the Vercel settings without showing any secret.
import { connection } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const TABLES = ["users", "devices", "app_settings", "unlock_attempts", "pieces", "sections", "scores", "songs", "scans", "practice_sessions"];

function keyKind(key: string): string {
  if (key.startsWith("sb_secret_")) return "secret (תקין)";
  if (key.startsWith("sb_publishable_")) return "publishable - לא נכון, צריך את ה-Secret key";
  const parts = key.split(".");
  if (parts.length === 3) {
    try {
      const role = JSON.parse(Buffer.from(parts[1], "base64url").toString()).role;
      if (role === "service_role") return "service_role (תקין)";
      if (role === "anon") return "anon - לא נכון, צריך את ה-Secret key או service_role";
      return `JWT עם role=${role} - לא נכון`;
    } catch {
      /* fall through */
    }
  }
  return "לא מזוהה - כנראה הודבק משהו אחר";
}

function urlProblem(url: string): string | null {
  if (url.startsWith("postgres")) return "הודבקה מחרוזת חיבור (postgresql://...) במקום ה-Project URL";
  if (!/^https:\/\//.test(url)) return "צריך להתחיל ב-https://";
  if (/\/rest\/v1|\/auth\/v1/.test(url)) return "יש תוספת בסוף (/rest/v1). צריך רק https://xxxx.supabase.co";
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)) return "לא נראה כמו https://xxxx.supabase.co";
  return null;
}

export async function GET() {
  await connection();
  const url = (process.env.SUPABASE_URL ?? "").trim();
  const key = (process.env.SUPABASE_SECRET_KEY ?? "").trim();
  const out: Record<string, unknown> = {
    SUPABASE_URL: url ? (urlProblem(url) ?? "תקין") : "חסר",
    SUPABASE_SECRET_KEY: key ? keyKind(key) : "חסר",
    APP_CODE: process.env.APP_CODE?.trim() ? "מוגדר" : "לא מוגדר - נכנסים בלי קוד, רק עם שם (תקין)",
    GEMINI_API_KEY: process.env.GEMINI_API_KEY?.trim() ? "מוגדר" : "חסר (לא חובה: צריך רק לצילומי אקורדים)",
    GH_SCAN_TOKEN: process.env.GH_SCAN_TOKEN?.trim() ? "מוגדר" : "חסר (לא חובה)",
    SCAN_WORKER: process.env.SCAN_WORKER?.trim() === "1" ? "מוגדר (סורק במחשב בבית)" : "חסר (לא חובה)",
  };
  if (!url || !key || urlProblem(url)) return Response.json(out, { headers: { "Cache-Control": "no-store" } });

  const db = createClient(url.replace(/\/+$/, ""), key, { auth: { persistSession: false, autoRefreshToken: false } });
  const tables: Record<string, string> = {};
  for (const t of TABLES) {
    const { error } = await db.from(t).select("*").limit(1);
    tables[t] = !error
      ? "תקין"
      : error.code === "42501"
        ? "אין הרשאה - צריך להריץ שוב את supabase/schema.sql (השורות של grant בסוף)"
        : error.code === "42P01" || error.code === "PGRST205"
          ? "הטבלה לא קיימת - צריך להריץ את supabase/schema.sql"
          : `שגיאה: ${error.code ?? ""} ${error.message}`;
  }
  out.tables = tables;
  if (process.env.SCAN_WORKER?.trim() === "1") {
    const { data } = await db.from("app_settings").select("value").eq("key", "scanner_seen").maybeSingle();
    const seen = (data as { value?: string } | null)?.value;
    out.home_scanner = !seen ? "עוד לא התחבר" : Date.now() - new Date(seen).getTime() < 3 * 60_000 ? "דלוק ומחובר" : `כבוי (נראה לאחרונה ${seen})`;
  }
  const { data: buckets, error: bErr } = await db.storage.listBuckets();
  out.storage = bErr ? `שגיאה: ${bErr.message}` : ["scores", "scans"].every((n) => (buckets ?? []).some((b) => b.name === n)) ? "תקין" : "חסר דלי אחסון (scores / scans) - צריך להריץ את supabase/schema.sql";
  return Response.json(out, { headers: { "Cache-Control": "no-store" } });
}
