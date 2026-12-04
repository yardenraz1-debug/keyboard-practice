"use client";

// Improvisation hints for the chord playing now: the scale that fits, its notes on a keyboard (in her
// range), the safest notes (guide tones), colour notes, how the guide tones move to the next chord, and,
// with the microphone on, whether the note she sings fits.

import Link from "next/link";
import { setScalePref, useScalePrefs } from "@/lib/client/jam/scalePrefs";
import { playSequence } from "@/lib/client/tones";
import { chordHints, guideMoves, roleOf, ROLE_HE, type HintNote, type Role } from "@/lib/jam/hints";
import { jazzChord } from "@/lib/jam/jazzChord";
import { FAMILY_HE, parentOf, scaleOptions } from "@/lib/jam/modes";
import { intervalName, midiName, solfege } from "@/lib/theory";
import { HintKeys } from "./HintKeys";
import { prettyChord } from "./JamParts";

const pretty = (n: string) => n.replace(/b/g, "♭").replace(/#/g, "♯");
const he = (n: string) => solfege(n).replace(/#/g, "♯");

function Notes({ list }: { list: HintNote[] }) {
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {list.map((h) => (
        <span key={h.semis} className="rounded-full bg-accent-soft px-2 py-0.5 text-sm">
          {he(h.name)} <span dir="ltr" className="text-muted">({pretty(h.name)}, {pretty(h.degree)})</span>
        </span>
      ))}
    </span>
  );
}

const SWATCH: Partial<Record<Role, string>> = {
  guide: "bg-accent",
  chord: "bg-[color-mix(in_srgb,var(--accent)_55%,white)]",
  color: "bg-[color-mix(in_srgb,var(--accent-2)_45%,white)]",
};

export function HintsCard({
  chord,
  next,
  range,
  voice,
  listening,
  onListen,
}: {
  chord: string | null;
  next: string | null;
  range: [number, number] | null;
  voice: number | null;
  listening: boolean;
  onListen: (() => void) | null;
}) {
  const prefs = useScalePrefs();
  const jc = chord ? jazzChord(chord, next) : null;
  if (!jc) return null;
  // The scale or mode: the one she picked for this kind of chord, else the chord's own.
  const options = scaleOptions(jc.kind, jc.scale);
  const picked = options.find((o) => o.id === prefs[jc.kind]) ?? options[0];
  const scale = picked?.steps ?? jc.scale;
  const hints = chordHints(jc, scale);
  const roles = new Map<number, Role>(hints.map((h) => [h.pc, h.role]));
  const special = new Set((picked?.special ?? []).map((x) => (jc.root + x) % 12));
  const parent = picked ? parentOf(picked, jc.root) : null;
  const specialNames = (picked?.special ?? []).map((x) => hints.find((h) => h.semis === x)).filter((h): h is HintNote => !!h);
  const labels = new Map<number, string>(hints.filter((h) => h.role !== "avoid").map((h) => [h.pc, he(h.name)]));
  const guides = hints.filter((h) => h.role === "guide" || h.role === "root").sort((a, b) => (a.role === "guide" ? -1 : 1) - (b.role === "guide" ? -1 : 1));
  const others = hints.filter((h) => h.role === "chord");
  const colors = hints.filter((h) => h.role === "color");
  const avoid = hints.filter((h) => h.role === "avoid");
  const nj = next ? jazzChord(next) : null;
  const moves = nj && next !== chord ? guideMoves(jc, nj) : [];

  // The keyboard: her range (about 2 octaves at most), or two octaves from middle C.
  let from = 60;
  let to = 83;
  if (range) {
    from = range[0];
    to = Math.max(range[1], range[0] + 12);
    if (to - from > 28) to = from + 28;
  }
  while ([1, 3, 6, 8, 10].includes(((from % 12) + 12) % 12)) from--;
  while ([1, 3, 6, 8, 10].includes(((to % 12) + 12) % 12)) to++;

  let voiceText: string | null = null;
  let voiceGood = false;
  if (listening) {
    if (voice === null) voiceText = "מקשיבה... (שירי צליל)";
    else {
      const role = roleOf(jc, Math.round(voice) - jc.root);
      const name = hints.find((h) => h.pc === ((Math.round(voice) % 12) + 12) % 12)?.name ?? midiName(Math.round(voice), true).replace(/-?\d+$/, "");
      voiceGood = role !== "out" && role !== "avoid";
      const label = he(name);
      voiceText = `את שרה: ${label} · ${ROLE_HE[role]}${voiceGood ? " ✓" : ""}`;
    }
  }

  return (
    <section className="space-y-3 rounded-2xl bg-card p-4 ring-1 ring-line">
      <div className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 truncate font-semibold">
          איך לאלתר על <span dir="ltr">{prettyChord(chord)}</span>
        </h3>
        <Link href="/tools/modes" className="shrink-0 text-sm text-accent underline">
          📖 מודוסים
        </Link>
      </div>

      {options.length > 1 && (
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5">
          {options.map((o, i) => (
            <button
              key={o.id}
              onClick={() => setScalePref(jc.kind, i === 0 ? null : o.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-sm ring-1 ${o.id === picked?.id ? "bg-accent text-on-accent ring-accent" : "bg-card ring-line"}`}
            >
              {o.he}
              {i === 0 && <span className={o.id === picked?.id ? "" : "text-muted"}> ★</span>}
            </button>
          ))}
        </div>
      )}
      {picked && (
        <div className="space-y-0.5 text-sm">
          <div>
            <span className="font-semibold">
              <span dir="ltr">{pretty(jc.rootName)}</span> {picked.he}
            </span>{" "}
            <span className="text-muted">
              (<span dir="ltr">{picked.en}</span>) · {picked.mood}
            </span>
          </div>
          {parent && (
            <div className="text-muted">
              אותם צלילים כמו {he(parent.name)} {FAMILY_HE[parent.family]}, רק מתחילים מ{he(jc.rootName)}
            </div>
          )}
          {specialNames.length > 0 && (
            <div className="text-muted">
              הצליל שנותן את הצבע: {specialNames.map((h) => `${he(h.name)} (${intervalName(h.semis)})`).join(", ")} <span className="text-accent-2">◆</span>
            </div>
          )}
        </div>
      )}

      <HintKeys from={from} to={to} roles={roles} labels={labels} voice={listening ? voice : null} range={range} special={special} />

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
        {(["guide", "chord", "color"] as Role[]).map((r) => (
          <span key={r} className="inline-flex items-center gap-1">
            <span className={`inline-block h-3 w-3 rounded-sm ${SWATCH[r]}`} /> {r === "guide" ? "מנחה (טרצה, ספטימה) ושורש" : ROLE_HE[r]}
          </span>
        ))}
        {avoid.length > 0 && (
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-amber-600" /> להיזהר (רק במעבר)
          </span>
        )}
      </div>

      <div className="space-y-1.5 text-[15px]">
        <div>
          <span className="font-medium">הכי בטוח: </span>
          <Notes list={guides} />
        </div>
        {others.length > 0 && (
          <div>
            <span className="font-medium">עוד באקורד: </span>
            <Notes list={others} />
          </div>
        )}
        {colors.length > 0 && (
          <div>
            <span className="font-medium">צבע: </span>
            <Notes list={colors} />
          </div>
        )}
        {moves.length > 0 && (
          <div className="rounded-xl bg-accent-soft/60 px-3 py-2 text-sm">
            <span className="font-medium">
              אל <span dir="ltr">{prettyChord(next)}</span>:{" "}
            </span>
            {moves.map((m, i) => (
              <span key={i}>
                {i > 0 && " · "}
                {he(m.from)} {m.semis === 0 ? "נשאר" : `${m.semis > 0 ? "עולה" : "יורד"} ${Math.abs(m.semis) === 1 ? "חצי טון" : Math.abs(m.semis) === 2 ? "טון" : `${Math.abs(m.semis)} חצאי טון`} ל${he(m.to)}`}
              </span>
            ))}
          </div>
        )}
      </div>

      <button
        className="text-sm text-accent underline"
        onClick={() => {
          // The scale up and down, starting from the root in her range (or around middle C).
          const base = range ? range[0] + ((((jc.root - range[0]) % 12) + 12) % 12) : 60 + jc.root;
          const up = [...scale, 12].map((x) => base + x);
          void playSequence([...up, ...up.slice(0, -1).reverse()], 0.28);
        }}
      >
        ▶ לשמוע את הסולם
      </button>

      {onListen && (
        <div className="flex items-center gap-2">
          <button onClick={onListen} className={`shrink-0 rounded-full px-3 py-2 text-sm ring-1 ${listening ? "bg-accent text-on-accent ring-accent" : "bg-card ring-line"}`}>
            🎙️ {listening ? "מקשיבה לך" : "להראות מה אני שרה"}
          </button>
          {voiceText ? (
            <span className={`min-w-0 text-sm ${voice === null ? "text-muted" : voiceGood ? "text-good" : "text-red-700"}`}>{voiceText}</span>
          ) : (
            <span className="min-w-0 text-xs text-muted">עובד הכי טוב עם אוזניות</span>
          )}
        </div>
      )}
    </section>
  );
}
