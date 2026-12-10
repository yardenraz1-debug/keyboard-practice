"use client";

// 10 chords a day: the app names a chord (in root position or an inversion), she plays it on the keyboard
// here by tapping its keys, and checks. Right = exactly the chord's notes (any octave, doubling is fine)
// with the right note lowest. A wrong answer shows what was off and the chord itself, and plays it.
// The finished round is saved as a practice session, so it counts towards the day's goal and streak.

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { RemindersCard } from "@/components/practice/RemindersCard";
import { PianoKeys, type KeyMark } from "@/components/tools/PianoKeys";
import { btn, Loading, TopBar } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApi, useStored } from "@/lib/client/useApi";
import { loadPiano } from "@/lib/client/score/piano";
import { playChord, playNote } from "@/lib/client/tones";
import { checkChord, dailyChords, drillDay, DRILL_TITLE, INVERSION_HE, LEVELS, voicing, type DrillCheck, type DrillLevel } from "@/lib/chordDrill";
import type { PracticeSession } from "@/lib/practiceStats";

const LEVEL_KEY = "kp:chord-drill-level";
const LOW = 48; // C3
const HIGH = 76; // E5
const GOOD = "#2e9d5b";
const BAD = "#d64545";

interface Answer {
  check: DrillCheck;
  pressed: number[];
  hint: boolean;
}

export default function ChordDrillPage() {
  // The level she picked last time, and whether today's round is done: both there on the first render when
  // she opens the drill (so the screen slides in ready, useApi.ts).
  const stored = useStored(LEVEL_KEY);
  const [picked, setLevel] = useState<DrillLevel | null>(null);
  const level: DrillLevel | null = picked ?? (stored === undefined ? null : stored === "2" ? 2 : stored === "3" ? 3 : 1);
  const practice = useApi<{ sessions: PracticeSession[] }>("/api/practice");
  const todayDone = practice.data
    ? (practice.data.sessions.find((s) => s.title === DRILL_TITLE && drillDay(new Date(s.started_at)) === drillDay()) ?? null)
    : practice.error
      ? null
      : undefined;
  const [started, setStarted] = useState<number | null>(null);
  const [index, setIndex] = useState(0);
  const [pressed, setPressed] = useState<number[]>([]);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [hint, setHint] = useState(false);
  const [saved, setSaved] = useState<"no" | "saving" | "yes" | "failed">("no");
  const day = useMemo(() => drillDay(), []);
  const chords = useMemo(() => (level ? dailyChords(day, level) : []), [day, level]);
  const savedOnce = useRef(false);

  useEffect(() => {
    void loadPiano();
  }, []);

  const chord = chords[index];
  const answer = answers[index];
  const finished = started !== null && chords.length > 0 && index >= chords.length;
  const score = answers.filter((a) => a.check.ok && !a.hint).length;

  // Save the round once, as a practice session.
  useEffect(() => {
    if (!finished || savedOnce.current || started === null || !level) return;
    savedOnce.current = true;
    const seconds = Math.max(1, Math.round((Date.now() - started) / 1000));
    const note = `${score}/${chords.length} נכונים · ${LEVELS.find((l) => l.level === level)?.name}`;
    setSaved("saving");
    api("/api/practice", { body: { seconds, startedAt: new Date(started).toISOString(), title: DRILL_TITLE, note } })
      .then(() => setSaved("yes"))
      .catch(() => setSaved("failed"));
  }, [finished, started, level, score, chords.length]);

  function pickLevel(l: DrillLevel) {
    localStorage.setItem(LEVEL_KEY, String(l));
    setLevel(l);
  }

  function start() {
    setStarted(Date.now());
    setIndex(0);
    setAnswers([]);
    setPressed([]);
    setHint(false);
    setSaved("no");
    savedOnce.current = false;
  }

  function tap(midi: number) {
    if (answer) return;
    void playNote(midi, 0.7);
    setPressed((p) => (p.includes(midi) ? p.filter((x) => x !== midi) : [...p, midi]));
  }

  function check() {
    if (!chord || !pressed.length) return;
    const c = checkChord(chord, pressed);
    setAnswers((a) => [...a.slice(0, index), { check: c, pressed: [...pressed], hint }]);
    void playChord(c.ok ? [...pressed].sort((a, b) => a - b) : voicing(chord), "together");
  }

  function next() {
    setIndex((i) => i + 1);
    setPressed([]);
    setHint(false);
  }

  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    if (!chord) return m;
    if (!answer) {
      for (const p of pressed) m.set(p, { hand: "right" });
      return m;
    }
    for (const p of answer.pressed) m.set(p, { color: answer.check.wrong.includes(p) || (answer.check.wrongBass && p === Math.min(...answer.pressed)) ? BAD : GOOD });
    return m;
  }, [chord, pressed, answer]);

  const rightMarks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    if (!chord) return m;
    voicing(chord).forEach((p) => m.set(p, { color: GOOD, label: chord.names[chord.pcs.indexOf(p % 12)] }));
    return m;
  }, [chord]);

  if (!level || todayDone === undefined) return <Loading />;

  // The start screen.
  if (started === null) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 space-y-5 px-4 pb-8 safe-bottom">
        <TopBar back="/practice" title="🎹 10 אקורדים יומיים" />
        <p className="text-[15px] text-muted">
          כל יום 10 אקורדים חדשים. מופיע שם של אקורד, לפעמים בהיפוך, ומנגנים אותו על המקלדת כאן: לוחצים על הקלידים ואז &quot;בדיקה&quot;. אפשר לנגן באיזו אוקטבה שרוצים, והצליל הנמוך צריך להתאים להיפוך.
        </p>
        <div className="space-y-2 rounded-2xl bg-card p-4 text-[15px] ring-1 ring-line">
          <div className="font-semibold">תזכורת קטנה</div>
          <div>מצב יסודי: הצליל של שם האקורד הכי נמוך (C: דו-מי-סול)</div>
          <div>היפוך ראשון: הטרצה בבס (C: מי-סול-דו)</div>
          <div>היפוך שני: הקווינטה בבס (C: סול-דו-מי)</div>
          <div>היפוך שלישי (בספטאקורדים): הספטימה בבס</div>
          <div>בסוס (sus): במקום הטרצה יש סקונדה (sus2) או קוורטה (sus4)</div>
          <div>⭐ שני האקורדים האחרונים הם אתגר, קצת יותר מסובכים מהרמה</div>
        </div>
        <div className="space-y-2">
          <div className="text-sm text-muted">רמה</div>
          <div className="grid grid-cols-3 gap-2">
            {LEVELS.map((l) => (
              <button key={l.level} onClick={() => pickLevel(l.level)} className={`rounded-2xl p-3 text-start ring-1 transition ${level === l.level ? "bg-accent-soft ring-accent" : "bg-card ring-line"}`}>
                <div className="font-semibold">{l.name}</div>
                <div className="text-xs text-muted">{l.about}</div>
              </button>
            ))}
          </div>
        </div>
        {todayDone && (
          <p className="rounded-2xl bg-good-soft p-3 text-center text-[15px]">
            ✓ כבר עשית את האקורדים של היום{todayDone.note ? ` (${todayDone.note})` : ""}. אפשר שוב, לתרגול.
          </p>
        )}
        <button className={btn.primary + " w-full py-5 text-xl"} onClick={start}>
          {todayDone ? "▶ שוב" : "▶ מתחילים"}
        </button>
        <RemindersCard />
      </main>
    );
  }

  // The end of the round.
  if (finished) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 space-y-5 px-4 pb-8 safe-bottom">
        <TopBar back="/practice" title="🎹 10 אקורדים יומיים" />
        <section className="space-y-1 rounded-2xl bg-good-soft p-5 text-center">
          <div className="text-4xl">{score >= 9 ? "🏆" : score >= 6 ? "🎉" : "💪"}</div>
          <div className="text-2xl font-bold">
            {score} מתוך {chords.length}
          </div>
          <div className="text-[15px]">{score === chords.length ? "מושלם!" : score >= 7 ? "כל הכבוד!" : "כל יום משתפר. מחר עוד 10."}</div>
          <div className="text-xs text-muted">{saved === "yes" ? "נשמר ביומן התרגול ✓" : saved === "failed" ? "לא הצלחתי לשמור ביומן (אין חיבור?)" : "שומר..."}</div>
        </section>
        <section className="space-y-1.5">
          {chords.map((c, i) => (
            <div key={i} className="flex items-center gap-3 rounded-xl bg-card px-3 py-2 ring-1 ring-line">
              <span>{answers[i]?.check.ok ? (answers[i].hint ? "💡" : "✅") : "❌"}</span>
              {c.challenge && <span title="אתגר">⭐</span>}
              <span className="font-semibold" dir="ltr">
                {c.symbol}
              </span>
              <span className="text-sm text-muted">{INVERSION_HE[c.inversion]}</span>
              <button className="ms-auto text-sm text-accent" onClick={() => void playChord(voicing(c), "together")}>
                🔊
              </button>
            </div>
          ))}
        </section>
        <div className="grid grid-cols-2 gap-2">
          <Link href="/practice" className={btn.primary}>
            סיום
          </Link>
          <button className={btn.ghost} onClick={start}>
            ↻ שוב
          </button>
        </div>
      </main>
    );
  }

  // A chord.
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pb-8 safe-bottom">
      <TopBar back="/practice" title={`אקורד ${index + 1} מתוך ${chords.length}`} />
      <div className="flex gap-1">
        {chords.map((_, i) => (
          <div key={i} className={`h-1.5 flex-1 rounded-full ${i < answers.length ? (answers[i].check.ok && !answers[i].hint ? "bg-good" : "bg-red-400") : i === index ? "bg-accent" : "bg-accent-soft"}`} />
        ))}
      </div>

      <section className={`space-y-1 rounded-2xl p-5 text-center ring-1 ${chord.challenge ? "bg-amber-50 ring-amber-300" : "bg-card ring-line"}`}>
        {chord.challenge && <div className="text-sm font-semibold text-amber-800">⭐ אתגר: קצת יותר מסובך</div>}
        <div className="text-5xl font-bold" dir="ltr">
          {chord.symbol}
        </div>
        <div className="text-lg">{INVERSION_HE[chord.inversion]}</div>
        <div className="text-sm text-muted">
          {chord.kindHe}
          {chord.bassHe ? ` · ${chord.bassHe}` : ""}
        </div>
        {hint && !answer && <div className="pt-1 text-[15px]">💡 הצלילים: {chord.names.join(" ")}</div>}
      </section>

      <div className="rounded-2xl bg-card p-2 ring-1 ring-line">
        <PianoKeys from={LOW} to={HIGH} marks={marks} onKey={tap} />
      </div>

      {!answer ? (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <button className={btn.soft} disabled={!pressed.length} onClick={() => void playChord([...pressed].sort((a, b) => a - b), "together")}>
              🔊 לשמוע
            </button>
            <button className={btn.soft} disabled={!pressed.length} onClick={() => setPressed([])}>
              ניקוי
            </button>
            <button className={btn.soft} disabled={hint} onClick={() => setHint(true)}>
              💡 רמז
            </button>
          </div>
          <button className={btn.primary + " w-full py-4 text-lg"} disabled={!pressed.length} onClick={check}>
            בדיקה
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {answer.check.ok ? (
            <p className="rounded-2xl bg-good-soft p-3 text-center text-lg font-semibold">✅ נכון!{answer.hint ? " (עם רמז)" : ""}</p>
          ) : (
            <div className="space-y-2 rounded-2xl bg-red-50 p-3 text-[15px] text-red-900">
              <p className="font-semibold">❌ לא בדיוק</p>
              {answer.check.wrongBass && <p>הצלילים נכונים, אבל ב{INVERSION_HE[chord.inversion]} הצליל הנמוך צריך להיות {chord.names[chord.inversion]}.</p>}
              {answer.check.wrong.length > 0 && <p>קלידים שלא שייכים לאקורד מסומנים באדום.</p>}
              {answer.check.missing.length > 0 && <p>חסר: {answer.check.missing.map((pc) => chord.names[chord.pcs.indexOf(pc)]).join(", ")}</p>}
              <p className="pt-1 font-semibold">
                כך נראה <span dir="ltr">{chord.slash}</span>:
              </p>
              <div className="rounded-xl bg-white p-1.5">
                <PianoKeys from={LOW} to={HIGH} marks={rightMarks} />
              </div>
            </div>
          )}
          <button className={btn.primary + " w-full py-4 text-lg"} onClick={next}>
            {index + 1 < chords.length ? "הבא ←" : "לתוצאה"}
          </button>
        </div>
      )}
    </main>
  );
}
