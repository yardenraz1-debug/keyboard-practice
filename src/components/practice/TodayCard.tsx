"use client";

// Home: the practice button (or the running session), today's minutes against the goal, the streak,
// the week, the note from last time and one idea for today.

import Link from "next/link";
import { PracticeFeedback } from "@/components/practice/PracticeFeedback";
import { DayBars, ProgressRing } from "./Stats";
import { useApi } from "@/lib/client/useApi";
import { elapsedSeconds, useRunning, useTick } from "@/lib/client/practiceTimer";
import { clock, ideasForToday, lastDays, lastNote, minutesText, streak, todaySeconds, type PlanPiece, type PracticeSession } from "@/lib/practiceStats";

interface Data {
  sessions: PracticeSession[];
  goal: number;
  items: { pieces: PlanPiece[] };
}

export function TodayCard() {
  const running = useRunning();
  useTick(!!running?.since);
  const { data } = useApi<Data>("/api/practice");

  const sessions = data?.sessions ?? [];
  const goal = data?.goal ?? 15;
  const today = todaySeconds(sessions) + (running ? elapsedSeconds(running) : 0);
  const days = streak(sessions);
  const idea = data ? ideasForToday(data.items.pieces, sessions, new Date(), 1)[0] : undefined;
  const week = lastDays(sessions, 7);
  const note = lastNote(sessions);

  return (
    <section className="practice-home space-y-2">
      <Link href="/practice" className="flex w-full flex-col items-center gap-1 rounded-3xl bg-accent py-7 text-on-accent shadow-sm active:scale-[0.99]">
        {running ? (
          <>
            <span className="font-mono text-4xl font-bold tabular-nums">{clock(elapsedSeconds(running))}</span>
            <span className="text-xl font-semibold">{running.since ? "⏱️ בתרגול: להמשיך" : "⏸️ מושהה: להמשיך"}</span>
            {running.target && <span className="max-w-[80%] truncate text-sm opacity-90">{running.target.title}</span>}
          </>
        ) : (
          <>
            <span className="text-4xl">▶</span>
            <span className="text-xl font-semibold">התחלת תרגול</span>
            <span className="text-sm opacity-90">טיימר, מטרונום ופתק לפעם הבאה</span>
          </>
        )}
      </Link>

      {data && (
        <Link href="/practice/history" className="flex items-center gap-3 rounded-2xl bg-card p-3 ring-1 ring-line active:bg-accent-soft">
          <ProgressRing seconds={today} goalMinutes={goal} size={64} />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-semibold">{today ? `${minutesText(today)} היום` : "עוד לא היום"}</span>
              <span className="text-sm">{days ? `🔥 ${days}` : ""}</span>
            </div>
            <DayBars days={week} goalMinutes={goal} height={22} />
          </div>
        </Link>
      )}

      {data && (
        <PracticeFeedback sessions={sessions} today={today} goal={goal} />
      )}

      {!running && note && (
        <p className="rounded-2xl bg-amber-50 px-3 py-2.5 text-[14px] ring-1 ring-amber-200">
          📝 <b>מהפעם הקודמת</b>
          {note.title ? ` (${note.title})` : ""}: {note.note}
        </p>
      )}
      {!running && idea && (
        <Link
          href={`/practice?${idea.target.kind}=${idea.target.id}`}
          className="flex items-center gap-3 rounded-2xl bg-accent-soft px-3 py-2.5 active:opacity-80"
        >
          <span className="text-xl">💡</span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-semibold">
              {idea.target.title}
              {idea.target.subtitle ? <span className="font-normal text-muted"> · {idea.target.subtitle}</span> : null}
            </div>
            <div className="truncate text-xs text-muted">{idea.reason}</div>
          </div>
          <span className="text-sm text-accent">לתרגל ▶</span>
        </Link>
      )}
    </section>
  );
}
