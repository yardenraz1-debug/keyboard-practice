// Keyboard app reminders. Called only from the database, with the shared secret:
// 1. The scheduler, every 5 minutes: sends the reminders that are due
//    (kb_push_claim_due_v2 decides who and marks them as handled).
// 2. kb_push_request_test (the app's server checked who asks): one test notification.
// Authentication is the secret header, so JWT checking is off. Deployed as Edge Function "keyboard-reminders".

import webpush from "npm:web-push@3.6.7";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

async function rpc(fn: string, args: Record<string, unknown> = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${fn}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

let config: Record<string, string> | null = null;
async function getConfig() {
  if (!config) {
    config = await rpc("kb_push_config");
    webpush.setVapidDetails("mailto:yardenraz15@gmail.com", config!.theory_vapid_public, config!.theory_vapid_private);
  }
  return config!;
}

function message(kind: string, done: number, goal: number, prior?: string) {
  const left = Math.max(1, goal - done);
  if (kind === "test") return { title: "🔔 התזכורות פועלות", body: "ככה תיראה התזכורת היומית לנגינה 🎹" };
  const remaining = left === 1 ? "עוד דקה אחת" : `עוד ${left} דקות`;
  if (kind === "nudge") {
    return { title: done ? "כבר התחלת, כל הכבוד!" : "יש לך רגע לעצמך?",
      body: done ? `${remaining} ליעד של היום. את בדרך!` : "נסי לנגן רק כמה תיבות משיר שאת אוהבת. גם דקה נחשבת." };
  }
  if (prior === "missed" || prior === "partial") {
    const target = goal + Math.min(3, Math.ceil(goal / 5));
    return { title: prior === "missed" ? "אתמול לא נרשם תרגול" : "אתמול התקדמת חלק מהדרך",
      body: `יום חדש! ${remaining} ליעד. אם תרצי, נסי להגיע ל-${target} דקות כולל בונוס.` };
  }
  return { title: prior === "met" ? "אתמול הגעת ליעד! ✨" : "🎹 זמן לנגן",
    body: `${remaining} ליעד של היום. בחרי שיר שאת אוהבת ונגני בקצב שלך.` };
}

type Target = { endpoint: string; p256dh: string; auth: string; prior_day?: string };

async function send(t: Target, kind: string, done = 0, goal = 15) {
  const payload = JSON.stringify({ ...message(kind, done, goal, t.prior_day), url: "/practice", tag: "keyboard-reminder" });
  try {
    await webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, payload, {
      TTL: 60 * 60,
      urgency: kind === "test" ? "high" : "normal",
    });
    return "sent";
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    // The phone unsubscribed or the address expired: forget it.
    if (code === 404 || code === 410) {
      await rpc("kb_push_forget", { p_endpoint: t.endpoint }).catch((err) => console.error("forget failed", (err as Error).message));
      return "gone";
    }
    console.error("push failed", code, (e as Error).message);
    return "failed";
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const cfg = await getConfig();
    if (req.headers.get("x-cron-secret") !== cfg.keyboard_cron_secret) return json({ error: "forbidden" }, 403);
    const body = await req.json().catch(() => ({}));
    if (body && body.action === "test") {
      const rows = (await rpc("kb_push_target", { p_endpoint: String(body.endpoint || "") })) || [];
      if (!rows.length) return json({ status: "not_found" }, 404);
      const status = await send(rows[0], "test");
      console.log("test notification", status);
      return json({ status });
    }
    const due = (await rpc("kb_push_claim_due_v2")) || [];
    const results: Record<string, number> = {};
    for (const d of due) {
      const r = await send(d, d.kind, d.done_min, d.goal_min);
      results[r] = (results[r] || 0) + 1;
    }
    if (due.length) console.log("reminders", JSON.stringify(results));
    return json({ due: due.length, results });
  } catch (e) {
    console.error(e);
    return json({ error: "server" }, 500);
  }
});
