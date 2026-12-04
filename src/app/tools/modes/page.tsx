"use client";

// Modes and scales, for learning and for improvising: pick a root and see each mode built on it (the
// seven modes of major, the jazz modes of melodic minor, and more scales), with its notes, formula, the
// note that gives it its colour, the scale it comes from, the chord it fits, and hear it.

import { useEffect, useState } from "react";
import { HintKeys } from "@/components/jam/HintKeys";
import { Tabs, TopBar } from "@/components/ui";
import { loadPref, savePref } from "@/lib/client/prefs";
import { playSequence } from "@/lib/client/tones";
import type { Role } from "@/lib/jam/hints";
import { jazzChord } from "@/lib/jam/jazzChord";
import { FAMILY_HE, formula, parentOf, SCALES, scaleById, spelledScale, type ScaleDef } from "@/lib/jam/modes";
import { solfege } from "@/lib/theory";

type Tab = "major" | "jazz" | "more";
const ROOTS = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const pretty = (n: string) => n.replace(/b(?=\d|$)/g, "♭").replace(/^([A-G])b/, "$1♭").replace(/#/g, "♯");
const he = (n: string) => solfege(n).replace(/#/g, "♯");
const IONIAN = scaleById("ionian")!;

function ModeCard({ def, root: picked }: { def: ScaleDef; root: string }) {
  const rootPc = ROOTS.indexOf(picked);
  // Written the clearest way (Db Dorian is shown as C# Dorian).
  const { root, notes } = spelledScale(def, rootPc);
  const form = formula(def);
  const parent = parentOf(def, rootPc);
  const chord = jazzChord(root + def.chord);
  const roles = new Map<number, Role>();
  def.steps.forEach((s) => {
    const pc = (rootPc + s) % 12;
    roles.set(pc, s === 0 ? "root" : chord?.guide.includes(s) ? "guide" : chord?.tones.includes(s) ? "chord" : "color");
  });
  const special = new Set(def.special.map((s) => (rootPc + s) % 12));
  // How it differs from the major scale on the same root.
  const diff = def.steps.length === 7 && def.id !== "ionian" ? form.filter((f, i) => def.steps[i] !== IONIAN.steps[i]) : [];
  const base = 60 + rootPc;
  let from = base;
  while ([1, 3, 6, 8, 10].includes(from % 12)) from--;
  let to = base + 12;
  while ([1, 3, 6, 8, 10].includes(to % 12)) to++;
  const play = () => {
    const up = [...def.steps, 12].map((s) => base + s);
    void playSequence([...up, ...up.slice(0, -1).reverse()], 0.28);
  };
  return (
    <section className="space-y-2.5 rounded-2xl bg-card p-4 ring-1 ring-line">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold">
            {he(root)} {def.he} <span className="text-sm font-normal text-muted">· <span dir="ltr">{pretty(root)} {def.en}</span></span>
          </h3>
          <p className="text-sm text-muted">{def.mood}</p>
        </div>
        <button onClick={play} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-lg" aria-label={`לשמוע ${def.he}`}>
          ▶
        </button>
      </div>
      {def.brightness && (
        <div className="flex items-center gap-2 text-xs text-muted" dir="ltr">
          <span>כהה</span>
          <div className="flex flex-1 gap-0.5">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i} className={`h-1.5 flex-1 rounded-full ${i < def.brightness! ? "bg-amber-400" : "bg-line"}`} />
            ))}
          </div>
          <span>בהיר</span>
        </div>
      )}
      <HintKeys from={from} to={to} roles={roles} special={special} labels={new Map(def.steps.map((s, i) => [(rootPc + s) % 12, he(notes[i])]))} />
      <div className="flex flex-wrap gap-1.5" dir="ltr">
        {notes.map((n, i) => (
          <span key={i} className={`rounded-lg px-2 py-1 text-center text-sm ${def.special.includes(def.steps[i]) ? "bg-[color-mix(in_srgb,var(--accent-2)_25%,white)] font-semibold" : "bg-accent-soft"}`}>
            <span className="block">{pretty(n)}</span>
            <span className="block text-[11px] text-muted">{pretty(form[i])}</span>
          </span>
        ))}
      </div>
      <div className="space-y-0.5 text-sm">
        {parent && (
          <div>
            אותם צלילים כמו <b>{he(parent.name)} {FAMILY_HE[parent.family]}</b>, מהצליל ה-{def.mode} שלו
          </div>
        )}
        {diff.length > 0 && (
          <div>
            שונה מ{he(root)} מז&apos;ור ב: <span dir="ltr">{diff.map(pretty).join("  ")}</span>
          </div>
        )}
        {def.special.length > 0 && (
          <div>
            הצליל שנותן את הצבע: <b>{def.special.map((s) => he(notes[def.steps.indexOf(s)] ?? "")).join(", ")}</b> <span className="text-accent-2">◆</span>
          </div>
        )}
        <div className="text-muted">
          מתאים לאקורד <span dir="ltr">{pretty(root)}{def.chord.replace(/b(\d)/g, "♭$1").replace(/#(\d)/g, "♯$1")}</span>
        </div>
      </div>
    </section>
  );
}

export default function ModesPage() {
  const [root, setRoot] = useState("C");
  const [tab, setTab] = useState<Tab>("major");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore her last choice once
    setRoot(loadPref("tools.modes.root", "C"));
    setTab(loadPref<Tab>("tools.modes.tab", "major"));
  }, []);

  const pickRoot = (r: string) => {
    setRoot(r);
    savePref("tools.modes.root", r);
  };
  const pickTab = (t: Tab) => {
    setTab(t);
    savePref("tools.modes.tab", t);
  };

  const list = SCALES.filter((s) => (tab === "major" ? s.family === "major" : tab === "jazz" ? s.family === "melodic" : s.family === "harmonic" || s.family === "other"));

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-8 safe-bottom land:max-w-3xl">
      <TopBar back="/" title="🎶 מודוסים וסולמות" />
      <p className="text-muted">
        מודוס הוא סולם שמתחיל מצליל אחר של סולם אחר: רה דורי הוא בדיוק הצלילים של דו מז&apos;ור, רק שה&quot;בית&quot; הוא רה. כל מודוס נותן צבע אחר, וכל אחד מתאים לסוג אחר של אקורד. ◆ מסמן את הצליל שנותן למודוס את הצבע שלו.
      </p>

      <div className="space-y-1.5">
        <div className="text-sm text-muted">על איזה צליל לבנות</div>
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1" dir="ltr">
          {ROOTS.map((r) => (
            <button key={r} onClick={() => pickRoot(r)} className={`flex shrink-0 flex-col items-center rounded-xl px-2.5 py-1.5 ring-1 ${r === root ? "bg-accent text-on-accent ring-accent" : "bg-card ring-line"}`}>
              <span className="font-semibold">{pretty(r)}</span>
              <span className={`text-[11px] ${r === root ? "" : "text-muted"}`}>{he(r)}</span>
            </button>
          ))}
        </div>
      </div>

      <Tabs
        value={tab}
        onChange={pickTab}
        items={[
          ["major", "המודוסים של מז'ור"],
          ["jazz", "ג'אז (מינור מלודי)"],
          ["more", "עוד סולמות"],
        ]}
      />

      {tab === "major" && <p className="text-sm text-muted">מסודרים לפי הסדר בסולם. הפס מראה כמה המודוס בהיר: לידי הכי בהיר, לוקרי הכי כהה. כל צעד לכיוון הכהה מוריד צליל אחד בחצי טון.</p>}
      {tab === "jazz" && <p className="text-sm text-muted">המודוסים של המינור המלודי הם הצבעים המודרניים של הג&apos;אז: לידי דומיננטי, לוקרי #2 והאלטרד המתוח.</p>}
      {tab === "more" && <p className="text-sm text-muted">פנטטוניים ובלוז (הכי קלים לשירה), מינור הרמוני, וסולמות סימטריים לאקורדים מוקטנים ומוגדלים.</p>}

      {list.map((def) => (
        <ModeCard key={def.id} def={def} root={root} />
      ))}
    </main>
  );
}
