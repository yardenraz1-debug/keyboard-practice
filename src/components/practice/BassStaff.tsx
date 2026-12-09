"use client";

// A bass (F) clef staff with a few notes on it, for the reading drill. Drawn in music-font units
// (a staff space = 250): lines at y 0..1000, D3 on the middle line, ledger lines above and below.

import { FLAT, F_CLEF, NATURAL, NOTEHEAD, SHARP } from "./glyphs";
import { diatonic, type StaffNote } from "@/lib/drills";

const S = 250;
const yOf = (n: StaffNote) => 2 * S - (diatonic(n) - 22) * (S / 2);

export function BassStaff({ notes, colors = [], labels = [], active }: { notes: StaffNote[]; colors?: (string | undefined)[]; labels?: (string | undefined)[]; active?: number }) {
  const left = 1000;
  const gap = 800;
  const width = left + notes.length * gap + 200;
  const ink = "var(--foreground)";
  return (
    <svg viewBox={`0 -800 ${width} 3000`} className="w-full" role="img" aria-label="חמשה במפתח פה">
      {[0, 1, 2, 3, 4].map((i) => (
        <line key={i} x1={40} x2={width - 40} y1={i * S} y2={i * S} stroke={ink} strokeWidth={28} />
      ))}
      <path transform={`translate(110,${S}) scale(1,-1)`} d={F_CLEF} fill={ink} />
      {notes.map((n, i) => {
        const x = left + i * gap + 200;
        const y = yOf(n);
        const color = colors[i] ?? (active === i ? "var(--accent)" : ink);
        const ledgers: number[] = [];
        for (let ly = 5 * S; ly <= y + 1; ly += S) ledgers.push(ly);
        for (let ly = -S; ly >= y - 1; ly -= S) ledgers.push(ly);
        const acc = n.alter > 0 ? SHARP : n.alter < 0 ? FLAT : null;
        return (
          <g key={i}>
            {active === i && <rect x={x - 380} y={-760} width={760 + 296} height={2880} rx={120} fill="var(--accent-soft)" opacity={0.7} />}
            {ledgers.map((ly) => (
              <line key={ly} x1={x - 90} x2={x + 386} y1={ly} y2={ly} stroke={color} strokeWidth={40} />
            ))}
            {acc && <path transform={`translate(${x - 300},${y}) scale(1,-1)`} d={acc} fill={color} />}
            <path transform={`translate(${x},${y}) scale(1,-1)`} d={NOTEHEAD} fill={color} />
            {labels[i] && (
              <text x={x + 148} y={2050} textAnchor="middle" fontSize={300} fontWeight={700} fill={color}>
                {labels[i]}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export { NATURAL };
