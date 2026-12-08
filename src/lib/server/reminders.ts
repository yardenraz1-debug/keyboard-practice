// Daily reminders: the phone's web push subscription, her two times and time zone (push_subs). Sending
// happens in Supabase (supabase/reminders.sql + the keyboard-reminders Edge Function), every 5 minutes.
import "server-only";
import { db, must } from "./db";
import { AppError } from "./http";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function publicKey(): Promise<string> {
  const { data, error } = await db().rpc("kb_push_public_key");
  if (error || !data) throw new AppError("התזכורות עוד לא מוגדרות בשרת (צריך להריץ את supabase/reminders.sql)");
  return data as string;
}

interface Sub {
  endpoint?: string;
  keys?: { p256dh?: string; auth?: string };
}

/** Turn reminders on (save or update this phone) or off (forget it). */
export async function saveReminders(userId: string, input: Record<string, unknown>): Promise<{ on: boolean }> {
  const sub = (input.sub ?? {}) as Sub;
  const endpoint = typeof sub.endpoint === "string" ? sub.endpoint : "";
  if (!endpoint.startsWith("https://") || endpoint.length > 1000) throw new AppError("המכשיר לא נרשם לתזכורות");
  if (input.enabled === false) {
    must(await db().from("push_subs").delete().eq("endpoint", endpoint));
    return { on: false };
  }
  const remind = String(input.remind ?? "");
  const nudge = String(input.nudge ?? "");
  if (!TIME.test(remind) || !TIME.test(nudge)) throw new AppError("שעה לא תקינה");
  const p256dh = sub.keys?.p256dh;
  const auth = sub.keys?.auth;
  if (!p256dh || !auth) throw new AppError("המכשיר לא נרשם לתזכורות");
  const tz = typeof input.tz === "string" && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/.test(input.tz) ? input.tz : "Asia/Jerusalem";
  const old = must(await db().from("push_subs").select("remind_at, nudge_at, last_remind, last_nudge").eq("endpoint", endpoint).maybeSingle()) as {
    remind_at: string;
    nudge_at: string;
    last_remind: string | null;
    last_nudge: string | null;
  } | null;
  // Changing a time lets that reminder come again today.
  const same = (a: string | undefined, b: string) => !!a && a.slice(0, 5) === b;
  must(
    await db()
      .from("push_subs")
      .upsert({
        endpoint,
        user_id: userId,
        p256dh,
        auth,
        tz,
        remind_at: remind,
        nudge_at: nudge,
        last_remind: same(old?.remind_at, remind) ? old?.last_remind ?? null : null,
        last_nudge: same(old?.nudge_at, nudge) ? old?.last_nudge ?? null : null,
        updated_at: new Date().toISOString(),
      }),
  );
  return { on: true };
}

/** Send one test notification to this phone now. */
export async function testReminder(userId: string, endpoint: unknown): Promise<void> {
  if (typeof endpoint !== "string") throw new AppError("המכשיר לא נרשם לתזכורות");
  const mine = must(await db().from("push_subs").select("endpoint").eq("endpoint", endpoint).eq("user_id", userId).maybeSingle());
  if (!mine) throw new AppError("התזכורות לא פעילות במכשיר הזה", 404);
  const { error } = await db().rpc("kb_push_request_test", { p_endpoint: endpoint });
  if (error) throw new Error(error.message);
}
