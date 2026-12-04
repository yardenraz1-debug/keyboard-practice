"use client";

// Finding her vocal range: sing the lowest and the highest note that feel comfortable (the microphone hears
// them), or pick a voice type, or adjust by half steps. Saved to her profile; each tune then suggests a key.

import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/Sheet";
import { btn } from "@/components/ui";
import { MicError, micSupported, PitchTracker } from "@/lib/client/jam/mic";
import { setVocalRange } from "@/lib/client/jam/profile";
import { VOICE_TYPES, voiceType } from "@/lib/jam/pitch";
import { midiName, solfege } from "@/lib/theory";
import { HintKeys } from "./HintKeys";

const name = (m: number) => {
  const n = midiName(Math.round(m), true);
  const letter = n.replace(/-?\d+$/, "");
  return `${solfege(letter)} (${n.replace("b", "♭")})`;
};

export function VocalRangeSheet({ low, high, onClose }: { low: number | null; high: number | null; onClose: () => void }) {
  const [lo, setLo] = useState(low ?? 55);
  const [hi, setHi] = useState(high ?? 74);
  const [heard, setHeard] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tracker = useRef<PitchTracker | null>(null);
  const [span, setSpan] = useState<{ min: number; max: number } | null>(null);

  useEffect(() => () => tracker.current?.stop(), []);

  const listen = async () => {
    if (listening) {
      tracker.current?.stop();
      setListening(false);
      return;
    }
    setError(null);
    const t = tracker.current ?? new PitchTracker();
    tracker.current = t;
    t.onHeard((h) => {
      setHeard(h.midi);
      const m = h.midi;
      if (m !== null) setSpan((s) => ({ min: Math.min(s?.min ?? m, m), max: Math.max(s?.max ?? m, m) }));
    });
    try {
      await t.start();
      setListening(true);
    } catch (e) {
      setError(e instanceof MicError ? e.message : "לא הצלחתי לפתוח את המיקרופון");
    }
  };

  const save = () => {
    setVocalRange(Math.min(lo, hi - 5), Math.max(hi, lo + 5));
    onClose();
  };

  const type = voiceType(lo, hi);
  return (
    <Sheet title="🎙️ הטווח שלי" onClose={onClose} tall>
      <div className="space-y-4 pt-1">
        <p className="text-sm text-muted">הטווח הנוח לשירה (לא הכי נמוך והכי גבוה שאפשר בכוח). כל שיר יציע סולם שמתאים לטווח הזה.</p>

        <div className="rounded-2xl bg-card p-3 ring-1 ring-line">
          <HintKeys from={Math.min(lo, 48) - (Math.min(lo, 48) % 12)} to={Math.max(hi, 83)} roles={new Map()} range={[lo, hi]} voice={listening ? heard : null} marks={new Map([[lo, "↓"], [hi, "↑"]])} />
          <div className="mt-2 text-center text-sm">
            {name(lo)} עד {name(hi)} · <span className="text-muted">בערך {type.he}</span>
          </div>
        </div>

        {micSupported() && (
          <div className="space-y-2 rounded-2xl bg-card p-3 ring-1 ring-line">
            <div className="font-medium">לשיר ולמדוד</div>
            <p className="text-sm text-muted">מפעילים את המיקרופון, שרים צליל נמוך ונוח ומחזיקים אותו, ולוחצים &quot;זה הנמוך שלי&quot;. אחר כך אותו דבר עם הגבוה.</p>
            <button onClick={listen} className={listening ? btn.primary + " w-full" : btn.soft + " w-full"}>
              🎙️ {listening ? "מקשיבה... (לעצור)" : "להפעיל מיקרופון"}
            </button>
            {listening && (
              <>
                <div className="py-1 text-center">
                  <div className="text-sm text-muted">הצליל שאת שרה</div>
                  <div className="font-display text-3xl font-bold">{heard === null ? "..." : name(heard)}</div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button className={btn.ghost} disabled={heard === null} onClick={() => heard !== null && setLo(Math.round(heard))}>
                    ↓ זה הנמוך שלי
                  </button>
                  <button className={btn.ghost} disabled={heard === null} onClick={() => heard !== null && setHi(Math.round(heard))}>
                    ↑ זה הגבוה שלי
                  </button>
                </div>
                {span && span.max - span.min >= 5 && (
                  <button
                    className="w-full text-sm text-accent underline"
                    onClick={() => {
                      setLo(Math.round(span.min));
                      setHi(Math.round(span.max));
                    }}
                  >
                    לקחת את כל מה ששמעתי: {name(span.min)} עד {name(span.max)}
                  </button>
                )}
              </>
            )}
            {error && <p className="text-sm text-red-700">{error}</p>}
          </div>
        )}

        <div className="space-y-2">
          <div className="font-medium">או לפי סוג קול</div>
          <div className="flex flex-wrap gap-2">
            {VOICE_TYPES.map((v) => (
              <button
                key={v.id}
                onClick={() => {
                  setLo(v.low);
                  setHi(v.high);
                }}
                className={`rounded-full px-3 py-2 text-[15px] ring-1 ${v.low === lo && v.high === hi ? "bg-accent text-on-accent ring-accent" : "bg-card ring-line"}`}
              >
                {v.he}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ["הכי נמוך", lo, setLo],
              ["הכי גבוה", hi, setHi],
            ] as const
          ).map(([label, v, set]) => (
            <div key={label} className="rounded-2xl bg-card p-3 text-center ring-1 ring-line">
              <div className="text-sm text-muted">{label}</div>
              <div className="my-1 font-semibold">{name(v)}</div>
              <div className="flex justify-center gap-2">
                <button className="h-10 w-10 rounded-full bg-accent-soft text-xl" onClick={() => set(Math.max(36, v - 1))} aria-label={`${label} חצי טון למטה`}>
                  −
                </button>
                <button className="h-10 w-10 rounded-full bg-accent-soft text-xl" onClick={() => set(Math.min(90, v + 1))} aria-label={`${label} חצי טון למעלה`}>
                  +
                </button>
              </div>
            </div>
          ))}
        </div>

        <button className={btn.primary + " w-full"} onClick={save} disabled={hi - lo < 5}>
          שמירה
        </button>
        {low !== null && (
          <button
            className="w-full text-sm text-muted underline"
            onClick={() => {
              setVocalRange(null, null);
              onClose();
            }}
          >
            למחוק את הטווח
          </button>
        )}
      </div>
    </Sheet>
  );
}
