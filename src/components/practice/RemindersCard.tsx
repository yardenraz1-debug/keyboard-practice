"use client";

// Daily reminders, like the theory app: one at her time, and another later if she hasn't reached the day's
// goal yet. Each phone turns them on for itself.

import { useEffect, useState } from "react";
import { btn } from "@/components/ui";
import { reminderBlocker, reminderPrefs, sendTest, turnOff, turnOn, updateTimes, type ReminderPrefs } from "@/lib/client/reminders";

export function RemindersCard() {
  const [prefs, setPrefs] = useState<ReminderPrefs | null>(null);
  const [blocker, setBlocker] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    // localStorage and the browser's abilities only exist on the phone, after the first draw.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPrefs(reminderPrefs());
    setBlocker(reminderBlocker());
  }, []);

  if (!prefs) return null;

  async function toggle() {
    if (!prefs) return;
    setBusy(true);
    setStatus("");
    try {
      if (prefs.on) {
        await turnOff(prefs);
        setPrefs({ ...prefs, on: false });
      } else {
        const why = await turnOn(prefs);
        if (why) setStatus(why);
        else {
          setPrefs({ ...prefs, on: true });
          setStatus("🔔 התזכורות הופעלו");
        }
      }
    } catch {
      setStatus("לא הצלחתי לשמור את התזכורות. כדאי לבדוק את החיבור לאינטרנט ולנסות שוב.");
    }
    setBlocker(reminderBlocker());
    setBusy(false);
  }

  async function changeTime(which: "remind" | "nudge", value: string) {
    if (!prefs || !value) return;
    const next = { ...prefs, [which]: value };
    setPrefs(next);
    try {
      await updateTimes(next);
      if (next.on) setStatus("🔔 שעות התזכורת עודכנו");
    } catch {
      setStatus("השעות נשמרו בטלפון, ויעודכנו כשיחזור החיבור.");
    }
  }

  async function test() {
    if (!prefs) return;
    setStatus("שולח...");
    try {
      await sendTest(prefs);
      setStatus("נשלחה התראת בדיקה. אמורה להגיע תוך כמה שניות.");
    } catch {
      setStatus("לא הצלחתי לשלוח בדיקה. אפשר לנסות שוב.");
    }
  }

  return (
    <section className="space-y-3 rounded-2xl bg-card p-4 ring-1 ring-line">
      <h2 className="text-lg font-bold">🔔 תזכורת יומית</h2>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="block text-xs text-muted">תזכורת</span>
          <input type="time" className="w-full rounded-xl bg-background px-3 py-2 ring-1 ring-line" value={prefs.remind} onChange={(e) => void changeTime("remind", e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="block text-xs text-muted">ושוב, אם היעד עוד לא הושג</span>
          <input type="time" className="w-full rounded-xl bg-background px-3 py-2 ring-1 ring-line" value={prefs.nudge} onChange={(e) => void changeTime("nudge", e.target.value)} />
        </label>
      </div>
      {blocker && !prefs.on && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{blocker}</p>}
      <button className={(prefs.on ? btn.ghost : btn.primary) + " w-full"} disabled={busy || (!!blocker && !prefs.on)} onClick={() => void toggle()}>
        {prefs.on ? "🔕 כיבוי התזכורות" : "🔔 הפעלת תזכורות"}
      </button>
      <p className="text-sm text-muted">
        {prefs.on ? `✓ פעילות: ב-${prefs.remind}, ושוב ב-${prefs.nudge} אם עוד לא הגעת ליעד של היום.` : "התזכורות כבויות."}
      </p>
      {prefs.on && (
        <button className="text-sm text-accent underline" onClick={() => void test()}>
          לשלוח התראת בדיקה
        </button>
      )}
      {status && <p className="text-sm">{status}</p>}
    </section>
  );
}
