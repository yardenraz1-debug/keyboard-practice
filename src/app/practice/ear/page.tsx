"use client";

// Hearing chords: the app plays a chord (any root, any inversion) and she picks its kind. A wrong guess can
// be heard next to the right one, on the same root.

import { useEffect, useState } from "react";
import { DrillShell, type DrillResult } from "@/components/practice/DrillShell";
import { btn } from "@/components/ui";
import { playChord, playNote } from "@/lib/client/tones";
import { INVERSION_HE } from "@/lib/chordDrill";
import { DRILL_TITLES, EAR_LEVELS, earGuess, earItems, kindName, type EarItem } from "@/lib/drills";

const suffixOf = (it: EarItem) => it.chord.symbol.slice(it.chord.root.length);

function EarQuestion({ item, done, onDone }: { item: EarItem; done: DrillResult | null; onDone: (r: DrillResult) => void }) {
  const [guess, setGuess] = useState<string | null>(null);
  // Note by note: the next press plays the next note of the chord, from the bottom (then starts over).
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => void playChord(item.notes, "together"), 250);
    return () => clearTimeout(t);
  }, [item]);
  const right = suffixOf(item);

  function pick(k: string) {
    if (done) return;
    setGuess(k);
    onDone({ score: k === right ? 1 : 0, max: 1 });
  }

  return (
    <>
      <section className="space-y-3 rounded-2xl bg-card p-5 text-center ring-1 ring-line">
        <div className="text-5xl">👂</div>
        <div className="text-lg font-semibold">איזה אקורד זה?</div>
        <div className="grid grid-cols-2 gap-2">
          <button className={btn.soft} onClick={() => void playChord(item.notes, "together")}>
            🔊 עוד פעם
          </button>
          <button className={btn.soft} onClick={() => void playChord(item.notes, "arpeggio")}>
            🎵 צליל אחר צליל
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            className={btn.soft + " flex-1"}
            onClick={() => {
              void playNote(item.notes[step % item.notes.length], 1.4);
              setStep((s) => (s + 1) % item.notes.length);
            }}
          >
            ⏭ הבא: צליל {(step % item.notes.length) + 1} מתוך {item.notes.length}
          </button>
          {step > 0 && (
            <button className="rounded-full px-3 py-2 text-sm text-muted ring-1 ring-line" onClick={() => setStep(0)}>
              ↺ מההתחלה
            </button>
          )}
        </div>
      </section>
      <div className={`grid gap-2 ${item.kinds.length > 6 ? "grid-cols-3" : "grid-cols-2"}`}>
        {item.kinds.map((k) => {
          // The card look only while she chooses: with it, the glass style would cover the green and red.
          const state = !done
            ? "bg-card ring-line active:bg-accent-soft"
            : k === right
              ? "bg-good text-on-good ring-good"
              : k === guess
                ? "bg-red-500 text-white ring-red-500"
                : "bg-card ring-line opacity-50";
          return (
            <button key={k} disabled={!!done} onClick={() => pick(k)} className={`rounded-2xl px-2 py-3 text-[15px] font-semibold ring-1 transition ${state}`} dir="auto">
              {kindName(k)}
            </button>
          );
        })}
      </div>
      {done && (
        <section className={`space-y-2 rounded-2xl p-4 text-center ${guess === right ? "bg-good-soft" : "bg-red-50 text-red-900"}`}>
          <p className="text-lg font-semibold">
            {guess === right ? "✅ נכון! " : "❌ "}זה היה <span dir="ltr">{item.chord.symbol}</span>
            <span className="block text-sm font-normal">{INVERSION_HE[item.chord.inversion]}</span>
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <button className="rounded-full bg-white px-3 py-1.5 text-sm ring-1 ring-line" onClick={() => void playChord(item.notes, "together")}>
              🔊 <span dir="ltr">{item.chord.symbol}</span>
            </button>
            {guess && guess !== right && (
              <button className="rounded-full bg-white px-3 py-1.5 text-sm ring-1 ring-line" onClick={() => void playChord(earGuess(item, guess), "together")}>
                🔊 מה שבחרת: <span dir="ltr">{item.chord.root + guess}</span>
              </button>
            )}
          </div>
        </section>
      )}
    </>
  );
}

export default function EarDrillPage() {
  return (
    <DrillShell<EarItem>
      title="👂 זיהוי אקורדים בשמיעה"
      sessionTitle={DRILL_TITLES.ear}
      levelKey="kp:ear-drill-level"
      levels={EAR_LEVELS}
      intro={
        <div className="space-y-2 text-[15px] text-muted">
          <p>האפליקציה מנגנת אקורד, ומזהים רק את הסוג שלו: מז&apos;ור, מינור, sus4, maj7... הצליל הנמוך והטון לא משנים.</p>
          <p>אפשר לשמוע שוב כמה שרוצים, גם צליל אחר צליל. אחרי טעות אפשר לשמוע את מה שבחרת ליד הנכון.</p>
          <p>כדאי עם אוזניות או רמקול טוב.</p>
        </div>
      }
      makeItems={earItems}
      question={(item, done, onDone) => <EarQuestion item={item} done={done} onDone={onDone} />}
      row={(it) => (
        <span>
          <b dir="ltr">{it.chord.symbol}</b> <span className="text-sm text-muted">{kindName(suffixOf(it))}</span>
        </span>
      )}
      play={(it) => void playChord(it.notes, "together")}
    />
  );
}
