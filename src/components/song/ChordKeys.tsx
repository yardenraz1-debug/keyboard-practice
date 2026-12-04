"use client";

// A small keyboard showing which keys make a chord: right hand purple, the bass note (left hand) teal.

import { chordKeys } from "@/lib/chords";

const BLACK = new Set([1, 3, 6, 8, 10]);
const isBlack = (p: number) => BLACK.has(((p % 12) + 12) % 12);

/** fit: scale down to the available width (the big view); otherwise a fixed size. */
export function ChordKeys({ chord, bass = true, height = 56, className = "", fit = false }: { chord: string; bass?: boolean; height?: number; className?: string; fit?: boolean }) {
  const keys = chordKeys(chord);
  if (!keys) return null;
  const notes = bass ? [...keys.left, ...keys.right] : keys.right;
  let lo = Math.min(...notes);
  let hi = Math.max(...notes);
  lo = Math.floor(lo / 12) * 12; // from a C
  hi = Math.max(lo + 11, Math.ceil((hi + 1) / 12) * 12 - 1); // to a B
  const whites: number[] = [];
  for (let p = lo; p <= hi; p++) if (!isBlack(p)) whites.push(p);
  const W = Math.round(height * 0.25);
  const width = whites.length * W;
  const right = new Set(keys.right);
  const left = new Set(bass ? keys.left : []);
  const fill = (p: number, black: boolean) => (right.has(p) ? "var(--hand-right)" : left.has(p) ? "var(--hand-left)" : black ? "var(--key-black)" : "#fff");
  const xOf = (p: number) => whites.indexOf(p) * W;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={fit ? undefined : width}
      height={fit ? undefined : height}
      className={fit ? `h-auto w-full ${className}` : className}
      style={fit ? { maxWidth: width } : undefined}
      aria-label={chord}
    >
      {whites.map((p) => (
        <rect key={p} x={xOf(p) + 0.5} y={0.5} width={W - 1} height={height - 1} rx={2} fill={fill(p, false)} stroke="var(--key-line)" strokeWidth={0.8} />
      ))}
      {Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)
        .filter(isBlack)
        .map((p) => (
          <rect key={p} x={xOf(p - 1) + W * 0.66} y={0} width={W * 0.68} height={height * 0.6} rx={1.5} fill={fill(p, true)} />
        ))}
    </svg>
  );
}
