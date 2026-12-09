"use client";

// Practice: one tap starts the timer. Pick what you practice (or just play), use the metronome, move to the
// sheet music or a song while the timer keeps running (it shows on every screen), and finish with the tempo
// reached, the section's status and a note for next time.

import Link from "next/link";
import { Zoom } from "@/components/Zoom";
import { useCallback, useEffect, useMemo, useState } from "react";
import { MetronomePanel } from "@/components/MetronomePanel";
import { RemindersCard } from "@/components/practice/RemindersCard";
import { DayBars, ProgressRing } from "@/components/practice/Stats";
import { drillDay } from "@/lib/chordDrill";
import { DRILL_TITLES } from "@/lib/drills";

const DRILLS = [
  { href: "/practice/chords", icon: "🎹", name: "10 אקורדים לנגן", about: "שם של אקורד, עם היפוך או בלי, ומנגנים אותו", title: DRILL_TITLES.chords },
  { href: "/practice/ear", icon: "👂", name: "זיהוי אקורדים בשמיעה", about: "שומעים אקורד ומזהים את הסוג שלו", title: DRILL_TITLES.ear },
  { href: "/practice/clef", icon: "🎼", name: "קריאה במפתח פה", about: "תווים על חמשה במפתח הבס, ואומרים מה הם", title: DRILL_TITLES.clef },
  { href: "/practice/scales", icon: "🎶", name: "סולמות ומודוסים", about: "שם של סולם, ולוחצים על הצלילים שלו", title: DRILL_TITLES.scales },
];
import { Sheet } from "@/components/Sheet";
import { Loading, TopBar, btn, field } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { useMetronome } from "@/lib/client/metronome";
import { clearPractice, elapsedSeconds, getRunning, pausePractice, resumePractice, setPracticeTarget, startPractice, useRunning, useTick, type Running } from "@/lib/client/practiceTimer";
import { useMe } from "@/lib/client/useMe";
import { SECTION_LABEL, SECTION_STATUSES, SECTION_STYLE, type SectionStatus } from "@/lib/practice";
import {
  clock,
  dayLabel,
  ideasForToday,
  lastDays,
  lastNote,
  minutesText,
  sectionTarget,
  streak,
  todaySeconds,
  type PlanPiece,
  type PlanSong,
  type PracticeSession,
  type Target,
} from "@/lib/practiceStats";

interface PracticeData {
  sessions: PracticeSession[];
  goal: number;
  items: { pieces: PlanPiece[]; songs: PlanSong[] };
}

function targetFromQuery(items: PracticeData["items"], q: URLSearchParams): Target | null {
  const section = q.get("section");
  const piece = q.get("piece");
  const song = q.get("song");
  if (section) {
    for (const p of items.pieces) {
      const s = p.sections.find((x) => x.id === section);
      if (s) return sectionTarget(p, s);
    }
  }
  if (piece) {
    const p = items.pieces.find((x) => x.id === piece);
    if (p) return { kind: "piece", id: p.id, title: p.title };
  }
  if (song) {
    const s = items.songs.find((x) => x.id === song);
    if (s) return { kind: "song", id: s.id, title: s.title, subtitle: s.artist ?? undefined };
  }
  return null;
}

const openHref = (t: Target) => (t.kind === "section" ? `/p/${t.pieceId}` : t.kind === "piece" ? `/p/${t.id}` : `/song/${t.id}`);
const kindIcon = (t: Target) => (t.kind === "song" ? "🎤" : t.kind === "piece" ? "🎼" : "🧩");

export default function PracticePage() {
  const { me, error: meError } = useMe();
  const running = useRunning();
  useTick(!!running?.since);
  const m = useMetronome();
  const [data, setData] = useState<PracticeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [done, setDone] = useState<{ seconds: number; title: string | null } | null>(null);

  const load = useCallback(() => {
    api<PracticeData>("/api/practice")
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : "שגיאה"));
  }, []);
  useEffect(() => {
    if (me) load();
  }, [me, load]);

  const begin = useCallback(
    (t: Target | null) => {
      if (getRunning()) setPracticeTarget(t);
      else startPractice(t);
      // The metronome at the section's tempo (unless it is already ticking).
      if (t?.kind === "section" && !m.playing) {
        const bpm = t.currentBpm ?? (t.targetBpm ? Math.round(t.targetBpm * 0.75) : null);
        if (bpm) m.setBpm(bpm);
        if (t.targetBpm) m.setTrainer({ target: t.targetBpm });
      }
      setPicking(false);
      setDone(null);
    },
    [m],
  );

  // Coming from a piece, a section or a song (?section= / ?piece= / ?song=): start practicing it.
  useEffect(() => {
    if (!data) return;
    const q = new URLSearchParams(location.search);
    const t = targetFromQuery(data.items, q);
    if (!q.toString()) return;
    history.replaceState(history.state, "", "/practice");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a one-time start from the link
    if (t) begin(t);
  }, [data, begin]);

  const sessions = useMemo(() => data?.sessions ?? [], [data]);
  const today = todaySeconds(sessions);
  const ideas = useMemo(() => (data ? ideasForToday(data.items.pieces, sessions) : []), [data, sessions]);
  const note = useMemo(() => lastNote(sessions), [sessions]);

  if (meError || error) return <p className="m-5 rounded-xl bg-red-50 p-3 text-center text-red-800">{meError ?? error}</p>;
  if (!me || !data) return <Loading />;

  const goal = data.goal;
  const elapsed = running ? elapsedSeconds(running) : 0;
  const t = running?.target ?? null;

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-8 safe-bottom land:max-w-3xl">
      <TopBar back="/" title={running ? "⏱️ בתרגול" : "⏱️ תרגול"}>
        <Link href="/practice/history" aria-label="היסטוריה ויעד" className="flex h-11 w-11 items-center justify-center rounded-full text-2xl active:bg-accent-soft">
          📊
        </Link>
      </TopBar>

      {running ? (
        <div className="space-y-4 land:grid land:grid-cols-2 land:gap-4 land:space-y-0">
          <div className="space-y-4">
            <section className="space-y-2 rounded-2xl bg-card p-4 ring-1 ring-line">
              <div className="flex items-start gap-3">
                <span className="text-3xl">{t ? kindIcon(t) : "🎹"}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-lg font-bold">{t ? t.title : "תרגול חופשי"}</div>
                  <div className="truncate text-sm text-muted">{t ? (t.subtitle ?? (t.kind === "song" ? "שיר" : "כל היצירה")) : "אפשר לבחור מה מתרגלים, או סתם לנגן"}</div>
                  {t?.kind === "section" && (t.targetBpm || t.currentBpm) && (
                    <div className="mt-1 text-sm">
                      {t.currentBpm ? `🥁 עכשיו ${t.currentBpm}` : ""}
                      {t.currentBpm && t.targetBpm ? " · " : ""}
                      {t.targetBpm ? `🎯 יעד ${t.targetBpm} BPM` : ""}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                <button className={btn.ghost + " flex-1 py-2 text-[15px]"} onClick={() => setPicking(true)}>
                  🔄 {t ? "להחליף" : "לבחור מה"}
                </button>
                {t && (
                  <Link href={openHref(t)} className={btn.soft + " flex-1 py-2 text-[15px]"}>
                    {t.kind === "song" ? "🎤 לשיר" : "🎼 לתווים"}
                  </Link>
                )}
              </div>
            </section>

            <section className="space-y-3 rounded-2xl bg-card p-4 text-center ring-1 ring-line">
              <div className={`font-mono text-6xl font-bold tabular-nums ${running.since ? "" : "opacity-50"}`}>{clock(elapsed)}</div>
              <div className="text-sm text-muted">
                היום: {minutesText(today + elapsed)} מתוך {goal} דקות{today + elapsed >= goal * 60 ? " ✓" : ""}
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-accent-soft">
                <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.min(100, ((today + elapsed) / 60 / goal) * 100)}%` }} />
              </div>
              <div className="flex gap-2">
                {running.since ? (
                  <button className={btn.ghost + " flex-1"} onClick={pausePractice}>
                    ⏸ השהיה
                  </button>
                ) : (
                  <button className={btn.soft + " flex-1"} onClick={resumePractice}>
                    ▶ המשך
                  </button>
                )}
                <button
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-good px-5 py-3.5 text-[17px] font-semibold text-on-good shadow-sm transition active:scale-[0.98]"
                  onClick={() => setFinishing(true)}
                >
                  ✓ סיום
                </button>
              </div>
            </section>
            <p className="text-center text-xs text-muted">אפשר לעבור לתווים או לשיר: הטיימר ממשיך, ומופיע בפינה בכל מסך.</p>
          </div>

          <section className="rounded-2xl bg-card p-4 ring-1 ring-line">
            <MetronomePanel compact goal={t?.kind === "section" ? t.targetBpm : null} />
          </section>
        </div>
      ) : (
        <>
          {done && (
            <section className="space-y-1 rounded-2xl bg-good-soft p-4 text-center">
              <div className="text-3xl">🎉</div>
              <div className="text-lg font-bold">כל הכבוד! תרגלת {minutesText(done.seconds)}</div>
              {done.title && <div className="text-sm text-muted">{done.title}</div>}
              <div className="text-[15px]">
                {today >= goal * 60 ? "היעד היומי הושלם ✓" : `עוד ${minutesText(goal * 60 - today)} ליעד של היום`}
                {streak(sessions) > 1 ? ` · 🔥 ${streak(sessions)} ימים ברצף` : ""}
              </div>
            </section>
          )}

          <section className="flex items-center gap-4 rounded-2xl bg-card p-4 ring-1 ring-line">
            <ProgressRing seconds={today} goalMinutes={goal} />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-lg font-bold">{today ? `${minutesText(today)} היום` : "עוד לא תרגלת היום"}</div>
              <div className="text-sm text-muted">יעד יומי: {goal} דקות</div>
              <div className="text-sm">{streak(sessions) ? `🔥 ${streak(sessions)} ${streak(sessions) === 1 ? "יום" : "ימים"} ברצף` : "🌱 היום מתחילים רצף"}</div>
              <DayBars days={lastDays(sessions, 7)} goalMinutes={goal} height={28} />
            </div>
          </section>

          <button className={btn.primary + " w-full flex-col py-6 text-2xl"} onClick={() => begin(null)}>
            <span>▶ התחלה</span>
            <span className="text-sm font-normal opacity-90">טיימר בלחיצה אחת, בוחרים מה מתרגלים גם תוך כדי</span>
          </button>

          <section className="space-y-2">
            <h2 className="text-lg font-bold">🧠 תרגולים יומיים</h2>
            {DRILLS.map((d) => {
              const doneToday = sessions.find((s) => s.title === d.title && drillDay(new Date(s.started_at)) === drillDay());
              return (
                <Zoom key={d.href} href={d.href}>
                <Link href={d.href} transitionTypes={["nav-zoom"]} className="flex items-center gap-3 rounded-2xl bg-card p-3 ring-1 ring-line active:bg-accent-soft">
                  <span className="text-2xl">{d.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold">{d.name}</div>
                    <div className="truncate text-sm text-muted">{doneToday ? `✓ בוצע היום${doneToday.note ? ` · ${doneToday.note}` : ""}` : d.about}</div>
                  </div>
                  <span className={`rounded-full px-3 py-1.5 text-sm ${doneToday ? "bg-good-soft" : "bg-accent text-on-accent"}`}>{doneToday ? "✓" : "▶"}</span>
                </Link>
                </Zoom>
              );
            })}
          </section>

          {note && (
            <p className="rounded-2xl bg-amber-50 p-3 text-[15px] ring-1 ring-amber-200">
              📝 <b>מהפעם הקודמת</b> ({dayLabel(note.started_at)}
              {note.title ? `, ${note.title}` : ""}): {note.note}
            </p>
          )}

          {ideas.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-lg font-bold">💡 הצעות להיום</h2>
              {ideas.map((i) => (
                <button key={i.target.id} onClick={() => begin(i.target)} className="flex w-full items-center gap-3 rounded-2xl bg-card p-3.5 text-start ring-1 ring-line active:bg-accent-soft">
                  <span className="text-2xl">{kindIcon(i.target)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">
                      {i.target.title}
                      {i.target.subtitle && <span className="font-normal text-muted"> · {i.target.subtitle}</span>}
                    </div>
                    <div className="truncate text-sm text-muted">{i.reason}</div>
                  </div>
                  <span className="rounded-full bg-accent px-3 py-1.5 text-sm text-on-accent">▶</span>
                </button>
              ))}
            </section>
          )}

          <section className="space-y-2">
            <h2 className="text-lg font-bold">📚 או לבחור</h2>
            <TargetPicker items={data.items} onPick={begin} />
          </section>

          <RemindersCard />
        </>
      )}

      {picking && (
        <Sheet title="מה מתרגלים?" onClose={() => setPicking(false)}>
          <div className="space-y-2">
            <button className={btn.ghost + " w-full"} onClick={() => begin(null)}>
              🎹 תרגול חופשי
            </button>
            <TargetPicker items={data.items} onPick={begin} />
          </div>
        </Sheet>
      )}

      {finishing && running && (
        <FinishSheet
          running={running}
          items={data.items}
          bpm={m.bpm}
          onClose={() => setFinishing(false)}
          onSaved={(seconds) => {
            m.stop();
            setDone({ seconds, title: running.target?.title ?? null });
            clearPractice();
            setFinishing(false);
            load();
          }}
          onDiscard={() => {
            m.stop();
            clearPractice();
            setFinishing(false);
          }}
        />
      )}
    </main>
  );
}

function TargetPicker({ items, onPick }: { items: PracticeData["items"]; onPick: (t: Target) => void }) {
  const pieces = [...items.pieces].sort((a, b) => (a.status === b.status ? 0 : a.status === "learning" ? -1 : 1));
  if (!pieces.length && !items.songs.length) return <p className="text-sm text-muted">עוד אין יצירות או שירים. אפשר להוסיף מהמסך הראשי.</p>;
  return (
    <div className="space-y-2">
      {pieces.map((p) => (
        <div key={p.id} className="space-y-1.5 rounded-2xl bg-card p-3 ring-1 ring-line">
          <button className="flex w-full items-center gap-2 text-start" onClick={() => onPick({ kind: "piece", id: p.id, title: p.title })}>
            <span className="text-xl">🎼</span>
            <span className="min-w-0 flex-1 truncate font-semibold">{p.title}</span>
            {p.status === "repertoire" && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent">רפרטואר</span>}
            <span className="text-sm text-accent">כל היצירה ▶</span>
          </button>
          {p.sections.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {p.sections.map((s) => (
                <button key={s.id} onClick={() => onPick(sectionTarget(p, s))} className={`rounded-xl px-2.5 py-1.5 text-[14px] ${SECTION_STYLE[s.status]}`}>
                  {s.name}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
      {items.songs.map((s) => (
        <button key={s.id} onClick={() => onPick({ kind: "song", id: s.id, title: s.title, subtitle: s.artist ?? undefined })} className="flex w-full items-center gap-2 rounded-2xl bg-card p-3 text-start ring-1 ring-line active:bg-accent-soft">
          <span className="text-xl">🎤</span>
          <span className="min-w-0 flex-1 truncate font-semibold">
            {s.title}
            {s.artist && <span className="font-normal text-muted"> · {s.artist}</span>}
          </span>
          <span className="text-sm text-accent">▶</span>
        </button>
      ))}
    </div>
  );
}

function FinishSheet({
  running,
  items,
  bpm: metronomeBpm,
  onClose,
  onSaved,
  onDiscard,
}: {
  running: Running;
  items: PracticeData["items"];
  bpm: number;
  onClose: () => void;
  onSaved: (seconds: number) => void;
  onDiscard: () => void;
}) {
  const t = running.target;
  const exact = Math.max(1, elapsedSeconds(running));
  const [minutes, setMinutes] = useState(Math.max(1, Math.round(exact / 60)));
  const [changed, setChanged] = useState(false);
  const section = t?.kind === "section" ? items.pieces.flatMap((p) => p.sections).find((s) => s.id === t.id) : undefined;
  const [bpm, setBpm] = useState<number | null>(t?.kind === "section" ? metronomeBpm : null);
  const [status, setStatus] = useState<SectionStatus | null>(section?.status ?? null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState(false);

  const changeMinutes = (d: number) => {
    setMinutes((v) => Math.min(720, Math.max(1, v + d)));
    setChanged(true);
  };

  async function save() {
    setBusy(true);
    setError(null);
    const seconds = changed ? minutes * 60 : exact;
    try {
      await api("/api/practice", {
        body: {
          seconds,
          startedAt: running.startedAt,
          sectionId: t?.kind === "section" ? t.id : undefined,
          pieceId: t?.kind === "piece" ? t.id : undefined,
          songId: t?.kind === "song" ? t.id : undefined,
          bpm: t?.kind === "section" ? bpm : undefined,
          status: status !== section?.status ? status : undefined,
          note,
        },
      });
      onSaved(seconds);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "השמירה נכשלה");
      setBusy(false);
    }
  }

  return (
    <Sheet title="סיום תרגול" onClose={onClose}>
      <div className="space-y-5">
        <div className="space-y-2 text-center">
          <div className="text-sm text-muted">{t ? t.title : "תרגול חופשי"}</div>
          <div className="flex items-center justify-center gap-2" dir="ltr">
            <button className={btn.soft + " w-12 px-0"} onClick={() => changeMinutes(-5)}>
              −5
            </button>
            <button className={btn.ghost + " w-10 px-0"} onClick={() => changeMinutes(-1)}>
              −
            </button>
            <div className="w-28">
              <div className="text-4xl font-bold tabular-nums">{changed ? minutes : Math.max(1, Math.round(exact / 60))}</div>
              <div className="text-sm text-muted">דקות</div>
            </div>
            <button className={btn.ghost + " w-10 px-0"} onClick={() => changeMinutes(1)}>
              +
            </button>
            <button className={btn.soft + " w-12 px-0"} onClick={() => changeMinutes(5)}>
              +5
            </button>
          </div>
          {exact > 3 * 3600 && !changed && <p className="text-sm text-amber-700">הטיימר רץ הרבה זמן. אם שכחת לעצור, אפשר לתקן כאן.</p>}
        </div>

        {t?.kind === "section" && (
          <>
            <div className="space-y-2">
              <div className="font-semibold">🥁 הטמפו שהגעת אליו</div>
              <div className="flex items-center gap-2" dir="ltr">
                <button className={btn.soft + " w-14"} onClick={() => setBpm((v) => Math.max(20, (v ?? metronomeBpm) - 5))}>
                  −5
                </button>
                <input className={field + " text-center text-xl"} inputMode="numeric" placeholder="בלי" value={bpm ?? ""} onChange={(e) => setBpm(e.target.value ? Math.min(300, Number(e.target.value.replace(/\D/g, ""))) : null)} />
                <button className={btn.soft + " w-14"} onClick={() => setBpm((v) => Math.min(300, (v ?? metronomeBpm) + 5))}>
                  +5
                </button>
              </div>
              {t.targetBpm && bpm && <p className="text-sm text-muted">{bpm >= t.targetBpm ? "🎯 הגעת ליעד! אולי הקטע כבר \"שולטת\"?" : `עוד ${t.targetBpm - bpm} BPM ליעד (${t.targetBpm})`}</p>}
            </div>
            <div className="space-y-2">
              <div className="font-semibold">איך הקטע עכשיו?</div>
              <div className="grid grid-cols-4 gap-1.5">
                {SECTION_STATUSES.map((s) => (
                  <button key={s} onClick={() => setStatus(s)} className={`rounded-xl py-2.5 text-[14px] font-medium ${SECTION_STYLE[s]} ${status === s ? "ring-2 ring-accent" : "opacity-60"}`}>
                    {SECTION_LABEL[s]}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="space-y-2">
          <div className="font-semibold">📝 פתק לפעם הבאה</div>
          <textarea className={field + " min-h-20"} placeholder="למשל: יד שמאל בתיבה 12 לאט יותר" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>

        {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}
        <button className={btn.primary + " w-full"} disabled={busy || (bpm !== null && (bpm < 20 || bpm > 300))} onClick={() => void save()}>
          {busy ? "שומרת..." : "💾 שמירה"}
        </button>
        {discarding ? (
          <div className="flex gap-2">
            <button className="flex-1 rounded-2xl bg-red-600 px-4 py-3 font-semibold text-white" onClick={onDiscard}>
              כן, לא לשמור
            </button>
            <button className={btn.ghost + " flex-1"} onClick={() => setDiscarding(false)}>
              ביטול
            </button>
          </div>
        ) : (
          <button className="w-full py-2 text-sm text-red-700" onClick={() => setDiscarding(true)}>
            לא לשמור את התרגול הזה
          </button>
        )}
      </div>
    </Sheet>
  );
}
