"use client";

// Reading the bass (F) clef: three notes on the staff, she names each (the current one is highlighted).
// Each answer plays the note, so the name, the place on the staff and the sound go together.

import { useState } from "react";
import { BassStaff } from "@/components/practice/BassStaff";
import { DrillShell, type DrillResult } from "@/components/practice/DrillShell";
import { playNote, playSequence } from "@/lib/client/tones";
import type { DrillLevel } from "@/lib/chordDrill";
import { CLEF_LEVELS, clefItems, clefRight, DRILL_TITLES, noteMidi, noteName, SOLFEGE, type StaffNote } from "@/lib/drills";

const GOOD = "#2e9d5b";
const BAD = "#d64545";
const he = (name: string) => SOLFEGE[name[0]] + name.slice(1).replace("#", "♯").replace("b", "♭");

function ClefQuestion({ notes, done, onDone, level }: { notes: StaffNote[]; done: DrillResult | null; onDone: (r: DrillResult) => void; level: DrillLevel }) {
  const [answers, setAnswers] = useState<string[]>([]);
  const [acc, setAcc] = useState<"" | "#" | "b">("");
  const current = answers.length;

  function answer(letter: string) {
    if (done || current >= notes.length) return;
    const a = letter + acc;
    const next = [...answers, a];
    setAnswers(next);
    setAcc("");
    void playNote(noteMidi(notes[current]), 0.8);
    if (next.length === notes.length) onDone({ score: next.filter((x, i) => clefRight(notes[i], x)).length, max: notes.length });
  }

  return (
    <>
      <section className="rounded-2xl bg-card p-3 ring-1 ring-line">
        <BassStaff
          notes={notes}
          active={done ? undefined : current}
          colors={answers.map((a, i) => (clefRight(notes[i], a) ? GOOD : BAD))}
          labels={answers.map((a, i) => (clefRight(notes[i], a) ? he(a) : `${he(noteName(notes[i]))}`))}
        />
        <p className="text-center text-sm text-muted">{done ? "" : `איך קוראים לתו ${current + 1}?`}</p>
      </section>
      {!done && (
        <div className="space-y-2">
          {level === 3 && (
            <div className="grid grid-cols-2 gap-2">
              {(["#", "b"] as const).map((x) => (
                <button key={x} onClick={() => setAcc(acc === x ? "" : x)} className={`rounded-2xl py-2.5 text-lg font-bold ring-1 transition ${acc === x ? "bg-accent text-on-accent ring-accent" : "bg-card ring-line"}`}>
                  {x === "#" ? "♯ דיאז" : "♭ במול"}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-4 gap-2">
            {["C", "D", "E", "F", "G", "A", "B"].map((l) => (
              <button key={l} onClick={() => answer(l)} className="rounded-2xl bg-card py-3 ring-1 ring-line active:bg-accent-soft">
                <div className="text-lg font-bold">{he(l + acc)}</div>
                <div className="text-xs text-muted" dir="ltr">
                  {l + acc}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
      {done && (
        <section className={`space-y-2 rounded-2xl p-4 text-center ${done.score === done.max ? "bg-good-soft" : "bg-red-50 text-red-900"}`}>
          <p className="text-lg font-semibold">{done.score === done.max ? "✅ כל התווים נכונים!" : `${done.score} מתוך ${done.max} נכונים`}</p>
          {done.score < done.max && <p className="text-sm">מתחת לכל תו כתוב השם הנכון.</p>}
          <button className="rounded-full bg-white px-3 py-1.5 text-sm ring-1 ring-line" onClick={() => void playSequence(notes.map(noteMidi), 0.5)}>
            🔊 לשמוע את שלושתם
          </button>
        </section>
      )}
    </>
  );
}

export default function ClefDrillPage() {
  return (
    <DrillShell<StaffNote[]>
      title="🎼 קריאה במפתח פה"
      sessionTitle={DRILL_TITLES.clef}
      levelKey="kp:clef-drill-level"
      levels={CLEF_LEVELS}
      intro={
        <div className="space-y-3 text-[15px] text-muted">
          <p>בכל שאלה שלושה תווים במפתח פה (מפתח הבס, של יד שמאל). קוראים אותם אחד אחד, והתו הנוכחי מסומן.</p>
          <div className="space-y-1 rounded-2xl bg-card p-4 text-foreground ring-1 ring-line">
            <div className="font-semibold">תזכורת קטנה</div>
            <div>שתי הנקודות של המפתח עוטפות את הקו של פה</div>
            <div>הקווים מלמטה: סול, סי, רה, פה, לה</div>
            <div>הרווחים מלמטה: לה, דו, מי, סול</div>
            <div>הקו הנוסף מעל החמשה: דו האמצעי</div>
          </div>
        </div>
      }
      makeItems={clefItems}
      question={(notes, done, onDone, level) => <ClefQuestion notes={notes} done={done} onDone={onDone} level={level} />}
      row={(notes) => <span className="font-semibold">{notes.map((n) => he(noteName(n))).join(" · ")}</span>}
      play={(notes) => void playSequence(notes.map(noteMidi), 0.5)}
    />
  );
}
