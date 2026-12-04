"use client";

// Chord tools: name the chord under the keys she presses (every possible name, by the bass), with the
// intervals in Hebrew; and the other way round: pick a root and a type, see every way to play it with fingering.

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { PianoKeys, type KeyMark } from "@/components/tools/PianoKeys";
import { Tabs, TopBar, btn } from "@/components/ui";
import { loadPref, savePref } from "@/lib/client/prefs";
import { playChord, playNote } from "@/lib/client/tones";
import {
  CHORD_TYPES,
  ROOTS,
  almostChords,
  chordNotes,
  chordType,
  degreeName,
  fingeringText,
  identifyChord,
  midiName,
  neighbourIntervals,
  noteRoles,
  solfege,
  voicings,
  type ChordMatch,
  type Voicing,
} from "@/lib/theory";

type Tab = "find" | "build";

function useWide() {
  return useSyncExternalStore(
    (cb) => {
      const q = window.matchMedia("(min-width: 640px)");
      q.addEventListener("change", cb);
      return () => q.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 640px)").matches,
    () => false,
  );
}

export default function ChordToolsPage() {
  const [tab, setTab] = useState<Tab>("find");
  const [build, setBuild] = useState<{ pc: number; alt: boolean; type: string }>({ pc: 0, alt: false, type: "maj" });

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the last screen once
    setTab(loadPref<Tab>("tools.tab", "find"));
    setBuild(loadPref("tools.build", { pc: 0, alt: false, type: "maj" }));
  }, []);

  const switchTab = (t: Tab) => {
    setTab(t);
    savePref("tools.tab", t);
  };
  const changeBuild = (b: typeof build) => {
    setBuild(b);
    savePref("tools.build", b);
  };

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-8 safe-bottom land:max-w-3xl">
      <TopBar back="/" title="🎼 אקורדים" />
      <Tabs
        value={tab}
        onChange={switchTab}
        items={[
          ["find", "🔍 זיהוי אקורד"],
          ["build", "🎹 בניית אקורד"],
        ]}
      />
      {tab === "find" ? (
        <FindChord
          onBuild={(m) => {
            const names = ROOTS[m.rootPc].names;
            changeBuild({ pc: m.rootPc, alt: names.length > 1 && names[1] === m.root, type: m.type.id });
            switchTab("build");
          }}
        />
      ) : (
        <BuildChord value={build} onChange={changeBuild} />
      )}
    </main>
  );
}

// ---------- name the pressed keys ----------

function FindChord({ onBuild }: { onBuild: (m: ChordMatch) => void }) {
  const wide = useWide();
  const [base, setBase] = useState(48); // C3
  const [pressed, setPressed] = useState<number[]>([]);
  const [pick, setPick] = useState(0);
  const octaves = wide ? 3 : 2;
  const top = base + octaves * 12 - 1;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the last chord once
    setPressed(loadPref<number[]>("tools.pressed", []));
    setBase(loadPref("tools.base", 48));
  }, []);

  const update = (next: number[]) => {
    const sorted = [...new Set(next)].sort((a, b) => a - b);
    setPressed(sorted);
    setPick(0);
    savePref("tools.pressed", sorted);
  };
  const toggle = (m: number) => {
    if (pressed.includes(m)) update(pressed.filter((x) => x !== m));
    else {
      update([...pressed, m]);
      void playNote(m);
    }
  };
  const shift = (d: number) => {
    const b = Math.min(84 - octaves * 12 + 12, Math.max(24, base + d * 12));
    setBase(b);
    savePref("tools.base", b);
  };

  const matches = useMemo(() => identifyChord(pressed), [pressed]);
  const chosen = matches[Math.min(pick, matches.length - 1)];
  const roles = useMemo(() => (chosen ? noteRoles(pressed, chosen) : []), [pressed, chosen]);
  const gaps = useMemo(() => neighbourIntervals(pressed), [pressed]);
  const almost = useMemo(() => (pressed.length >= 2 && !matches.length ? almostChords(pressed) : []), [pressed, matches.length]);
  const hidden = pressed.filter((m) => m < base || m > top).length;

  const marks = useMemo(() => {
    const out = new Map<number, KeyMark>();
    const names = new Map(roles.map((r) => [r.midi, r.name]));
    for (const m of pressed) out.set(m, { label: names.get(m) ?? midiName(m).replace(/-?\d+$/, "") });
    return out;
  }, [pressed, roles]);

  return (
    <div className="space-y-4">
      <p className="text-[15px] text-muted">לחצי על כמה קלידים, ואגיד איזה אקורד זה. לחיצה נוספת על קליד מורידה אותו.</p>

      <div className="rounded-2xl bg-card p-2 ring-1 ring-line">
        <PianoKeys from={base} to={top} marks={marks} onKey={toggle} maxHeight={wide ? 190 : undefined} />
        <div className="mt-2 flex items-center gap-2">
          <button className={btn.ghost + " px-3 py-2"} onClick={() => shift(-1)} disabled={base <= 24} aria-label="אוקטבה למטה">
            ◀ נמוך
          </button>
          <button className={btn.ghost + " px-3 py-2"} onClick={() => shift(1)} disabled={top >= 95} aria-label="אוקטבה למעלה">
            גבוה ▶
          </button>
          <div className="flex-1" />
          <button className={btn.soft + " px-3 py-2"} disabled={!pressed.length} onClick={() => void playChord(pressed, "arpeggio")}>
            ▶ נגני
          </button>
          <button className={btn.ghost + " px-3 py-2"} disabled={!pressed.length} onClick={() => update([])}>
            ניקוי
          </button>
        </div>
        {hidden > 0 && <p className="mt-2 text-center text-sm text-muted">{hidden === 1 ? "קליד אחד לחוץ מחוץ לתצוגה" : `${hidden} קלידים לחוצים מחוץ לתצוגה`}</p>}
      </div>

      {pressed.length < 2 && (
        <div className="rounded-2xl border-2 border-dashed border-line p-5 text-center text-muted">
          <div className="text-3xl">🎹</div>
          <div className="mt-1">{pressed.length === 1 ? `${midiName(pressed[0])} (${solfege(midiName(pressed[0]).replace(/-?\d+$/, ""))}). עוד קליד אחד לפחות` : "צריך לפחות 2 קלידים"}</div>
        </div>
      )}

      {pressed.length >= 2 && !chosen && (
        <section className="space-y-3 rounded-2xl bg-card p-4 ring-1 ring-line">
          <h2 className="text-lg font-bold">לא מצאתי אקורד מוכר</h2>
          {almost.length > 0 ? (
            <>
              <p className="text-[15px] text-muted">עם עוד צליל אחד זה יכול להיות:</p>
              <ul className="space-y-1.5">
                {almost.map((a) => (
                  <li key={a.name} className="flex items-center gap-2 text-[15px]">
                    <b dir="ltr" className="min-w-16 text-lg">
                      {a.name}
                    </b>
                    <span>
                      להוסיף <b dir="ltr">{a.add}</b> ({solfege(a.add)})
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-[15px] text-muted">אפשר לנסות להוריד קליד או להזיז אותו.</p>
          )}
          <Gaps gaps={gaps} />
        </section>
      )}

      {chosen && (
        <section className="space-y-4 rounded-2xl bg-card p-4 ring-1 ring-line">
          <div>
            <div dir="ltr" className="text-right text-4xl font-bold text-accent">
              {chosen.name}
            </div>
            <div className="mt-1 text-lg font-medium">{chosen.description}</div>
            {chosen.missing.length > 0 && (
              <p className="mt-1 text-sm text-muted">
                בלי <b dir="ltr">{chosen.missing.join(", ")}</b> (הקווינטה). מותר: בלי הקווינטה האקורד נשמע כמעט אותו דבר.
              </p>
            )}
            {chosen.slash && <p className="mt-1 text-sm text-muted">הבס ({chosen.bass}) לא שייך לאקורד: נכתב אחרי הלוכסן.</p>}
            {chosen.type.feel && <p className="mt-1 text-sm text-muted">הצליל: {chosen.type.feel}</p>}
          </div>

          <div>
            <h3 className="mb-1.5 font-semibold">הצלילים, מלמטה למעלה</h3>
            <table className="w-full text-[15px]">
              <thead className="text-right text-sm text-muted">
                <tr>
                  <th className="pb-1 font-medium">צליל</th>
                  <th className="pb-1 font-medium">תפקיד באקורד</th>
                  <th className="pb-1 font-medium">מרחק מהבס</th>
                </tr>
              </thead>
              <tbody>
                {[...roles].reverse().map((r) => (
                  <tr key={r.midi} className="border-t border-line">
                    <td className="py-1.5">
                      <b dir="ltr">{r.name}</b> <span className="text-muted">{solfege(r.name)}</span>
                    </td>
                    <td className="py-1.5">{r.role}</td>
                    <td className="py-1.5 text-muted">{r.fromBass}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Gaps gaps={gaps} />

          <button className={btn.soft + " w-full"} onClick={() => onBuild(chosen)}>
            🎹 כל הדרכים לנגן {chosen.root + chosen.type.suffix}, עם אצבוע
          </button>
        </section>
      )}

      {matches.length > 1 && (
        <section className="space-y-2">
          <h2 className="font-semibold">אפשר לקרוא לזה גם</h2>
          <p className="text-sm text-muted">אותם צלילים יכולים להיות כמה אקורדים. מה שמכריע הוא הבס (הצליל הכי נמוך) וההקשר בשיר.</p>
          <div className="flex flex-wrap gap-2">
            {matches.map((m, i) => (
              <button
                key={m.name}
                onClick={() => setPick(i)}
                className={`rounded-2xl px-3 py-2 text-right ring-1 transition ${m === chosen ? "bg-accent text-on-accent ring-accent" : "bg-card ring-line active:bg-accent-soft"}`}
              >
                <div dir="ltr" className="text-right text-lg font-bold">
                  {m.name}
                </div>
                <div className={`text-xs ${m === chosen ? "text-on-accent/85" : "text-muted"}`}>{m.description}</div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Gaps({ gaps }: { gaps: { from: number; to: number; semis: number; name: string }[] }) {
  if (!gaps.length) return null;
  return (
    <div>
      <h3 className="mb-1.5 font-semibold">מרווחים בין צלילים שכנים</h3>
      <ul className="flex flex-wrap gap-1.5 text-sm">
        {gaps.map((g) => (
          <li key={`${g.from}-${g.to}`} className="rounded-xl bg-accent-soft px-2.5 py-1.5">
            <span dir="ltr">
              {midiName(g.from).replace(/-?\d+$/, "")}→{midiName(g.to).replace(/-?\d+$/, "")}
            </span>{" "}
            {g.name} <span className="text-muted">({g.semis} חצאי טונים)</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- every way to play a chord ----------

type HandFilter = "right" | "left" | "both";
const FINGERS = "1 אגודל · 2 אצבע · 3 אמה · 4 קמיצה · 5 זרת";

function BuildChord({ value, onChange }: { value: { pc: number; alt: boolean; type: string }; onChange: (v: { pc: number; alt: boolean; type: string }) => void }) {
  const [more, setMore] = useState(false);
  const [hand, setHand] = useState<HandFilter>("right");
  const type = chordType(value.type) ?? CHORD_TYPES[0];
  // Black keys: the common spelling first (C#, Eb, F#, Ab, Bb); tapping the chosen one again switches (Db, D#...).
  const rootOf = (pc: number, alt: boolean) => {
    const n = ROOTS[pc].names;
    return n[alt && n.length > 1 ? 1 : 0];
  };
  const root = rootOf(value.pc, value.alt);
  const notes = chordNotes(root, type);
  const all = voicings(root, type);
  const big = type.tones.length >= 5;
  const shown = all.filter((v) => (big ? v.hands === "both" : v.hands === hand));
  const types = more ? CHORD_TYPES : CHORD_TYPES.filter((c) => c.common);

  return (
    <div className="space-y-4">
      <section className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-semibold">צליל השורש</h2>
          <span className="text-xs text-muted">לחיצה נוספת על צליל עם ♯/♭ מחליפה כתיב</span>
        </div>
        <div className="grid grid-cols-6 gap-1.5 land:grid-cols-12">
          {ROOTS.map((r) => {
            const on = r.pc === value.pc;
            const name = rootOf(r.pc, on && value.alt);
            return (
              <button
                key={r.pc}
                onClick={() => onChange({ ...value, pc: r.pc, alt: on && r.names.length > 1 ? !value.alt : false })}
                className={`flex flex-col items-center rounded-xl py-1.5 ring-1 ${on ? "bg-accent text-on-accent ring-accent" : r.names.length > 1 ? "bg-accent-soft/60 ring-line" : "bg-card ring-line"}`}
              >
                <span dir="ltr" className="text-[17px] font-bold">
                  {name}
                </span>
                <span className={`text-[11px] ${on ? "text-on-accent/85" : "text-muted"}`}>{solfege(name)}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">סוג האקורד</h2>
        <div className="flex flex-wrap gap-1.5">
          {types.map((c) => (
            <button
              key={c.id}
              onClick={() => onChange({ ...value, type: c.id })}
              className={`rounded-xl px-3 py-2 text-[15px] ring-1 ${c.id === type.id ? "bg-accent text-on-accent ring-accent" : "bg-card ring-line"}`}
            >
              <b dir="ltr">{c.suffix || "maj"}</b> <span className={c.id === type.id ? "text-on-accent/85" : "text-muted"}>{c.he.replace(/ \(.*\)$/, "")}</span>
            </button>
          ))}
          <button className="rounded-xl px-3 py-2 text-[15px] text-accent" onClick={() => setMore((v) => !v)}>
            {more ? "פחות סוגים" : "עוד סוגים..."}
          </button>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl bg-card p-4 ring-1 ring-line">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div dir="ltr" className="text-right text-4xl font-bold text-accent">
              {root + type.suffix}
            </div>
            <div className="mt-1 text-lg font-medium">
              {solfege(root)} {type.he}
            </div>
            {type.feel && <p className="text-sm text-muted">הצליל: {type.feel}</p>}
          </div>
          <button className={btn.soft + " shrink-0 px-3 py-2"} onClick={() => void playChord(all.find((v) => v.hands === "both")?.notes.map((n) => n.midi) ?? [], "arpeggio")}>
            ▶ נגני
          </button>
        </div>
        <table className="w-full text-[15px]">
          <thead className="text-right text-sm text-muted">
            <tr>
              <th className="pb-1 font-medium">צליל</th>
              <th className="pb-1 font-medium">מרווח מהשורש</th>
              <th className="pb-1 font-medium">חצאי טונים</th>
            </tr>
          </thead>
          <tbody>
            {type.tones.map((t, i) => (
              <tr key={i} className="border-t border-line">
                <td className="py-1.5">
                  <b dir="ltr">{notes[i]}</b> <span className="text-muted">{solfege(notes[i])}</span>
                </td>
                <td className="py-1.5">{degreeName(t.degree, t.semis)}</td>
                <td className="py-1.5 text-muted">{t.semis}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">איך מנגנים</h2>
        </div>
        {big ? (
          <p className="text-sm text-muted">באקורד של 5 צלילים מחלקים בין שתי הידיים: השורש ביד שמאל, ושאר הצלילים ביד ימין.</p>
        ) : (
          <Tabs
            value={hand}
            onChange={setHand}
            items={[
              ["right", "✋ יד ימין"],
              ["left", "🤚 יד שמאל"],
              ["both", "👐 שתי ידיים"],
            ]}
          />
        )}
        <p className="text-center text-sm text-muted">{FINGERS}</p>
        {!big && hand !== "both" && <p className="text-sm text-muted">כל היפוך מתחיל מצליל אחר של האקורד. כדאי לתרגל את כולם, כדי לעבור בין אקורדים בלי לקפוץ עם היד.</p>}
        <div className="space-y-3 land:grid land:grid-cols-2 land:gap-3 land:space-y-0">
          {shown.map((v) => (
            <VoicingCard key={v.id} v={v} />
          ))}
        </div>
      </section>
    </div>
  );
}

function VoicingCard({ v }: { v: Voicing }) {
  const midis = v.notes.map((n) => n.midi);
  const lo = Math.floor(Math.min(...midis) / 12) * 12;
  let hi = Math.ceil((Math.max(...midis) + 1) / 12) * 12 - 1;
  if (hi - lo < 23 && v.hands !== "both") hi = lo + 23; // at least two octaves, so the shape sits in context
  const marks = new Map<number, KeyMark>(v.notes.map((n) => [n.midi, { hand: n.hand, finger: n.finger, label: n.name }]));
  const rh = fingeringText(v, "right");
  const lh = fingeringText(v, "left");
  return (
    <div className="space-y-2 rounded-2xl bg-card p-3 ring-1 ring-line">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-semibold">{v.label}</div>
          <div className="text-sm text-muted">{v.hint}</div>
        </div>
        <button className={btn.soft + " shrink-0 px-3 py-1.5 text-[15px]"} onClick={() => void playChord(midis, "arpeggio")} aria-label="נגני">
          ▶
        </button>
      </div>
      <PianoKeys from={lo} to={hi} marks={marks} />
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[15px]">
        {rh && (
          <span>
            <span className="font-semibold text-[var(--hand-right)]">יד ימין:</span> <span dir="ltr">{rh}</span>
          </span>
        )}
        {lh && (
          <span>
            <span className="font-semibold text-[var(--hand-left)]">יד שמאל:</span> <span dir="ltr">{lh}</span>
          </span>
        )}
        <span className="text-muted" dir="ltr">
          {v.notes.map((n) => n.name).join(" ")}
        </span>
      </div>
    </div>
  );
}
