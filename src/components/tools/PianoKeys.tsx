"use client";

// A keyboard for the chord tools: tap keys (the analyzer), or show a chord with finger numbers (the builder).
// Right hand purple, left hand teal, like the chord shapes in songs.

const BLACK = new Set([1, 3, 6, 8, 10]);
const isBlack = (p: number) => BLACK.has(((p % 12) + 12) % 12);
export const HAND_COLOR = { right: "var(--hand-right)", left: "var(--hand-left)" } as const;

export interface KeyMark {
  hand?: "right" | "left";
  finger?: number;
  /** Shown on the key (a note name). */
  label?: string;
  /** A color of its own instead of the hand's (right/wrong in the chord quiz). */
  color?: string;
}

export function PianoKeys({
  from,
  to,
  marks,
  onKey,
  cLabels = true,
  className = "",
  maxHeight,
}: {
  /** Lowest key (MIDI). */
  from: number;
  /** Highest key (MIDI). */
  to: number;
  marks: Map<number, KeyMark>;
  onKey?: (midi: number) => void;
  /** Write C3, C4... on the C keys. */
  cLabels?: boolean;
  className?: string;
  maxHeight?: number;
}) {
  const W = 24;
  const H = 108;
  const whites: number[] = [];
  for (let p = from; p <= to; p++) if (!isBlack(p)) whites.push(p);
  const xOf = (p: number) => whites.indexOf(p) * W;
  const width = whites.length * W;
  const blacks = Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((p) => isBlack(p) && whites.includes(p - 1));
  const interactive = !!onKey;

  const press = (p: number) => (e: React.PointerEvent) => {
    if (!onKey) return;
    e.preventDefault();
    onKey(p);
  };

  const mark = (p: number, black: boolean) => {
    const m = marks.get(p);
    if (!m) return null;
    const cx = black ? xOf(p - 1) + W * 0.66 + W * 0.34 : xOf(p) + W / 2;
    const cy = black ? H * 0.62 - 12 : H - 14;
    const color = m.color ?? (m.hand ? HAND_COLOR[m.hand] : HAND_COLOR.right);
    return (
      <g key={`m${p}`} pointerEvents="none">
        {m.finger !== undefined && (
          <>
            <circle cx={cx} cy={cy} r={8.5} fill="#fff" stroke={color} strokeWidth={2} />
            <text x={cx} y={cy + 4.2} textAnchor="middle" fontSize={12} fontWeight={700} fill={color}>
              {m.finger}
            </text>
          </>
        )}
        {m.label && (
          <text x={cx} y={m.finger !== undefined ? cy - 13 : cy + 4} textAnchor="middle" fontSize={m.label.length > 2 ? 8.5 : 10} fontWeight={700} fill={m.finger !== undefined ? (black ? "#fff" : "var(--key-black)") : "var(--on-accent)"}>
            {m.label}
          </text>
        )}
      </g>
    );
  };

  const fill = (p: number, black: boolean) => {
    const m = marks.get(p);
    if (!m) return black ? "var(--key-black)" : "#fff";
    const c = m.color ?? (m.hand ? HAND_COLOR[m.hand] : HAND_COLOR.right);
    return m.finger !== undefined ? (black ? c : `color-mix(in srgb, ${c} 25%, white)`) : c;
  };

  return (
    <svg
      viewBox={`0 0 ${width} ${H + (cLabels ? 12 : 0)}`}
      className={`block h-auto w-full select-none ${interactive ? "touch-manipulation" : ""} ${className}`}
      style={maxHeight ? { maxHeight } : undefined}
      role={interactive ? "group" : "img"}
      aria-label="מקלדת"
      direction="ltr"
    >
      {whites.map((p) => (
        <rect
          key={p}
          x={xOf(p) + 0.5}
          y={0.5}
          width={W - 1}
          height={H - 1}
          rx={3}
          fill={fill(p, false)}
          stroke="var(--key-line)"
          strokeWidth={0.8}
          onPointerDown={press(p)}
          style={interactive ? { cursor: "pointer" } : undefined}
        />
      ))}
      {whites.map((p) => mark(p, false))}
      {blacks.map((p) => (
        <rect
          key={p}
          x={xOf(p - 1) + W * 0.66}
          y={0}
          width={W * 0.68}
          height={H * 0.62}
          rx={2}
          fill={fill(p, true)}
          stroke={marks.has(p) ? "var(--key-black)" : "none"}
          strokeWidth={1}
          onPointerDown={press(p)}
          style={interactive ? { cursor: "pointer" } : undefined}
        />
      ))}
      {blacks.map((p) => mark(p, true))}
      {cLabels &&
        whites
          .filter((p) => p % 12 === 0)
          .map((p) => (
            <text key={`c${p}`} x={xOf(p) + W / 2} y={H + 10} textAnchor="middle" fontSize={8.5} fill="var(--muted)">
              C{Math.floor(p / 12) - 1}
            </text>
          ))}
    </svg>
  );
}
