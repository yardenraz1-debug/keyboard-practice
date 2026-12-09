"use client";

// Scales and modes: the app names one ("F# מינור הרמוני", "D מיקסולידי") and she presses its notes on the
// keyboard, in any octave. A wrong answer marks the wrong keys, names the missing notes and plays the scale.

import { useMemo, useState } from "react";
import { DrillShell, type DrillResult } from "@/components/practice/DrillShell";
import { PianoKeys, type KeyMark } from "@/components/tools/PianoKeys";
import { btn } from "@/components/ui";
import { playNote, playSequence } from "@/lib/client/tones";
import { checkScale, DRILL_TITLES, SCALE_LEVELS, scaleItems, scaleRun, scaleTitle, type ScaleCheck, type ScaleItem } from "@/lib/drills";
import { formula } from "@/lib/jam/modes";

const LOW = 48;
const HIGH = 76;
const GOOD = "#2e9d5b";
const BAD = "#d64545";

function ScaleQuestion({ item, done, onDone }: { item: ScaleItem; done: DrillResult | null; onDone: (r: DrillResult) => void }) {
  const [pressed, setPressed] = useState<number[]>([]);
  const [check, setCheck] = useState<ScaleCheck | null>(null);
  const t = scaleTitle(item.def);

  function tap(midi: number) {
    if (done) return;
    void playNote(midi, 0.6);
    setPressed((p) => (p.includes(midi) ? p.filter((x) => x !== midi) : [...p, midi]));
  }

  function submit() {
    const c = checkScale(item, pressed);
    setCheck(c);
    onDone({ score: c.ok ? 1 : 0, max: 1 });
    void playSequence(c.ok ? [...pressed].sort((a, b) => a - b) : scaleRun(item), 0.3);
  }

  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    for (const p of pressed) m.set(p, check ? { color: check.wrong.includes(p) ? BAD : GOOD } : { hand: "right" });
    return m;
  }, [pressed, check]);

  const right = useMemo(() => {
    const m = new Map<number, KeyMark>();
    scaleRun(item).forEach((p, i) => m.set(p, { color: GOOD, label: item.names[i % item.names.length] }));
    return m;
  }, [item]);

  return (
    <>
      <section className="space-y-1 rounded-2xl bg-card p-5 text-center ring-1 ring-line">
        <div className="text-4xl font-bold">
          <span dir="ltr">{item.root}</span> {t.he}
        </div>
        <div className="text-sm text-muted" dir="ltr">
          {item.root} {t.en}
        </div>
        <div className="text-sm text-muted">{item.pcs.length} צלילים · אפשר בכל אוקטבה</div>
      </section>
      <div className="rounded-2xl bg-card p-2 ring-1 ring-line">
        <PianoKeys from={LOW} to={HIGH} marks={marks} onKey={tap} />
      </div>
      {!done ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button className={btn.soft} disabled={!pressed.length} onClick={() => void playSequence([...pressed].sort((a, b) => a - b), 0.3)}>
              🔊 לשמוע
            </button>
            <button className={btn.soft} disabled={!pressed.length} onClick={() => setPressed([])}>
              ניקוי
            </button>
          </div>
          <button className={btn.primary + " w-full py-4 text-lg"} disabled={!pressed.length} onClick={submit}>
            בדיקה
          </button>
        </div>
      ) : check?.ok ? (
        <section className="space-y-1 rounded-2xl bg-good-soft p-3 text-center">
          <p className="text-lg font-semibold">✅ נכון!</p>
          <p className="text-sm" dir="ltr">
            {item.names.join(" ")}
          </p>
          <button className="rounded-full bg-white px-3 py-1.5 text-sm ring-1 ring-line" onClick={() => void playSequence([...pressed].sort((a, b) => a - b), 0.3)}>
            🔊 לשמוע מה שניגנת
          </button>
        </section>
      ) : (
        <section className="space-y-2 rounded-2xl bg-red-50 p-3 text-[15px] text-red-900">
          <p className="font-semibold">❌ לא בדיוק</p>
          {check && check.wrong.length > 0 && <p>קלידים שלא בסולם מסומנים באדום.</p>}
          {check && check.missing.length > 0 && <p>חסר: {check.missing.map((pc) => item.names[item.pcs.indexOf(pc)]).join(", ")}</p>}
          <p className="pt-1 font-semibold">
            <span dir="ltr">{item.root}</span> {t.he}: <span dir="ltr">{item.names.join(" ")}</span>
          </p>
          <p className="text-sm" dir="ltr">
            {formula(item.def).join(" ")}
          </p>
          <div className="rounded-xl bg-white p-1.5">
            <PianoKeys from={LOW} to={HIGH} marks={right} />
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button className="rounded-full bg-white px-3 py-1.5 text-sm ring-1 ring-line" onClick={() => void playSequence([...pressed].sort((a, b) => a - b), 0.3)}>
              🔊 מה שניגנת
            </button>
            <button className="rounded-full bg-white px-3 py-1.5 text-sm ring-1 ring-line" onClick={() => void playSequence(scaleRun(item), 0.3)}>
              🔊 הסולם הנכון
            </button>
          </div>
        </section>
      )}
    </>
  );
}

export default function ScaleDrillPage() {
  return (
    <DrillShell<ScaleItem>
      title="🎶 סולמות ומודוסים"
      sessionTitle={DRILL_TITLES.scales}
      levelKey="kp:scale-drill-level"
      levels={SCALE_LEVELS}
      intro={
        <div className="space-y-3 text-[15px] text-muted">
          <p>מופיע שם של סולם או מודוס, ולוחצים על כל הצלילים שלו במקלדת (באיזו אוקטבה שרוצים), ואז &quot;בדיקה&quot;.</p>
          <div className="space-y-1 rounded-2xl bg-card p-4 text-foreground ring-1 ring-line">
            <div className="font-semibold">תזכורת קטנה (ביחס למז&apos;ור)</div>
            <div>מינור טבעי: b3 b6 b7 · הרמוני: b3 b6 · מלודי: b3</div>
            <div>דורי: b3 b7 · פריגי: b2 b3 b6 b7 · לידי: #4</div>
            <div>מיקסולידי: b7 · לוקרי: b2 b3 b5 b6 b7</div>
            <div>עוד על כל מודוס: בכלים, &quot;סולמות ומודוסים&quot;</div>
          </div>
        </div>
      }
      makeItems={scaleItems}
      question={(item, done, onDone) => <ScaleQuestion item={item} done={done} onDone={onDone} />}
      row={(it) => (
        <span>
          <b dir="ltr">{it.root}</b> {scaleTitle(it.def).he}
        </span>
      )}
      play={(it) => void playSequence(scaleRun(it), 0.3)}
    />
  );
}
