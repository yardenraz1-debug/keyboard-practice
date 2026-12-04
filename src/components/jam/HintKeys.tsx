"use client";

// A keyboard that shows which notes fit the chord: guide tones and the root strong, other chord tones
// lighter, colour notes in the second colour, notes to lean on less with a dot, and the note she is singing
// (from the microphone) as a ring. Keys outside her vocal range are dimmed.

import type { Role } from "@/lib/jam/hints";

const BLACK = new Set([1, 3, 6, 8, 10]);
const isBlack = (p: number) => BLACK.has(((p % 12) + 12) % 12);

const FILL: Record<Role, string> = {
  root: "var(--accent)",
  guide: "var(--accent)",
  chord: "color-mix(in srgb, var(--accent) 55%, white)",
  color: "color-mix(in srgb, var(--accent-2) 45%, white)",
  avoid: "",
  out: "",
};

export function HintKeys({
  from,
  to,
  roles,
  labels,
  voice = null,
  range = null,
  marks,
  special,
}: {
  from: number;
  to: number;
  /** Role of each pitch class (0-11). */
  roles: Map<number, Role>;
  /** Text on keys, by pitch class. */
  labels?: Map<number, string>;
  /** The note she sings now (MIDI with cents). */
  voice?: number | null;
  /** Her comfortable range: keys outside it are dimmed. */
  range?: [number, number] | null;
  /** Extra marks (e.g. the range ends), by MIDI note. */
  marks?: Map<number, string>;
  /** Pitch classes that give the mode its colour: outlined. */
  special?: Set<number>;
}) {
  const W = 22;
  const H = 96;
  const whites: number[] = [];
  for (let p = from; p <= to; p++) if (!isBlack(p)) whites.push(p);
  const xOf = (p: number) => whites.indexOf(p) * W;
  const width = whites.length * W;
  const blacks = Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((p) => isBlack(p) && whites.includes(p - 1));
  const sung = voice === null ? null : Math.round(voice);
  const pc = (p: number) => ((p % 12) + 12) % 12;
  const dim = (p: number) => !!range && (p < range[0] || p > range[1]);

  const key = (p: number, black: boolean) => {
    const role = roles.get(pc(p));
    const fill = role && FILL[role] ? FILL[role] : black ? "var(--key-black)" : "#fff";
    const x = black ? xOf(p - 1) + W * 0.66 : xOf(p) + 0.5;
    const w = black ? W * 0.68 : W - 1;
    const h = black ? H * 0.6 : H - 1;
    return (
      <g key={p} opacity={dim(p) ? 0.35 : 1}>
        <rect x={x} y={black ? 0 : 0.5} width={w} height={h} rx={black ? 2 : 3} fill={fill} stroke="var(--key-line)" strokeWidth={black ? (role && FILL[role] ? 1 : 0) : 0.8} />
        {special?.has(pc(p)) && role && role !== "out" && (
          <rect x={x + 1.5} y={black ? 1.5 : 2} width={w - 3} height={h - 3.5} rx={black ? 1.5 : 2.5} fill="none" stroke="var(--accent-2)" strokeWidth={2.2} strokeDasharray="3 2" />
        )}
        {role === "avoid" && <circle cx={x + w / 2} cy={black ? h - 9 : h - 10} r={3} fill="#d97706" />}
        {labels?.get(pc(p)) && role && FILL[role] && (
          <text x={x + w / 2} y={black ? h - 6 : h - 7} textAnchor="middle" fontSize={(black ? 7.5 : 8.5) - (labels.get(pc(p))!.length > 2 ? 1.5 : 0)} fontWeight={700} fill={role === "root" || role === "guide" ? "var(--on-accent)" : "var(--key-black)"}>
            {labels.get(pc(p))}
          </text>
        )}
        {marks?.get(p) && (
          <text x={x + w / 2} y={black ? h - 6 : h - 7} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="var(--accent)">
            {marks.get(p)}
          </text>
        )}
        {sung === p && (
          <circle
            cx={x + w / 2}
            cy={black ? h * 0.38 : h * 0.55}
            r={7}
            fill="none"
            strokeWidth={3}
            stroke={roles.size === 0 ? "var(--accent)" : role === "root" || role === "guide" || role === "chord" ? "var(--good)" : role === "color" ? "var(--accent-2)" : "#dc2626"}
          />
        )}
      </g>
    );
  };

  return (
    <svg viewBox={`0 0 ${width} ${H + 12}`} className="block h-auto w-full select-none" direction="ltr" role="img" aria-label="מקלדת עם הצלילים המתאימים">
      {whites.map((p) => key(p, false))}
      {blacks.map((p) => key(p, true))}
      {whites
        .filter((p) => pc(p) === 0)
        .map((p) => (
          <text key={`c${p}`} x={xOf(p) + W / 2} y={H + 10} textAnchor="middle" fontSize={8} fill="var(--muted)">
            C{Math.floor(p / 12) - 1}
          </text>
        ))}
    </svg>
  );
}
