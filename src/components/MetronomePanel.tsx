"use client";

// Metronome controls: tempo (+/-, slider, tap), beats per bar, subdivision, the beat lights, and the
// speed trainer. Used on its own (tools) and inside the practice screen.

import { useEffect, useState } from "react";
import { btn } from "./ui";
import { BPM_HIGH, BPM_LOW, tempoName, useMetronome } from "@/lib/client/metronome";

const SUBS: [number, string][] = [
  [1, "♩"],
  [2, "♫"],
  [3, "3"],
  [4, "♬"],
];
const SUB_HE: Record<number, string> = { 1: "רבעים", 2: "שמיניות", 3: "טריולות", 4: "שש-עשריות" };

export function MetronomePanel({ compact = false, goal }: { compact?: boolean; goal?: number | null }) {
  const m = useMetronome();
  const [beat, setBeat] = useState(-1);
  const [more, setMore] = useState(!compact);

  // Light the beat that is sounding now.
  useEffect(() => {
    if (!m.playing) return;
    let raf = 0;
    const loop = () => {
      setBeat(m.currentBeat());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      setBeat(-1);
    };
  }, [m, m.playing]);

  const name = tempoName(m.bpm);
  const step = (d: number) => m.setBpm(m.bpm + d);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-center gap-1.5" dir="ltr">
        {Array.from({ length: m.beats }, (_, i) => (
          <span
            key={i}
            className={`rounded-full transition-all duration-75 ${i === 0 ? "h-5 w-5" : "h-4 w-4"} ${beat === i ? (i === 0 ? "scale-125 bg-accent" : "scale-110 bg-accent/60") : "bg-accent-soft"}`}
          />
        ))}
      </div>

      <div className="flex items-center justify-center gap-2" dir="ltr">
        <button className={btn.soft + " h-12 w-12 px-0"} onClick={() => step(-5)} aria-label="פחות 5">
          −5
        </button>
        <button className={btn.ghost + " h-12 w-10 px-0"} onClick={() => step(-1)} aria-label="פחות 1">
          −
        </button>
        <div className="w-28 text-center">
          <div className="text-5xl font-bold tabular-nums leading-none text-accent">{m.bpm}</div>
          <div className="mt-1 text-xs text-muted">BPM · {name.it}</div>
          <div className="text-xs text-muted" dir="rtl">
            {name.he}
          </div>
        </div>
        <button className={btn.ghost + " h-12 w-10 px-0"} onClick={() => step(1)} aria-label="ועוד 1">
          +
        </button>
        <button className={btn.soft + " h-12 w-12 px-0"} onClick={() => step(5)} aria-label="ועוד 5">
          +5
        </button>
      </div>

      <input type="range" min={30} max={240} value={Math.min(240, Math.max(30, m.bpm))} onChange={(e) => m.setBpm(Number(e.target.value))} className="w-full accent-[var(--accent)]" dir="ltr" aria-label="טמפו" />

      <div className="flex gap-2">
        <button
          className={`inline-flex flex-1 items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-[17px] font-semibold shadow-sm transition active:scale-[0.98] ${m.playing ? "bg-red-600 text-white" : "bg-accent text-on-accent"}`}
          onClick={() => m.toggle()}
        >
          {m.playing ? "⏹ עצירה" : "▶ מטרונום"}
        </button>
        <button className={btn.ghost + " px-4"} onClick={() => m.tap()}>
          👆 טאפ
        </button>
        {goal ? (
          <button className={btn.ghost + " px-3 text-[15px]"} onClick={() => m.setBpm(goal)}>
            🎯 {goal}
          </button>
        ) : null}
      </div>

      {compact && (
        <button className="w-full text-center text-sm text-accent" onClick={() => setMore((v) => !v)}>
          {more ? "פחות הגדרות" : "משקל, חלוקה והגברה הדרגתית"}
        </button>
      )}

      {more && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="text-sm font-semibold">פעמות בתיבה</div>
            <div className="flex gap-1.5" dir="ltr">
              {[2, 3, 4, 5, 6].map((n) => (
                <button key={n} onClick={() => m.setBeats(n)} className={`flex-1 rounded-xl py-2 text-[15px] ring-1 ${m.beats === n ? "bg-accent text-on-accent ring-accent" : "bg-card ring-line"}`}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="text-sm font-semibold">חלוקה: {SUB_HE[m.sub]}</div>
            <div className="flex gap-1.5" dir="ltr">
              {SUBS.map(([n, label]) => (
                <button key={n} onClick={() => m.setSub(n)} className={`flex-1 rounded-xl py-2 text-lg ring-1 ${m.sub === n ? "bg-accent text-on-accent ring-accent" : "bg-card ring-line"}`} aria-label={SUB_HE[n]}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2 rounded-2xl bg-accent-soft p-3">
            <label className="flex items-center justify-between gap-2">
              <span className="font-semibold">🚀 הגברה הדרגתית</span>
              <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={m.trainer.on} onChange={(e) => m.setTrainer({ on: e.target.checked, target: Math.max(m.trainer.target, goal ?? m.bpm + 20) })} />
            </label>
            <p className="text-sm text-muted">מתחילים לאט, והמטרונום מאיץ לבד עד היעד. הדרך הכי טובה להגיע לטמפו בלי לאבד דיוק.</p>
            {m.trainer.on && (
              <div className="grid grid-cols-3 gap-2 text-center text-sm">
                <NumberBox label="להוסיף BPM" value={m.trainer.step} min={1} max={20} onChange={(v) => m.setTrainer({ step: v })} />
                <NumberBox label="כל כמה תיבות" value={m.trainer.everyBars} min={1} max={16} onChange={(v) => m.setTrainer({ everyBars: v })} />
                <NumberBox label="עד BPM" value={m.trainer.target} min={BPM_LOW} max={BPM_HIGH} onChange={(v) => m.setTrainer({ target: v })} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function NumberBox({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const step = max > 50 ? 5 : 1;
  return (
    <div className="space-y-1">
      <div className="text-xs text-muted">{label}</div>
      <div className="flex items-center justify-between rounded-xl bg-card px-1 py-1 ring-1 ring-line" dir="ltr">
        <button className="h-8 w-8 rounded-lg active:bg-accent-soft" onClick={() => onChange(Math.max(min, value - step))}>
          −
        </button>
        <span className="font-bold tabular-nums">{value}</span>
        <button className="h-8 w-8 rounded-lg active:bg-accent-soft" onClick={() => onChange(Math.min(max, value + step))}>
          +
        </button>
      </div>
    </div>
  );
}
