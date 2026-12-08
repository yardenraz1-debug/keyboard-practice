"use client";
// Daily reminders on this phone: web push subscription + her two times, like the theory app. The first
// reminder comes at her time; the second (later) only if she hasn't reached the day's practice goal yet.
import { api } from "./api";

const KEY = "kp:reminders";

export interface ReminderPrefs {
  on: boolean;
  remind: string;
  nudge: string;
}

export function reminderPrefs(): ReminderPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (v && typeof v.remind === "string" && typeof v.nudge === "string") return { on: !!v.on, remind: v.remind, nudge: v.nudge };
  } catch {
    /* none saved */
  }
  return { on: false, remind: "18:00", nudge: "21:00" };
}

export function saveReminderPrefs(p: ReminderPrefs) {
  localStorage.setItem(KEY, JSON.stringify(p));
}

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Why reminders can't be turned on here, or "" when they can. */
export function reminderBlocker(): string {
  if (isIos() && !isInstalled()) return "באייפון התזכורות עובדות רק כשהאפליקציה מותקנת במסך הבית: בספארי, כפתור השיתוף ואז \"הוספה למסך הבית\". אחרי זה פותחים אותה מהמסך הבית וחוזרים לכאן.";
  if (!pushSupported()) return "הדפדפן הזה לא תומך בהתראות. אפשר לפתוח את האפליקציה מהמסך הבית או ב-Chrome.";
  if (Notification.permission === "denied") return "ההתראות חסומות לאפליקציה. כדי להפעיל צריך לאשר התראות בהגדרות הטלפון, ואז לחזור לכאן.";
  return "";
}

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

async function subscription(create: boolean): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub && create) {
    const { publicKey } = await api<{ publicKey: string }>("/api/reminders");
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  }
  return sub;
}

async function send(sub: PushSubscription, enabled: boolean, p: ReminderPrefs) {
  await api("/api/reminders", {
    body: { sub: sub.toJSON(), enabled, remind: p.remind, nudge: p.nudge, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jerusalem" },
  });
}

/** Ask for permission, subscribe and save. Answers why it couldn't, or "". */
export async function turnOn(p: ReminderPrefs): Promise<string> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "בלי אישור להתראות אי אפשר לשלוח תזכורות.";
  const sub = await subscription(true);
  if (!sub) return "המכשיר לא נרשם להתראות.";
  await send(sub, true, p);
  saveReminderPrefs({ ...p, on: true });
  return "";
}

export async function turnOff(p: ReminderPrefs) {
  const sub = await subscription(false);
  if (sub) {
    await send(sub, false, p).catch(() => undefined);
    await sub.unsubscribe().catch(() => undefined);
  }
  saveReminderPrefs({ ...p, on: false });
}

/** New times (while on): save them on the server too. */
export async function updateTimes(p: ReminderPrefs) {
  saveReminderPrefs(p);
  if (!p.on) return;
  const sub = await subscription(false);
  if (sub) await send(sub, true, p);
}

/** One test notification now. Registers this phone again first (an old address may have stopped working). */
export async function sendTest(p: ReminderPrefs) {
  const old = await subscription(false);
  if (old) await old.unsubscribe().catch(() => undefined);
  const sub = await subscription(true);
  if (!sub) throw new Error("no subscription");
  await send(sub, true, p);
  await api("/api/reminders/test", { body: { endpoint: sub.endpoint } });
}
