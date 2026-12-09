"use client";

// Settings: my name, the app's colour theme, switch user, add to home screen; admin: change the app code.

import { useState } from "react";
import { InstallCard } from "@/components/InstallCard";
import { LookSettings } from "@/components/LookSettings";
import { ThemePicker } from "@/components/ThemePicker";
import { btn, field, Loading, TopBar } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { useMe } from "@/lib/client/useMe";

export default function SettingsPage() {
  const { me, setMe, error } = useMe();
  const [name, setName] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (error) return <p className="m-5 rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>;
  if (!me?.user) return <Loading />;
  const user = me.user;

  async function run(fn: () => Promise<void>, done: string) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: done });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError ? e.message : "שגיאה" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-6 px-4 pb-8 safe-bottom">
      <TopBar back="/" title="הגדרות" />

      <section className="space-y-2">
        <label className="block font-semibold">השם שלי</label>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const r = await api<{ user: typeof user }>(`/api/auth/users/${user.id}`, { method: "PATCH", body: { fullName: name ?? user.full_name } });
              setMe({ ...me!, user: r.user });
              setName(null);
            }, "השם נשמר");
          }}
        >
          <input className={field} value={name ?? user.full_name} onChange={(e) => setName(e.target.value)} />
          <button className={btn.soft} disabled={busy || name === null || name.trim().length < 2}>
            שמירה
          </button>
        </form>
      </section>

      <ThemePicker />

      <LookSettings />

      <InstallCard />

      <section className="space-y-2">
        <button
          className={btn.ghost + " w-full"}
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await api("/api/auth/switch", { body: {} });
              location.href = "/login";
            }, "")
          }
        >
          החלפת משתמש/ת
        </button>
        <p className="text-sm text-muted">הטלפון נשאר מחובר, ואפשר לבחור שם אחר מהרשימה.</p>
      </section>

      {user.is_admin && (
        <section className="space-y-2">
          <label className="block font-semibold">קוד כניסה (מנהל/ת, לא חובה)</label>
          <p className="text-sm text-muted">{me.codeSet ? "יש קוד כניסה. אפשר להחליף אותו." : "כרגע נכנסים בלי קוד. אם תקבע/י קוד, טלפון חדש יצטרך אותו כדי להיכנס."}</p>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await api("/api/settings/code", { body: { code } });
                setCode("");
                setMe({ ...me!, codeSet: true });
              }, "הקוד נשמר. טלפונים שכבר מחוברים נשארים מחוברים.");
            }}
          >
            <input className={field} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" placeholder="4 עד 20 אותיות או ספרות" />
            <button className={btn.soft} disabled={busy || code.trim().length < 4}>
              שמירה
            </button>
          </form>
        </section>
      )}

      {msg?.text && <p className={`rounded-xl p-3 text-center ${msg.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </main>
  );
}
