"use client";

// First open: the app code, then pick your name (or "I'm new"). The phone remembers you.

import { useEffect, useState } from "react";
import { api, ApiError, type Me } from "@/lib/client/api";

type User = { id: string; full_name: string };

/** After login, continue to where the person was going (e.g. a shared link). */
function next(): string {
  const n = new URLSearchParams(location.search).get("next");
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/";
}

export default function LoginPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [code, setCode] = useState("");
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const m = await api<Me>("/api/me");
    setMe(m);
    if (m.user) location.replace(next());
    else if (m.configured && !m.unlocked && !m.codeSet) {
      // No code in use: let this phone in straight away, it only picks a name.
      await api("/api/auth/unlock", { body: {} });
      return refresh();
    } else if (m.unlocked) setUsers((await api<{ users: User[] }>("/api/auth/users")).users);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load on open
    refresh().catch((e) => setError((e as Error).message));
  }, []);

  async function go(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "שגיאה");
    } finally {
      setBusy(false);
    }
  }

  const input = "w-full rounded-xl bg-card px-4 py-3.5 text-[18px] ring-1 ring-line focus:outline-none focus:ring-2 focus:ring-accent";
  const button = "w-full rounded-xl bg-accent py-4 text-lg font-semibold text-on-accent disabled:opacity-50";

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 py-10 space-y-6">
      <header className="text-center space-y-1">
        {/* eslint-disable-next-line @next/next/no-img-element -- small static icon */}
        <img src="/icons/icon-192.png" alt="" className="mx-auto h-20 w-20 rounded-3xl shadow-sm" />
        <h1 className="text-3xl font-bold">יומן נגינה</h1>
        <p className="text-muted">תרגול קלידים, צעד אחר צעד</p>
      </header>

      {!me && !error && <p className="text-center text-muted">טוען...</p>}

      {me && !me.configured && (
        <p className="rounded-xl bg-amber-50 p-4 text-amber-900">השרת עוד לא מחובר למסד הנתונים. צריך להוסיף את SUPABASE_URL ו-SUPABASE_SECRET_KEY ב-Vercel.</p>
      )}

      {me?.configured && me.codeSet && !me.unlocked && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void go(() => api("/api/auth/unlock", { body: { code } }));
          }}
        >
          <label className="block text-lg font-medium">קוד כניסה</label>
          <input
            className={`${input} text-center tracking-[0.4em]`}
            autoComplete="off"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoFocus
          />
          <button className={button} disabled={busy || code.trim().length < 4}>
            {busy ? "בודק..." : "כניסה"}
          </button>
        </form>
      )}

      {me?.unlocked && !me.user && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">מי מתרגל/ת?</h2>
          {users.length > 0 && (
            <ul className="space-y-2">
              {users.map((u) => (
                <li key={u.id}>
                  <button
                    disabled={busy}
                    onClick={() => void go(() => api("/api/auth/choose", { body: { userId: u.id } }))}
                    className="w-full rounded-xl bg-card px-4 py-4 text-start text-lg ring-1 ring-line active:bg-accent-soft"
                  >
                    {u.full_name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {adding || users.length === 0 ? (
            <form
              className="space-y-3 pt-2"
              onSubmit={(e) => {
                e.preventDefault();
                void go(() => api("/api/auth/users", { body: { fullName: newName } }));
              }}
            >
              <label className="block font-medium">{users.length === 0 ? "את/ה הראשון/ה! מה השם המלא?" : "השם המלא שלך"}</label>
              <input className={input} value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus />
              <button className={button} disabled={busy || newName.trim().length < 2}>
                {busy ? "שומר..." : "המשך"}
              </button>
              {users.length === 0 && <p className="text-sm text-muted">הראשון/ה שנכנס/ת הופך/ת למנהל/ת.</p>}
            </form>
          ) : (
            <button onClick={() => setAdding(true)} className="w-full rounded-xl border-2 border-dashed border-line py-4 text-lg text-muted">
              אני חדש/ה ➕
            </button>
          )}
        </section>
      )}

      {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}
    </main>
  );
}
