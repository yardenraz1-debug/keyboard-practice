"use client";

// The circle of fifths, for learning: tap a key to see its key signature, its relative minor or major,
// its neighbours, its seven chords (they sit together on the circle) and its scale on the keyboard.

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PianoKeys, type KeyMark } from "@/components/tools/PianoKeys";
import { TopBar, btn } from "@/components/ui";
import { loadPref, savePref } from "@/lib/client/prefs";
import { SongPlayer } from "@/lib/client/songPlayer";
import { playSequence } from "@/lib/client/tones";
import { circleKey, keySignature, pcOf, scaleChords, scaleNotes, solfege } from "@/lib/theory";

interface Pick {
  pos: number;
  minor: boolean;
  flats: boolean;
}

const C = 180;
const R_OUT = 176;
const R_MID = 124;
const R_IN = 80;
const FUNC_COLOR = { T: "#2f9e6b", S: "#d4911a", D: "#d0465a" } as const;

function sector(i: number, r1: number, r2: number): string {
  const a1 = ((i * 30 - 105) * Math.PI) / 180;
  const a2 = ((i * 30 - 75) * Math.PI) / 180;
  const p = (r: number, a: number) => `${(C + r * Math.cos(a)).toFixed(2)} ${(C + r * Math.sin(a)).toFixed(2)}`;
  return `M ${p(r2, a1)} A ${r2} ${r2} 0 0 1 ${p(r2, a2)} L ${p(r1, a2)} A ${r1} ${r1} 0 0 0 ${p(r1, a1)} Z`;
}
function at(i: number, r: number): { x: number; y: number } {
  const a = ((i * 30 - 90) * Math.PI) / 180;
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a) };
}
const pretty = (n: string) => n.replace(/b/g, "♭").replace(/#/g, "♯");
const signatureText = (count: number, kind: "sharp" | "flat" | "none") =>
  count === 0 ? "בלי סימנים" : count === 1 ? (kind === "sharp" ? "דיאז אחד" : "במול אחד") : `${count} ${kind === "sharp" ? "דיאזים" : "במולים"}`;

export default function CirclePage() {
  const router = useRouter();
  const [pick, setPick] = useState<Pick>({ pos: 0, minor: false, flats: false });
  const [player] = useState(() => new SongPlayer([]));

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore once
    setPick(loadPref<Pick>("tools.circle", { pos: 0, minor: false, flats: false }));
    return () => player.destroy();
  }, [player]);

  const choose = (p: Pick) => {
    setPick(p);
    savePref("tools.circle", p);
  };

  const k = circleKey(pick.pos, pick.flats);
  const tonic = pick.minor ? k.minor : k.major;
  const sig = keySignature(pick.pos, pick.flats);
  const chords = useMemo(() => scaleChords(tonic, pick.minor), [tonic, pick.minor]);
  const notes = useMemo(() => scaleNotes(tonic, pick.minor), [tonic, pick.minor]);
  // The scale on the keyboard, from the tonic up an octave.
  const midis = useMemo(() => {
    const start = 60 + pcOf(tonic) - (pcOf(tonic) > 5 ? 12 : 0);
    const steps = pick.minor ? [0, 2, 3, 5, 7, 8, 10, 12] : [0, 2, 4, 5, 7, 9, 11, 12];
    return steps.map((s) => start + s);
  }, [tonic, pick.minor]);
  const marks = useMemo(() => new Map<number, KeyMark>(midis.map((m, i) => [m, { label: notes[i % 7], hand: i === 0 || i === 7 ? "left" : "right" }])), [midis, notes]);
  const lo = Math.floor(midis[0] / 12) * 12;

  // Which segments hold the key's chords: the key and its two neighbours, on both rings.
  const family = (ring: "outer" | "inner", i: number): "T" | "S" | "D" | null => {
    const d = (((i - pick.pos) % 12) + 12) % 12;
    if (d === 0) return "T";
    if (d === 11) return "S";
    if (d === 1) return !pick.minor && ring === "inner" ? "T" : "D";
    return null;
  };
  const selected = (ring: "outer" | "inner", i: number) => i === pick.pos && (ring === "inner") === pick.minor;

  const neighbour = (d: number): Pick => ({ pos: (pick.pos + d + 12) % 12, minor: pick.minor, flats: pick.flats });
  const nameOf = (p: Pick) => {
    const ck = circleKey(p.pos, p.flats);
    return p.minor ? `${solfege(ck.minor)} מינור` : `${solfege(ck.major)} מז'ור`;
  };

  const openInHelper = () => {
    savePref("tools.progressionKey", `${pcOf(tonic)}${pick.minor ? "m" : ""}`);
    router.push("/tools/progression");
  };

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-8 safe-bottom land:max-w-3xl">
      <TopBar back="/" title="🎡 מעגל הקווינטות" />
      <p className="text-[15px] text-muted">לחצי על סולם במעגל: בחוץ המז&apos;ורים, בפנים המינורים המקבילים.</p>

      <div className="space-y-4 land:grid land:grid-cols-2 land:gap-4 land:space-y-0">
        <svg viewBox="0 0 360 360" className="mx-auto block w-full max-w-[360px] select-none" role="group" aria-label="מעגל הקווינטות" direction="ltr">
          {Array.from({ length: 12 }, (_, i) => {
            const ck = circleKey(i, pick.flats);
            const fo = family("outer", i);
            const fi = family("inner", i);
            const so = selected("outer", i);
            const si = selected("inner", i);
            const tOut = at(i, (R_OUT + R_MID) / 2);
            const tIn = at(i, (R_MID + R_IN) / 2);
            const sg = keySignature(i, pick.flats);
            return (
              <g key={i}>
                <path
                  d={sector(i, R_MID, R_OUT)}
                  fill={so ? "var(--accent)" : fo ? FUNC_COLOR[fo] + "33" : "var(--card)"}
                  stroke="var(--line)"
                  strokeWidth={1.5}
                  onClick={() => choose({ pos: i, minor: false, flats: i === 6 && so ? !pick.flats : pick.flats })}
                  style={{ cursor: "pointer" }}
                />
                <text x={tOut.x} y={tOut.y - 2} textAnchor="middle" fontSize={19} fontWeight={700} fill={so ? "var(--on-accent)" : "var(--foreground)"} pointerEvents="none">
                  {pretty(ck.major)}
                </text>
                <text x={tOut.x} y={tOut.y + 14} textAnchor="middle" fontSize={10.5} fill={so ? "var(--on-accent)" : "var(--muted)"} pointerEvents="none">
                  {sg.count ? `${sg.count}${sg.kind === "sharp" ? "♯" : "♭"}` : "-"}
                </text>
                <path
                  d={sector(i, R_IN, R_MID)}
                  fill={si ? "var(--accent)" : fi ? FUNC_COLOR[fi] + "26" : "var(--background)"}
                  stroke="var(--line)"
                  strokeWidth={1.5}
                  onClick={() => choose({ pos: i, minor: true, flats: i === 6 && si ? !pick.flats : pick.flats })}
                  style={{ cursor: "pointer" }}
                />
                <text x={tIn.x} y={tIn.y + 5} textAnchor="middle" fontSize={14} fontWeight={600} fill={si ? "var(--on-accent)" : "var(--foreground)"} pointerEvents="none">
                  {pretty(ck.minor)}m
                </text>
              </g>
            );
          })}
          <circle cx={C} cy={C} r={R_IN - 4} fill="var(--accent-soft)" />
          <text x={C} y={C - 12} textAnchor="middle" fontSize={26} fontWeight={800} fill="var(--accent)">
            {pretty(tonic)}
            {pick.minor ? "m" : ""}
          </text>
          <text x={C} y={C + 9} textAnchor="middle" fontSize={12.5} fill="var(--foreground)" direction="rtl">
            {pick.minor ? "מינור" : "מז'ור"}
          </text>
          <text x={C} y={C + 27} textAnchor="middle" fontSize={12} fill="var(--muted)" direction="rtl">
            {signatureText(sig.count, sig.kind)}
          </text>
        </svg>

        <div className="space-y-3">
          <section className="space-y-2 rounded-2xl bg-card p-4 ring-1 ring-line">
            <h2 className="text-xl font-bold">
              {nameOf(pick)}{" "}
              <span dir="ltr">
                ({pretty(tonic)}
                {pick.minor ? "m" : ""})
              </span>
            </h2>
            <p className="text-[15px]">
              <b>סימן מפתח:</b>{" "}
              {sig.count === 0 ? (
                "בלי דיאזים ובלי במולים, רק קלידים לבנים"
              ) : (
                <>
                  {signatureText(sig.count, sig.kind)}: <span dir="ltr">{sig.notes.map(pretty).join(" ")}</span> ({sig.notes.map(solfege).join(", ")})
                </>
              )}
            </p>
            <p className="text-[15px]">
              <b>{pick.minor ? "המז'ור המקביל" : "המינור המקביל"}:</b>{" "}
              <button className="text-accent underline" onClick={() => choose({ ...pick, minor: !pick.minor })}>
                {nameOf({ ...pick, minor: !pick.minor })}
              </button>
              , אותם צלילים ואותו סימן מפתח
            </p>
            {pick.pos === 6 && (
              <p className="text-sm text-muted">
                בתחתית המעגל <span dir="ltr">F♯ = G♭</span>: אותם קלידים, שני שמות.{" "}
                <button className="text-accent underline" onClick={() => choose({ ...pick, flats: !pick.flats })}>
                  להחליף כתיב
                </button>
              </p>
            )}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button className={btn.ghost + " flex-col px-2 py-2 text-[14px]"} onClick={() => choose(neighbour(-1))}>
                <span>↩ {nameOf(neighbour(-1))}</span>
                <span className="text-[11px] text-muted">שכן: קוורטה למעלה</span>
              </button>
              <button className={btn.ghost + " flex-col px-2 py-2 text-[14px]"} onClick={() => choose(neighbour(1))}>
                <span>{nameOf(neighbour(1))} ↪</span>
                <span className="text-[11px] text-muted">שכן: קווינטה למעלה</span>
              </button>
            </div>
          </section>

          <section className="space-y-2 rounded-2xl bg-card p-4 ring-1 ring-line">
            <div className="flex items-baseline justify-between">
              <h3 className="font-bold">האקורדים של הסולם</h3>
              <span className="text-xs text-muted">לחיצה: השמעה</span>
            </div>
            <div className="grid grid-cols-7 gap-1" dir="ltr">
              {chords.map((c) => (
                <button
                  key={c.roman}
                  onClick={() => void player.preview(c.chord)}
                  className="flex flex-col items-center rounded-xl border-b-4 bg-background py-1.5 ring-1 ring-line active:bg-accent-soft"
                  style={{ borderBottomColor: FUNC_COLOR[c.func] }}
                >
                  <span className="text-[14px] font-bold leading-tight">{pretty(c.chord).replace("dim", "°")}</span>
                  <span className="text-[11px] text-muted">{c.roman}</span>
                </button>
              ))}
            </div>
            <p className="text-sm text-muted">במעגל הם יושבים יחד: הסולם ושני שכניו, והמינורים שמתחתם (הצבעים במעגל).</p>
            <button className={btn.soft + " w-full py-2.5"} onClick={openInHelper}>
              🔀 לעוזר המהלכים ב{nameOf(pick)}
            </button>
          </section>

          <section className="space-y-2 rounded-2xl bg-card p-4 ring-1 ring-line">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">הסולם</h3>
              <button className={btn.soft + " px-3 py-1.5 text-[15px]"} onClick={() => void playSequence(midis)}>
                ▶ השמעה
              </button>
            </div>
            <PianoKeys from={lo} to={lo + 23} marks={marks} />
            <p className="text-[15px]" dir="ltr">
              {notes.map(pretty).join(" - ")}
            </p>
          </section>
        </div>
      </div>

      <section className="space-y-2 rounded-2xl bg-card p-4 ring-1 ring-line">
        <h2 className="font-bold">איך קוראים את המעגל</h2>
        <ul className="list-disc space-y-1.5 ps-5 text-[15px]">
          <li>
            כל צעד עם כיוון השעון עולה קווינטה (<span dir="ltr">C → G</span>) ומוסיף דיאז אחד. נגד כיוון השעון עולה קוורטה (<span dir="ltr">C → F</span>) ומוסיף במול.
          </li>
          <li>בטבעת הפנימית המינור המקביל: אותם צלילים ואותו סימן מפתח, רק מתחילים מהמדרגה השישית. למשל דו מז&apos;ור ולה מינור.</li>
          <li>ששת האקורדים של כל סולם יושבים יחד: I עם IV משמאלו ו-V מימינו, ומתחתם vi, ii ו-iii. לכן אקורדים קרובים במעגל נשמעים טוב יחד.</li>
          <li>שכנים במעגל הם סולמות קרובים, עם צליל אחד שונה. מעבר לסולם שכן (מודולציה) נשמע טבעי.</li>
          <li>
            נגד כיוון השעון זו תנועה בקווינטות יורדות, כמו ii-V-I: <span dir="ltr">Dm → G → C</span>. מהלכי ג&apos;אז רבים זזים כך.
          </li>
          <li>
            סדר הדיאזים: <span dir="ltr">F C G D A E B</span> (פה דו סול רה לה מי סי). סדר הבמולים הפוך: <span dir="ltr">B E A D G C F</span>.
          </li>
          <li>
            בתחתית המעגל הסולמות נפגשים: <span dir="ltr">F♯</span> ו-<span dir="ltr">G♭</span> הם אותם קלידים בשני שמות (אנהרמוניים).
          </li>
        </ul>
      </section>
    </main>
  );
}
