"use client";

// Small practice visuals: today's ring (minutes out of the goal) and bars for the last days.

import { minutesText } from "@/lib/practiceStats";

export function ProgressRing({ seconds, goalMinutes, size = 88 }: { seconds: number; goalMinutes: number; size?: number }) {
  const frac = Math.min(1, seconds / 60 / goalMinutes);
  const r = 40;
  const c = 2 * Math.PI * r;
  const done = frac >= 1;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className="shrink-0" aria-label={`${minutesText(seconds)} מתוך ${goalMinutes} דקות`}>
      <circle cx={50} cy={50} r={r} fill="none" stroke="var(--accent-soft)" strokeWidth={11} />
      <circle
        cx={50}
        cy={50}
        r={r}
        fill="none"
        stroke={done ? "var(--good)" : "var(--accent)"}
        strokeWidth={11}
        strokeLinecap="round"
        strokeDasharray={`${c * frac} ${c}`}
        transform="rotate(-90 50 50)"
        style={{ transition: "stroke-dasharray 0.6s" }}
      />
      <text x={50} y={done ? 56 : 50} textAnchor="middle" fontSize={done ? 26 : 22} fontWeight={800} fill={done ? "var(--good)" : "var(--foreground)"}>
        {done ? "✓" : Math.floor(seconds / 60)}
      </text>
      {!done && (
        <text x={50} y={67} textAnchor="middle" fontSize={11} fill="var(--muted)">
          / {goalMinutes}
        </text>
      )}
    </svg>
  );
}

export function DayBars({ days, goalMinutes, height = 56 }: { days: { key: string; label: string; seconds: number; today: boolean }[]; goalMinutes: number; height?: number }) {
  const max = Math.max(goalMinutes * 60, ...days.map((d) => d.seconds));
  return (
    <div className="flex items-end gap-1.5" dir="ltr" style={{ height: height + 16 }}>
      {days.map((d) => (
        <div key={d.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-0.5" title={minutesText(d.seconds)}>
          <div
            className={`w-full rounded-t-md ${d.seconds >= goalMinutes * 60 ? "bg-good" : d.seconds ? "bg-accent/70" : "bg-accent-soft"}`}
            style={{ height: Math.max(4, (d.seconds / max) * height) }}
          />
          <span className={`text-[10px] ${d.today ? "font-bold text-accent" : "text-muted"}`}>{d.label}</span>
        </div>
      ))}
    </div>
  );
}

/** A tiny line of tempos over time, with the goal as a dashed line. */
export function Spark({ values, goal }: { values: number[]; goal?: number | null }) {
  const w = 300;
  const h = 40;
  const lo = Math.min(...values, goal ?? Infinity) - 4;
  const hi = Math.max(...values, goal ?? -Infinity) + 4;
  const x = (i: number) => (values.length === 1 ? w / 2 : (i / (values.length - 1)) * (w - 8) + 4);
  const y = (v: number) => h - 4 - ((v - lo) / (hi - lo || 1)) * (h - 8);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="block h-10 w-full" preserveAspectRatio="none" direction="ltr">
      {goal ? <line x1={0} x2={w} y1={y(goal)} y2={y(goal)} stroke="var(--good)" strokeDasharray="4 4" strokeWidth={1.5} /> : null}
      <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {values.map((v, i) => (
        <circle key={i} cx={x(i)} cy={y(v)} r={3} fill="var(--accent)" />
      ))}
    </svg>
  );
}
