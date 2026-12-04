"use client";

// The example solo, drawn as it plays: 4 bars of notes (higher notes higher), the one sounding now lit,
// with the note's name, and whose turn it is. In call and response it shows the phrase to echo.

import { useEffect, useState } from "react";
import type { JamBand, SoloView } from "@/lib/client/jam/band";
import { SOLO_INST_HE, type SoloInst, type SoloMode } from "@/lib/jam/solo";
import { midiName, solfege } from "@/lib/theory";

const noteHe = (m: number) => {
  const n = midiName(m, true).replace(/-?\d+$/, "");
  return solfege(n);
};

export function SoloStrip({ band, mode, inst, beatsPerBar }: { band: JamBand; mode: SoloMode; inst: SoloInst; beatsPerBar: number }) {
  const [view, setView] = useState<SoloView | null>(null);
  useEffect(() => {
    const t = setInterval(() => setView(band.soloView()), 50);
    return () => clearInterval(t);
  }, [band]);

  if (!view) return null;
  const W = 320;
  const H = 70;
  const notes = view.notes;
  const lo = notes.length ? Math.min(...notes.map((n) => n.midi)) - 2 : 60;
  const hi = notes.length ? Math.max(...notes.map((n) => n.midi)) + 2 : 72;
  const x = (b: number) => (b / view.beats) * W;
  const y = (m: number) => H - 6 - ((m - lo) / Math.max(1, hi - lo)) * (H - 12);
  const now = notes.find((n) => view.at >= n.beat && view.at < n.beat + Math.max(n.dur, 0.3));
  const yours = view.role === "you";
  const echo = mode === "call" && yours ? notes.filter((n) => n.beat < view.beats / 2) : [];

  return (
    <section className={`space-y-2 rounded-2xl p-3 ring-1 transition ${yours ? "bg-good-soft ring-good" : "bg-card ring-line"}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="font-display text-lg font-bold">{yours ? "🎤 תורך!" : `${inst === "piano" ? "🎹" : "🎷"} ${SOLO_INST_HE[inst]} מנגן`}</div>
        <div className="text-sm text-muted">
          {yours ? (mode === "call" ? "שירי בחזרה את המשפט" : "אלתרי, הלהקה איתך") : now ? `עכשיו: ${noteHe(now.midi)}` : "מקשיבים..."}
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" direction="ltr" aria-hidden>
        {Array.from({ length: Math.round(view.beats / beatsPerBar) + 1 }, (_, i) => (
          <line key={i} x1={x(i * beatsPerBar)} x2={x(i * beatsPerBar)} y1={0} y2={H} stroke="var(--line)" strokeWidth={i % 4 === 0 ? 1.5 : 1} />
        ))}
        {notes.map((n, i) => (
          <rect
            key={i}
            x={x(n.beat) + 0.5}
            y={y(n.midi) - 3.5}
            width={Math.max(3, x(n.dur) - 1)}
            height={7}
            rx={3.5}
            fill={n === now ? "var(--accent)" : "color-mix(in srgb, var(--accent) 45%, white)"}
          />
        ))}
        <line x1={x(view.at)} x2={x(view.at)} y1={0} y2={H} stroke="var(--foreground)" strokeWidth={1.5} opacity={0.6} />
      </svg>
      {echo.length > 0 && (
        <div className="text-center text-[15px]">
          {echo.map((n, i) => (
            <span key={i}>
              {i > 0 && <span className="text-muted"> · </span>}
              {noteHe(n.midi)}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
