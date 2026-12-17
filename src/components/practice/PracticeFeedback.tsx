import { dayKey, lastDays, type PracticeSession } from "@/lib/practiceStats";

export function PracticeFeedback({ sessions, today, goal }: {
  sessions: PracticeSession[];
  today: number;
  goal: number;
}) {
  const week = lastDays(sessions, 2);
  const yesterday = week[0];
  const missed = yesterday.seconds < goal * 60 &&
    (yesterday.seconds > 0 || sessions.some(s => dayKey(new Date(s.started_at)) < yesterday.key));
  const bonus = Math.min(3, Math.ceil(goal / 5));
  const remaining = Math.ceil((goal * 60 - today) / 60);
  const complete = remaining <= 0;
  const encouragement = complete
    ? missed && today >= (goal + bonus) * 60 ? "ניגנת גם את הבונוס! איזה יופי 🎶" : "הגעת ליעד של היום! כל הכבוד 🎶"
    : today ? remaining === 1 ? "נשארה דקה או פחות, את ממש שם!" : `עוד ${remaining} דקות ליעד של היום`
    : missed ? yesterday.seconds ? "אתמול ניגנת חלק מהזמן שתכננת" : "אתמול לא נרשם תרגול"
    : "התחילי בכמה תיבות שאת אוהבת";
  return (
    <div key={String(complete)} role="status" className="practice-feedback rounded-2xl bg-accent-soft px-4 py-3">
      <div className="font-semibold">{encouragement}</div>
      {missed && today < (goal + bonus) * 60 && (
        <div className="mt-1 text-sm">אם מתחשק לך, נסי להגיע היום ל-{goal + bonus} דקות כולל בונוס. היעד נשאר {goal} דקות.</div>
      )}
    </div>
  );
}
