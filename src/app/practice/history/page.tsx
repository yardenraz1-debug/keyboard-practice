"use client";

// Practice history: the daily goal, totals and streak, the last two weeks, tempo progress per section,
// and every session (long press to delete one).

import { useCallback, useEffect, useMemo, useState } from "react";
import { ActionSheet } from "@/components/ActionSheet";
import { DayBars, Spark } from "@/components/practice/Stats";
import { Loading, TopBar } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { useLongPress } from "@/lib/client/longPress";
import { useMe } from "@/lib/client/useMe";
import { dayKey, dayLabel, lastDays, minutesText, streak, tempoHistory, type PlanPiece, type PracticeSession } from "@/lib/practiceStats";

interface Data {
  sessions: PracticeSession[];
  goal: number;
  items: { pieces: PlanPiece[] };
}

const GOALS = [10, 15, 20, 30, 45, 60];

export default function HistoryPage() {
  const { me, error: meError } = useMe();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState<PracticeSession | null>(null);
  const press = useLongPress<PracticeSession>((s) => setMenu(s));

  const load = useCallback(() => {
    api<Data>("/api/practice")
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : "שגיאה"));
  }, []);
  useEffect(() => {
    if (me) load();
  }, [me, load]);

  const sessions = useMemo(() => data?.sessions ?? [], [data]);
  const groups = useMemo(() => {
    const out: { key: string; label: string; total: number; list: PracticeSession[] }[] = [];
    for (const s of sessions) {
      const key = dayKey(new Date(s.started_at));
      let g = out.find((x) => x.key === key);
      if (!g) out.push((g = { key, label: dayLabel(s.started_at), total: 0, list: [] }));
      g.total += s.seconds;
      g.list.push(s);
    }
    return out;
  }, [sessions]);
  const tempos = useMemo(() => {
    if (!data) return [];
    const sections = data.items.pieces.flatMap((p) => p.sections.map((s) => ({ ...s, piece: p.title })));
    return sections
      .map((s) => ({ s, h: tempoHistory(sessions, s.id) }))
      .filter((x) => x.h.length >= 2)
      .slice(0, 8);
  }, [data, sessions]);

  if (meError || error) return <p className="m-5 rounded-xl bg-red-50 p-3 text-center text-red-800">{meError ?? error}</p>;
  if (!me || !data) return <Loading />;

  const week = lastDays(sessions, 7).reduce((a, d) => a + d.seconds, 0);
  const month = lastDays(sessions, 30).reduce((a, d) => a + d.seconds, 0);
  const days30 = lastDays(sessions, 30).filter((d) => d.seconds > 0).length;

  async function setGoal(minutes: number) {
    const r = await api<{ goal: number }>("/api/practice/goal", { method: "PATCH", body: { minutes } });
    setData((d) => (d ? { ...d, goal: r.goal } : d));
  }

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-8 safe-bottom land:max-w-3xl">
      <TopBar back="/practice" title="📊 היסטוריית תרגול" />

      <section className="space-y-2 rounded-2xl bg-card p-4 ring-1 ring-line">
        <div className="font-semibold">🎯 יעד יומי</div>
        <div className="flex gap-1.5">
          {GOALS.map((g) => (
            <button key={g} onClick={() => void setGoal(g)} className={`flex-1 rounded-xl py-2 text-[15px] ring-1 ${data.goal === g ? "bg-accent text-on-accent ring-accent" : "bg-card ring-line"}`}>
              {g}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">דקות ביום. עדיף מעט כל יום מהרבה פעם בשבוע.</p>
      </section>

      <section className="grid grid-cols-3 gap-2 text-center">
        <Stat value={minutesText(week)} label="השבוע" />
        <Stat value={`🔥 ${streak(sessions)}`} label="ימים ברצף" />
        <Stat value={`${days30}/30`} label={`ימי תרגול · ${minutesText(month)}`} />
      </section>

      <section className="space-y-2 rounded-2xl bg-card p-4 ring-1 ring-line">
        <div className="flex items-baseline justify-between">
          <span className="font-semibold">שבועיים אחרונים</span>
          <span className="text-xs text-muted">ירוק = הגעת ליעד</span>
        </div>
        <DayBars days={lastDays(sessions, 14)} goalMinutes={data.goal} height={64} />
      </section>

      {tempos.length > 0 && (
        <section className="space-y-2 rounded-2xl bg-card p-4 ring-1 ring-line">
          <div className="font-semibold">🥁 התקדמות בטמפו</div>
          {tempos.map(({ s, h }) => {
            const first = h[0].bpm;
            const last = h[h.length - 1].bpm;
            const goal = s.target_bpm;
            return (
              <div key={s.id} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-[15px]">
                  <span className="min-w-0 truncate">
                    {s.piece} · {s.name}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums" dir="ltr">
                    {first} → {last}
                    {goal ? ` / ${goal}` : ""}
                  </span>
                </div>
                <Spark values={h.map((x) => x.bpm)} goal={goal} />
              </div>
            );
          })}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-bold">כל התרגולים</h2>
        {groups.length === 0 && <p className="rounded-2xl border-2 border-dashed border-line p-5 text-center text-muted">עוד אין תרגולים. הטיימר שומר כל תרגול כאן.</p>}
        {groups.map((g) => (
          <div key={g.key} className="space-y-1.5">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-semibold">{g.label}</span>
              <span className="text-muted">{minutesText(g.total)}</span>
            </div>
            {g.list.map((s) => {
              const lp = press(s);
              return (
                <div key={s.id} {...lp.props} data-press className="flex items-start gap-3 rounded-2xl bg-card p-3 ring-1 ring-line">
                  <span className="pt-0.5 text-xl">{s.song_id ? "🎤" : s.section_id ? "🧩" : s.piece_id ? "🎼" : "🎹"}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{s.title ?? "תרגול חופשי"}</div>
                    <div className="text-sm text-muted">
                      {minutesText(s.seconds)}
                      {s.bpm ? ` · 🥁 ${s.bpm} BPM` : ""} · {new Date(s.started_at).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })}
                    </div>
                    {s.note && <div className="mt-1 text-[14px]">📝 {s.note}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
        {groups.length > 0 && <p className="text-center text-xs text-muted">לחיצה ארוכה על תרגול: מחיקה</p>}
      </section>

      {menu && (
        <ActionSheet
          title={menu.title ?? "תרגול חופשי"}
          subtitle={`${dayLabel(menu.started_at)} · ${minutesText(menu.seconds)}`}
          onClose={() => setMenu(null)}
          actions={[
            {
              icon: "🗑",
              label: "מחיקה",
              danger: "למחוק את התרגול הזה מההיסטוריה?",
              onSelect: async () => {
                await api(`/api/practice/${menu.id}`, { method: "DELETE" });
                setData((d) => (d ? { ...d, sessions: d.sessions.filter((x) => x.id !== menu.id) } : d));
              },
            },
          ]}
        />
      )}
    </main>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-card p-3 ring-1 ring-line">
      <div className="truncate text-lg font-bold">{value}</div>
      <div className="truncate text-xs text-muted">{label}</div>
    </div>
  );
}
