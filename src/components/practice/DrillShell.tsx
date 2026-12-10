"use client";

// The frame shared by the daily drills: the start screen (what it is, the level, done today?), the 10
// questions with a progress bar, and the end (score, each question, saved as a practice session so it
// counts towards the day's goal and streak). Each drill brings its own question screen.

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { btn, Loading, TopBar } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApi, useStored } from "@/lib/client/useApi";
import { loadPiano } from "@/lib/client/score/piano";
import { drillDay, type DrillLevel } from "@/lib/chordDrill";
import type { PracticeSession } from "@/lib/practiceStats";

export interface DrillResult {
  score: number;
  max: number;
}

export interface DrillShellProps<T> {
  title: string;
  sessionTitle: string;
  levelKey: string;
  levels: { level: DrillLevel; name: string; about: string }[];
  intro: ReactNode;
  makeItems: (day: string, level: DrillLevel) => T[];
  question: (item: T, done: DrillResult | null, onDone: (r: DrillResult) => void, level: DrillLevel) => ReactNode;
  row: (item: T) => ReactNode;
  play?: (item: T) => void;
}

export function DrillShell<T>({ title, sessionTitle, levelKey, levels, intro, makeItems, question, row, play }: DrillShellProps<T>) {
  // The level she picked last time, and whether today's round is done: both there on the first render when
  // she opens the drill (so the screen slides in ready, useApi.ts).
  const stored = useStored(levelKey);
  const [picked, setLevel] = useState<DrillLevel | null>(null);
  const level: DrillLevel | null = picked ?? (stored === undefined ? null : stored === "2" ? 2 : stored === "3" ? 3 : 1);
  const practice = useApi<{ sessions: PracticeSession[] }>("/api/practice");
  const todayDone = practice.data
    ? (practice.data.sessions.find((s) => s.title === sessionTitle && drillDay(new Date(s.started_at)) === drillDay()) ?? null)
    : practice.error
      ? null
      : undefined;
  const [started, setStarted] = useState<number | null>(null);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<DrillResult[]>([]);
  const [saved, setSaved] = useState<"saving" | "yes" | "failed">("saving");
  const day = useMemo(() => drillDay(), []);
  const items = useMemo(() => (level ? makeItems(day, level) : []), [day, level, makeItems]);
  const savedOnce = useRef(false);

  useEffect(() => {
    void loadPiano();
  }, []);

  const finished = started !== null && items.length > 0 && index >= items.length;
  const score = results.reduce((s, r) => s + r.score, 0);
  const max = results.reduce((s, r) => s + r.max, 0);

  useEffect(() => {
    if (!finished || savedOnce.current || started === null || !level) return;
    savedOnce.current = true;
    const seconds = Math.max(1, Math.round((Date.now() - started) / 1000));
    const note = `${score}/${max} נכונים · ${levels.find((l) => l.level === level)?.name}`;
    api("/api/practice", { body: { seconds, startedAt: new Date(started).toISOString(), title: sessionTitle, note } })
      .then(() => setSaved("yes"))
      .catch(() => setSaved("failed"));
  }, [finished, started, level, score, max, levels, sessionTitle]);

  function start() {
    setStarted(Date.now());
    setIndex(0);
    setResults([]);
    setSaved("saving");
    savedOnce.current = false;
  }

  if (!level || todayDone === undefined) return <Loading />;

  if (started === null) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 space-y-5 px-4 pb-8 safe-bottom">
        <TopBar back="/practice" title={title} />
        {intro}
        <div className="space-y-2">
          <div className="text-sm text-muted">רמה</div>
          <div className="grid grid-cols-3 gap-2">
            {levels.map((l) => (
              <button
                key={l.level}
                onClick={() => {
                  localStorage.setItem(levelKey, String(l.level));
                  setLevel(l.level);
                }}
                className={`rounded-2xl p-3 text-start ring-1 transition ${level === l.level ? "bg-accent-soft ring-accent" : "bg-card ring-line"}`}
              >
                <div className="font-semibold">{l.name}</div>
                <div className="text-xs text-muted">{l.about}</div>
              </button>
            ))}
          </div>
        </div>
        {todayDone && (
          <p className="rounded-2xl bg-good-soft p-3 text-center text-[15px]">
            ✓ כבר עשית את זה היום{todayDone.note ? ` (${todayDone.note})` : ""}. אפשר שוב, לתרגול.
          </p>
        )}
        <button className={btn.primary + " w-full py-5 text-xl"} onClick={start}>
          {todayDone ? "▶ שוב" : "▶ מתחילים"}
        </button>
      </main>
    );
  }

  if (finished) {
    const ratio = max ? score / max : 0;
    return (
      <main className="mx-auto w-full max-w-md flex-1 space-y-5 px-4 pb-8 safe-bottom">
        <TopBar back="/practice" title={title} />
        <section className="space-y-1 rounded-2xl bg-good-soft p-5 text-center">
          <div className="text-4xl">{ratio >= 0.9 ? "🏆" : ratio >= 0.6 ? "🎉" : "💪"}</div>
          <div className="text-2xl font-bold">
            {score} מתוך {max}
          </div>
          <div className="text-[15px]">{ratio === 1 ? "מושלם!" : ratio >= 0.7 ? "כל הכבוד!" : "כל יום משתפר. מחר עוד סבב."}</div>
          <div className="text-xs text-muted">{saved === "yes" ? "נשמר ביומן התרגול ✓" : saved === "failed" ? "לא הצלחתי לשמור ביומן (אין חיבור?)" : "שומר..."}</div>
        </section>
        <section className="space-y-1.5">
          {items.map((it, i) => (
            <div key={i} className="flex items-center gap-3 rounded-xl bg-card px-3 py-2 ring-1 ring-line">
              <span>{results[i] && results[i].score === results[i].max ? "✅" : results[i]?.score ? "🟡" : "❌"}</span>
              <div className="min-w-0 flex-1">{row(it)}</div>
              {play && (
                <button className="text-sm text-accent" onClick={() => play(it)}>
                  🔊
                </button>
              )}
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

  const done = results[index] ?? null;
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pb-8 safe-bottom">
      <TopBar back="/practice" title={`${index + 1} מתוך ${items.length}`} />
      <div className="flex gap-1">
        {items.map((_, i) => (
          <div key={i} className={`h-1.5 flex-1 rounded-full ${i < results.length ? (results[i].score === results[i].max ? "bg-good" : "bg-red-400") : i === index ? "bg-accent" : "bg-accent-soft"}`} />
        ))}
      </div>
      <div key={index} className="flex flex-col gap-4">
        {question(items[index], done, (r) => setResults((list) => (list.length > index ? list : [...list, r])), level)}
      </div>
      {done && (
        <button className={btn.primary + " w-full py-4 text-lg"} onClick={() => setIndex((i) => i + 1)}>
          {index + 1 < items.length ? "הבא ←" : "לתוצאה"}
        </button>
      )}
    </main>
  );
}
