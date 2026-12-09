"use client";

// Improvisation and singing: the tunes the band can play. Search, filter by feel, and see her own key
// and tempo on tunes she has changed.

import Link from "next/link";
import { Zoom } from "@/components/Zoom";
import { useEffect, useMemo, useState } from "react";
import { prettyChord } from "@/components/jam/JamParts";
import { VocalRangeSheet } from "@/components/jam/VocalRangeSheet";
import { useJamProfile } from "@/lib/client/jam/profile";
import { voiceType } from "@/lib/jam/pitch";
import { midiName, solfege } from "@/lib/theory";
import { field, TopBar } from "@/components/ui";
import { loadPref, savePref } from "@/lib/client/prefs";
import { FEEL_HE, formBars, keyAfter, LEVEL_HE, type Feel } from "@/lib/jam/chart";
import { TUNES } from "@/lib/jam/standards";

type Filter = "all" | "blues" | Feel | "practice";

const FILTERS: [Filter, string][] = [
  ["all", "הכל"],
  ["blues", "בלוז"],
  ["swing", "סווינג"],
  ["ballad", "בלדה"],
  ["bossa", "בוסה נובה"],
  ["waltz", "ואלס"],
  ["practice", "תרגילים"],
];

const FEEL_ICON: Record<Feel, string> = { swing: "🎷", ballad: "🌙", bossa: "🌴", waltz: "💃" };

interface Saved {
  steps?: number;
  tempo?: number;
}

export default function JamPage() {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [saved, setSaved] = useState<Record<string, Saved>>({});
  const [rangeSheet, setRangeSheet] = useState(false);
  const profile = useJamProfile();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read her saved keys once
    setSaved(Object.fromEntries(TUNES.map((t) => [t.id, loadPref<Saved>(`jam.${t.id}`, {})])));
    setFilter(loadPref<Filter>("jam.filter", "all"));
  }, []);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return TUNES.filter((t) => {
      if (s && !`${t.title} ${t.composer}`.toLowerCase().includes(s)) return false;
      if (filter === "all") return true;
      if (filter === "blues") return /blues/i.test(t.title) || t.id === "doxy";
      if (filter === "practice") return t.composer === "תרגיל";
      return t.feel === filter;
    });
  }, [q, filter]);

  const pick = (f: Filter) => {
    setFilter(f);
    savePref("jam.filter", f);
  };

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-8 safe-bottom land:max-w-3xl">
      <TopBar back="/" title="🎤 אלתור ושירה">
        <Link href="/jam/takes" className="flex h-11 items-center gap-1 rounded-full px-3 text-[15px] active:bg-accent-soft">
          📼 הקלטות
        </Link>
      </TopBar>
      <p className="text-muted">בוחרים שיר, הלהקה מנגנת (פסנתר, בס ותופים) ואת שרה ומאלתרת מעליה. אפשר להעביר כל שיר לסולם שנוח לקול שלך, להאט אותו, לשמוע סולו לדוגמה ולהקליט את עצמך.</p>

      <button onClick={() => setRangeSheet(true)} className="flex w-full items-center gap-3 rounded-2xl bg-card p-3.5 text-start ring-1 ring-line active:bg-accent-soft">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-good-soft text-xl">🎙️</span>
        <span className="min-w-0 flex-1">
          {profile.vocal_low !== null && profile.vocal_high !== null ? (
            <>
              <span className="block font-medium">
                הטווח שלי: {solfege(midiName(profile.vocal_low, true).replace(/-?\d+$/, ""))} עד {solfege(midiName(profile.vocal_high, true).replace(/-?\d+$/, ""))}{" "}
                <span className="text-muted" dir="ltr">
                  ({midiName(profile.vocal_low, true)}-{midiName(profile.vocal_high, true)})
                </span>
              </span>
              <span className="block text-sm text-muted">בערך {voiceType(profile.vocal_low, profile.vocal_high).he} · כל שיר מציע סולם שמתאים לך</span>
            </>
          ) : (
            <>
              <span className="block font-medium">למצוא את הטווח שלי</span>
              <span className="block text-sm text-muted">שרים צליל נמוך וגבוה, וכל שיר יציע סולם שנוח לקול שלך</span>
            </>
          )}
        </span>
        <span className="text-xl text-muted">‹</span>
      </button>

      <input className={field} placeholder="חיפוש שיר או מלחין" value={q} onChange={(e) => setQ(e.target.value)} dir="auto" />

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {FILTERS.map(([f, label]) => (
          <button
            key={f}
            onClick={() => pick(f)}
            className={`shrink-0 rounded-full px-3 py-2 text-[15px] ring-1 transition ${f === filter ? "bg-accent text-on-accent ring-accent" : "bg-card ring-line"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <ul className="space-y-2">
        {list.map((t) => {
          const mine = profile.tunes[t.id] ?? saved[t.id] ?? {};
          const bars = formBars(t).length;
          const key = keyAfter(t, mine.steps ?? 0);
          return (
            <li key={t.id}>
              <Zoom href={`/jam/${t.id}`}>
              <Link href={`/jam/${t.id}`} transitionTypes={["nav-zoom"]} className="flex items-center gap-3 rounded-2xl bg-card p-3.5 ring-1 ring-line active:bg-accent-soft">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-2xl">{FEEL_ICON[t.feel]}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold" dir="auto">
                    {t.title}
                  </div>
                  <div className="truncate text-sm text-muted" dir="auto">
                    {t.composer}
                    {t.year ? `, ${t.year}` : ""}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                    <span className="rounded-full bg-accent-soft px-2 py-0.5">{FEEL_HE[t.feel]}</span>
                    <span className="rounded-full bg-accent-soft px-2 py-0.5" dir="ltr">
                      {prettyChord(key)}
                    </span>
                    <span className="rounded-full bg-accent-soft px-2 py-0.5">{bars} תיבות</span>
                    <span className="rounded-full bg-accent-soft px-2 py-0.5">{LEVEL_HE[t.level]}</span>
                    {(mine.steps || mine.tempo) && <span className="rounded-full bg-good-soft px-2 py-0.5">✓ מותאם לך</span>}
                  </div>
                </div>
              </Link>
              </Zoom>
            </li>
          );
        })}
        {!list.length && <li className="py-8 text-center text-muted">לא נמצא שיר כזה</li>}
      </ul>

      <p className="text-center text-xs text-muted">
        רק האקורדים של השירים (בלי מנגינה ומילים). הלהקה מנגנת כל כורוס קצת אחרת, והסולו לדוגמה נכתב על ידי האפליקציה.
      </p>
      {rangeSheet && <VocalRangeSheet low={profile.vocal_low} high={profile.vocal_high} onClose={() => setRangeSheet(false)} />}
    </main>
  );
}
