"use client";

// Choose bars to repeat: from/to bar numbers, or one of the piece's sections ("תיבות 9-16").

import { useState } from "react";
import { Sheet } from "../Sheet";
import { btn, field } from "../ui";
import { barRange, sectionBars, type ScoreModel } from "@/lib/score/model";
import type { Section } from "@/lib/practice";

export interface LoopChoice {
  from: number;
  to: number;
  label: string;
}

export function LoopSheet({
  model,
  sections,
  current,
  onPick,
  onClose,
}: {
  model: ScoreModel;
  sections: Section[];
  current: LoopChoice | null;
  onPick: (c: LoopChoice | null) => void;
  onClose: () => void;
}) {
  const bars = model.measures.map((m) => m.n);
  const first = bars.length ? Math.min(...bars) : 1;
  const last = bars.length ? Math.max(...bars) : 1;
  const [from, setFrom] = useState(String(current?.from ?? first));
  const [to, setTo] = useState(String(current?.to ?? Math.min(last, first + 3)));
  const valid = barRange(model, Number(from), Number(to)) !== null;
  const withBars = sections.map((s) => ({ s, bars: sectionBars(s.name) })).filter((x) => x.bars && barRange(model, x.bars[0], x.bars[1]));

  return (
    <Sheet title="🔁 חזרה על תיבות" onClose={onClose}>
      <div className="space-y-5">
        {withBars.length > 0 && (
          <div className="space-y-2">
            <div className="font-semibold">הקטעים של היצירה</div>
            <div className="flex flex-wrap gap-2">
              {withBars.map(({ s, bars: b }) => (
                <button
                  key={s.id}
                  className={`rounded-full px-3 py-2 text-[15px] ${current?.label === s.name ? "bg-accent text-on-accent" : "bg-accent-soft"}`}
                  onClick={() => onPick({ from: b![0], to: b![1], label: s.name })}
                >
                  {s.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="space-y-2">
          <div className="font-semibold">
            תיבות לבחירה <span className="font-normal text-muted">({first}-{last})</span>
          </div>
          <div className="flex items-center gap-2">
            <span>מתיבה</span>
            <input className={field + " w-20 text-center"} inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value.replace(/\D/g, ""))} />
            <span>עד</span>
            <input className={field + " w-20 text-center"} inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value.replace(/\D/g, ""))} />
          </div>
          {!valid && from && to && <p className="text-sm text-red-700">התיבות האלה לא נמצאו ביצירה</p>}
        </div>
        <button className={btn.primary + " w-full"} disabled={!valid} onClick={() => onPick({ from: Number(from), to: Number(to), label: `תיבות ${from}-${to}` })}>
          חזרה על התיבות
        </button>
        {current && (
          <button className={btn.ghost + " w-full"} onClick={() => onPick(null)}>
            ביטול החזרה (כל היצירה)
          </button>
        )}
      </div>
    </Sheet>
  );
}
