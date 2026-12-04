"use client";

// The progression helper: she writes a few chords, picks a style (pop, rock, blues, jazz, gospel and soul,
// Mizrahi and flamenco), sees what each chord does in the key (degree, function, tension) and which famous
// progression it is, gets ideas for the next chord (build up tension, keep it, release it), swaps a chord
// for a substitute, or starts from a famous progression.

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { Sheet } from "@/components/Sheet";
import { TopBar, btn, field } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { loadPref, savePref } from "@/lib/client/prefs";
import { SongPlayer } from "@/lib/client/songPlayer";
import { isChord } from "@/lib/chords";
import { circlePos } from "@/lib/theory";
import {
  ALL_KEYS,
  FUNC_HE,
  FUNC_HINT,
  GOAL_HE,
  PATTERNS,
  STYLES,
  analyze,
  detectKeys,
  endingCadence,
  findPatterns,
  keyChords,
  keyId,
  keyName,
  patternChords,
  prettyRoman,
  substitutes,
  suggestNext,
  type Func,
  type Goal,
  type Key,
  type Pattern,
  type Style,
} from "@/lib/progression";

const FUNC_COLOR: Record<Func, string> = { T: "#2f9e6b", S: "#d4911a", D: "#d0465a", X: "#8a8399" };
const GOALS: { goal: Goal; icon: string; hint: string }[] = [
  { goal: "build", icon: "⬆️", hint: "יותר ציפייה, רוצה להמשיך" },
  { goal: "keep", icon: "↔️", hint: "צבע אחר, אותה רמת מתח" },
  { goal: "release", icon: "⬇️", hint: "מנוחה, חזרה הביתה" },
];
const MAX = 24;

function usePlayer(p: SongPlayer) {
  return useSyncExternalStore(
    (cb) => p.onChange(cb),
    () => `${p.playing}|${p.index}|${p.chords.join(",")}`,
    () => "",
  );
}

export default function ProgressionPage() {
  const router = useRouter();
  const [chords, setChords] = useState<string[]>([]);
  const [history, setHistory] = useState<string[][]>([]);
  const [keyPick, setKeyPick] = useState("auto");
  const [style, setStyle] = useState<Style>("basic");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [allStyles, setAllStyles] = useState(false);
  const [player] = useState(() => new SongPlayer([]));
  const [demo] = useState(() => new SongPlayer([]));
  usePlayer(player);
  usePlayer(demo);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore once
    setChords(loadPref<string[]>("tools.progression", []));
    setKeyPick(loadPref("tools.progressionKey", "auto"));
    setStyle(loadPref<Style>("tools.progressionStyle", "basic"));
    player.setTempo(100, 4);
    demo.setTempo(110, 4);
    return () => {
      player.destroy();
      demo.destroy();
    };
  }, [player, demo]);

  useEffect(() => {
    player.setChords(chords);
  }, [player, chords]);

  const change = (next: string[]) => {
    const list = next.slice(0, MAX);
    setHistory((h) => [...h.slice(-29), chords]);
    setChords(list);
    savePref("tools.progression", list);
  };
  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setChords(prev);
    savePref("tools.progression", prev);
  };
  const pickKey = (k: string) => {
    setKeyPick(k);
    savePref("tools.progressionKey", k);
  };
  const pickStyle = (s: Style) => {
    setStyle(s);
    savePref("tools.progressionStyle", s);
  };

  const detected = useMemo(() => detectKeys(chords, style)[0].key, [chords, style]);
  const key: Key = keyPick === "auto" ? detected : (ALL_KEYS.find((k) => keyId(k) === keyPick) ?? detected);
  const analyses = useMemo(() => chords.map((c) => analyze(c, key, style)), [chords, key, style]);
  const suggestions = useMemo(() => suggestNext(chords, key, style), [chords, key, style]);
  const cadence = useMemo(() => endingCadence(chords, key, style), [chords, key, style]);
  const patterns = useMemo(() => findPatterns(chords, key, style), [chords, key, style]);
  const palette = useMemo(() => keyChords(key, style), [key, style]);
  const styleInfo = STYLES.find((s) => s.id === style)!;
  const playingAt = player.playing ? player.index : -1;
  const lastTension = analyses.length ? analyses[analyses.length - 1].tension : null;
  const library = useMemo(() => {
    // Patterns that belong to the style first (its own idioms before shared ones).
    const mine = PATTERNS.filter((p) => p.styles.includes(style)).sort((a, b) => Number(b.styles[0] === style) - Number(a.styles[0] === style));
    return allStyles ? [...mine, ...PATTERNS.filter((p) => !p.styles.includes(style))] : mine;
  }, [style, allStyles]);

  const add = (c: string) => {
    if (chords.length >= MAX) return setError(`עד ${MAX} אקורדים במהלך`);
    setError(null);
    change([...chords, c]);
    void player.preview(c);
  };

  const addTyped = () => {
    const words = text.trim().split(/[\s,|]+/).filter(Boolean);
    if (!words.length) return;
    const bad = words.filter((w) => !isChord(w));
    if (bad.length) return setError(`לא הבנתי: ${bad.join(", ")}. כותבים באותיות לועזיות, למשל Am, F#m7, Bb, Gsus4`);
    setError(null);
    change([...chords, ...words]);
    setText("");
  };

  const playDemo = (list: string[]) => {
    if (demo.playing && demo.chords.join() === list.join()) return demo.pause();
    player.pause();
    demo.setChords(list);
    void demo.play(0);
  };

  async function saveAsSong() {
    setSaving(true);
    setError(null);
    try {
      const r = await api<{ song: { id: string } }>("/api/songs", { body: { text: chords.join("   "), title: `מהלך: ${chords.slice(0, 6).join(" ")}${chords.length > 6 ? "..." : ""}` } });
      router.push(`/song/${r.song.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "השמירה נכשלה");
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-8 safe-bottom land:max-w-3xl">
      <TopBar back="/" title="🔀 עוזר מהלך אקורדים" />

      <section className="space-y-1.5">
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
          {STYLES.map((s) => (
            <button
              key={s.id}
              onClick={() => pickStyle(s.id)}
              className={`shrink-0 rounded-full px-3 py-2 text-[15px] ring-1 transition ${s.id === style ? "bg-accent text-on-accent ring-accent" : "bg-card ring-line"}`}
            >
              {s.icon} {s.he}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted">{styleInfo.about}</p>
      </section>

      <section className="space-y-3 rounded-2xl bg-card p-3 ring-1 ring-line">
        {chords.length === 0 ? (
          <p className="p-2 text-center text-[15px] text-muted">בחרי או כתבי כמה אקורדים, או התחילי ממהלך מפורסם למטה. אציע מה יכול לבוא אחריהם: להגביר את המתח, לשמור עליו או להרפות.</p>
        ) : (
          <>
            <ol className="flex flex-wrap gap-1.5" dir="ltr">
              {chords.map((c, i) => {
                const a = analyses[i];
                return (
                  <li key={i}>
                    <button
                      onClick={() => {
                        setOpen(i);
                        void player.preview(c);
                      }}
                      className={`flex min-w-14 flex-col items-center rounded-xl border-b-4 px-2.5 pb-1 pt-1.5 ring-1 transition ${i === playingAt ? "bg-accent text-on-accent ring-accent" : "bg-background ring-line"}`}
                      style={{ borderBottomColor: FUNC_COLOR[a.func] }}
                    >
                      <span className="text-lg font-bold leading-tight">{c}</span>
                      <span className={`text-xs ${i === playingAt ? "text-on-accent/85" : "text-muted"}`}>{a.roman}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <p className="text-xs text-muted">לחיצה על אקורד: מה הוא עושה, ובמה אפשר להחליף אותו</p>

            <TensionGraph tensions={analyses.map((a) => a.tension)} funcs={analyses.map((a) => a.func)} labels={chords} active={playingAt} />

            {(patterns.found.length > 0 || patterns.continuing.length > 0) && (
              <div className="space-y-1.5 rounded-xl bg-accent-soft px-3 py-2 text-[15px]">
                {patterns.found.map((m) => (
                  <div key={m.pattern.id}>
                    🎯 זיהיתי: <b>{m.pattern.he}</b> <span className="text-muted" dir="ltr">({m.pattern.en})</span>
                  </div>
                ))}
                {patterns.continuing
                  .filter((m) => !patterns.found.some((f) => f.pattern.id === m.pattern.id) || m.pattern.loop)
                  .filter((m) => !patterns.found.length || m.length >= 3)
                  .slice(0, 2)
                  .map((m) => (
                    <div key={`c-${m.pattern.id}`} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1">
                        {m.full ? "🔁" : "➡️"} {m.full ? "להמשיך את " : /^[\u0590-\u05FF]/.test(m.pattern.he) ? "בדרך ל" : "בדרך ל-"}<b>{m.pattern.he}</b>: הבא{" "}
                        <b dir="ltr">{m.next}</b> <span className="text-muted">({m.nextRoman})</span>
                      </span>
                      <button className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card" onClick={() => void player.preview(m.next!)} aria-label={`השמעת ${m.next}`}>
                        ▶
                      </button>
                      <button className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent" onClick={() => add(m.next!)} aria-label={`הוספת ${m.next}`}>
                        ➕
                      </button>
                    </div>
                  ))}
              </div>
            )}
            {cadence && <p className="rounded-xl bg-accent-soft px-3 py-2 text-[15px]">🏁 הסיום: {cadence}</p>}

            <div className="flex flex-wrap gap-2">
              <button
                className={btn.primary + " px-4 py-2.5 text-[16px]"}
                onClick={() => {
                  if (player.playing) return player.pause();
                  demo.pause();
                  void player.play(0);
                }}
              >
                {player.playing ? "⏸ עצירה" : "▶ נגני את המהלך"}
              </button>
              <button className={btn.ghost + " px-3 py-2.5"} disabled={!history.length} onClick={undo}>
                ↶ ביטול
              </button>
              <button className={btn.ghost + " px-3 py-2.5"} onClick={() => change([])}>
                ניקוי
              </button>
              <button className={btn.ghost + " px-3 py-2.5"} disabled={saving} onClick={() => void saveAsSong()}>
                {saving ? "שומרת..." : "💾 שמירה כשיר"}
              </button>
            </div>
          </>
        )}
      </section>

      <section className="flex items-center gap-2">
        <label htmlFor="key" className="shrink-0 font-semibold">
          סולם:
        </label>
        <select id="key" className={field + " py-2.5"} value={keyPick} onChange={(e) => pickKey(e.target.value)}>
          <option value="auto">{chords.length ? `${keyName(detected)} (זוהה לפי האקורדים)` : "אוטומטי, לפי האקורדים"}</option>
          {ALL_KEYS.map((k) => (
            <option key={keyId(k)} value={keyId(k)}>
              {keyName(k)}
            </option>
          ))}
        </select>
        <button
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xl"
          aria-label="הסולם במעגל הקווינטות"
          onClick={() => {
            savePref("tools.circle", { pos: circlePos(key.tonic, key.minor), minor: key.minor, flats: false });
            router.push("/tools/circle");
          }}
        >
          🎡
        </button>
      </section>

      {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}

      <section className="space-y-3">
        <h2 className="text-lg font-bold">
          {chords.length ? "מה יכול לבוא אחרי" : "איך להתחיל"} <span className="text-sm font-normal text-muted">בסגנון {styleInfo.he}</span>
        </h2>
        {GOALS.map(({ goal, icon, hint }) => {
          const list = suggestions[goal];
          return (
            <div key={goal} className="space-y-2 rounded-2xl bg-card p-3 ring-1 ring-line">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-bold">
                  {icon} {GOAL_HE[goal]}
                </h3>
                <span className="text-xs text-muted">{hint}</span>
              </div>
              {list.length === 0 ? (
                <p className="text-sm text-muted">
                  {goal === "release" && lastTension !== null && lastTension <= 0.5 ? "האקורד האחרון הוא הטוניקה: כבר במנוחה. אפשר לשמור על המתח או להגביר." : goal === "build" ? "כבר במתח גבוה: הצעד הטבעי הוא לשמור או להרפות." : "אין הצעה מתאימה כאן."}
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {list.map((s) => (
                    <li key={s.chord} className="flex items-center gap-2">
                      <ChordBadge chord={s.chord} roman={s.analysis.roman} func={s.analysis.func} />
                      <p className="min-w-0 flex-1 text-[14px] leading-snug">
                        {s.reason}
                        <span className="block text-xs text-muted">
                          {lastTension !== null && (
                            <>
                              מתח {lastTension} ← {s.analysis.tension}
                            </>
                          )}
                          {s.pattern && <span className="ms-1.5 rounded-full bg-accent-soft px-1.5 py-0.5 text-accent">🎯 {s.pattern}</span>}
                        </span>
                      </p>
                      <RoundButton label={`השמעת ${s.chord}`} onClick={() => void player.preview(s.chord)}>
                        ▶
                      </RoundButton>
                      <RoundButton label={`הוספת ${s.chord}`} onClick={() => add(s.chord)} primary>
                        ➕
                      </RoundButton>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">הוספת אקורד</h2>
        <div>
          <div className="mb-1.5 text-sm text-muted">
            האקורדים של {keyName(key)} בסגנון {styleInfo.he}
          </div>
          <div className="flex flex-wrap gap-1.5" dir="ltr">
            {palette
              .filter((p) => p.group === "diatonic")
              .map((p) => (
                <PaletteChip key={p.chord} chord={p.chord} roman={analyze(p.chord, key, style).roman} func={analyze(p.chord, key, style).func} onAdd={add} />
              ))}
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-sm text-muted">צבעים: {style === "jazz" || style === "soul" ? "תחליפי טריטון, מוקטני מעבר, דומיננטות משניות ומושאלים" : "ספטאקורדים, השהיות, דומיננטות משניות ואקורדים מושאלים"}</div>
          <div className="flex flex-wrap gap-1.5" dir="ltr">
            {palette
              .filter((p) => p.group === "color")
              .map((p) => (
                <PaletteChip key={p.chord} chord={p.chord} roman={analyze(p.chord, key, style).roman} func={analyze(p.chord, key, style).func} onAdd={add} />
              ))}
          </div>
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            addTyped();
          }}
        >
          <input className={field + " py-2.5"} dir="ltr" placeholder="Am  F  C  G" value={text} onChange={(e) => setText(e.target.value)} autoCapitalize="none" autoCorrect="off" enterKeyHint="done" />
          <button className={btn.soft + " shrink-0 py-2.5"} type="submit">
            הוספה
          </button>
        </form>
      </section>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">📚 מהלכים מפורסמים</h2>
          <button className="text-sm text-accent" onClick={() => setAllStyles((v) => !v)}>
            {allStyles ? `רק ${styleInfo.he}` : "כל הסגנונות"}
          </button>
        </div>
        <p className="text-sm text-muted">ב{keyName(key)}. אפשר לשמוע, להתחיל מהם, או להוסיף בסוף המהלך שלך.</p>
        <div className="space-y-2 land:grid land:grid-cols-2 land:gap-2 land:space-y-0">
          {library.map((p) => (
            <PatternCard
              key={p.id}
              p={p}
              chords={patternChords(p, key)}
              playing={demo.playing && demo.chords.join() === patternChords(p, key).join()}
              onPlay={() => playDemo(patternChords(p, key))}
              onUse={() => change(patternChords(p, key))}
              onAppend={() => change([...chords, ...patternChords(p, key)])}
              hasChords={chords.length > 0}
            />
          ))}
        </div>
      </section>

      <section className="space-y-1.5 rounded-2xl bg-card p-3 text-sm ring-1 ring-line">
        <h2 className="font-semibold">מה הצבעים אומרים</h2>
        {(["T", "S", "D", "X"] as Func[]).map((f) => (
          <div key={f} className="flex items-center gap-2">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: FUNC_COLOR[f] }} />
            <b>{FUNC_HE[f]}</b>
            <span className="text-muted">{FUNC_HINT[f]}</span>
          </div>
        ))}
        <p className="pt-1 text-muted">המספרים הרומיים הם המדרגה בסולם: I הוא הבית, V הדומיננטה. אות קטנה = מינור, ♭ = חצי טון נמוך מהסולם, ° = מוקטן, ø = חצי מוקטן.</p>
      </section>

      {open !== null && chords[open] && (
        <ChordSheet
          chord={chords[open]}
          index={open}
          keyName={keyName(key)}
          analysis={analyses[open]}
          subs={substitutes(chords[open], key, style, chords[open + 1])}
          onClose={() => setOpen(null)}
          onPlay={(list) => playDemo(list)}
          onPreview={(c) => void player.preview(c)}
          onReplace={(list) => {
            change([...chords.slice(0, open), ...list, ...chords.slice(open + 1)]);
            setOpen(null);
          }}
          onInsert={(list) => {
            change([...chords.slice(0, open), ...list, ...chords.slice(open)]);
            setOpen(null);
          }}
          onRemove={() => {
            change(chords.filter((_, j) => j !== open));
            setOpen(null);
          }}
        />
      )}
    </main>
  );
}

function RoundButton({ label, onClick, primary, children }: { label: string; onClick: () => void; primary?: boolean; children: ReactNode }) {
  return (
    <button className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${primary ? "bg-accent text-on-accent" : "bg-accent-soft"}`} onClick={onClick} aria-label={label}>
      {children}
    </button>
  );
}

function ChordBadge({ chord, roman, func }: { chord: string; roman: string; func: Func }) {
  return (
    <div className="flex min-w-16 shrink-0 flex-col items-center rounded-xl border-b-4 bg-background px-1.5 py-1 ring-1 ring-line" style={{ borderBottomColor: FUNC_COLOR[func] }} dir="ltr">
      <span className="text-lg font-bold leading-tight">{chord}</span>
      <span className="text-xs text-muted">{roman}</span>
    </div>
  );
}

function PaletteChip({ chord, roman, func, onAdd }: { chord: string; roman: string; func: Func; onAdd: (c: string) => void }) {
  return (
    <button onClick={() => onAdd(chord)} className="flex min-w-13 flex-col items-center rounded-xl border-b-4 bg-card px-2 pb-0.5 pt-1 ring-1 ring-line active:bg-accent-soft" style={{ borderBottomColor: FUNC_COLOR[func] }}>
      <span className="font-bold leading-tight">{chord}</span>
      <span className="text-[11px] text-muted">{roman}</span>
    </button>
  );
}

function PatternCard({ p, chords, playing, onPlay, onUse, onAppend, hasChords }: { p: Pattern; chords: string[]; playing: boolean; onPlay: () => void; onUse: () => void; onAppend: () => void; hasChords: boolean }) {
  const icons = p.styles.map((s) => STYLES.find((x) => x.id === s)!.icon).join("");
  return (
    <div className="space-y-1.5 rounded-2xl bg-card p-3 ring-1 ring-line">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-bold">
            {p.he} <span className="text-sm">{icons}</span>
          </div>
          <div className="text-xs text-muted" dir="ltr">
            {p.steps.map(prettyRoman).join(" - ")}
          </div>
        </div>
        <button className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${playing ? "bg-accent text-on-accent" : "bg-accent-soft"}`} onClick={onPlay} aria-label={`השמעת ${p.he}`}>
          {playing ? "⏸" : "▶"}
        </button>
      </div>
      <div className="font-semibold" dir="ltr">
        {chords.join("  ")}
      </div>
      <p className="text-[14px] leading-snug text-muted">
        {p.about}
        {p.example && <span className="block text-xs">למשל: {p.example}</span>}
      </p>
      <div className="flex gap-2">
        <button className={btn.soft + " flex-1 py-2 text-[15px]"} onClick={onUse}>
          להתחיל מזה
        </button>
        {hasChords && (
          <button className={btn.ghost + " flex-1 py-2 text-[15px]"} onClick={onAppend}>
            ➕ בסוף המהלך
          </button>
        )}
      </div>
    </div>
  );
}

function ChordSheet({
  chord,
  index,
  keyName: kn,
  analysis,
  subs,
  onClose,
  onPlay,
  onPreview,
  onReplace,
  onInsert,
  onRemove,
}: {
  chord: string;
  index: number;
  keyName: string;
  analysis: ReturnType<typeof analyze>;
  subs: ReturnType<typeof substitutes>;
  onClose: () => void;
  onPlay: (list: string[]) => void;
  onPreview: (c: string) => void;
  onReplace: (list: string[]) => void;
  onInsert: (list: string[]) => void;
  onRemove: () => void;
}) {
  const replace = subs.filter((s) => s.mode === "replace");
  const before = subs.filter((s) => s.mode === "before");
  return (
    <Sheet title={<span dir="ltr">{chord}</span>} onClose={onClose}>
      <div className="space-y-4 safe-bottom">
        <div className="rounded-2xl bg-card p-3 ring-1 ring-line">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full" style={{ background: FUNC_COLOR[analysis.func] }} />
            <b>{analysis.roman}</b>
            <span className="text-muted">
              ב{kn} · {FUNC_HE[analysis.func]} · מתח {analysis.tension}
            </span>
          </div>
          <p className="mt-1 text-[15px]">{analysis.note}</p>
          <div className="mt-2 flex gap-2">
            <button className={btn.soft + " flex-1 py-2"} onClick={() => onPreview(chord)}>
              ▶ השמעה
            </button>
            <button className={btn.danger + " flex-1 py-2"} onClick={onRemove}>
              🗑 הסרה
            </button>
          </div>
        </div>

        {replace.length > 0 && (
          <div className="space-y-2">
            <h3 className="font-bold">⇄ להחליף ב...</h3>
            <ul className="space-y-1.5">
              {replace.map((s) => (
                <SubRow key={s.chords.join()} chords={s.chords} reason={s.reason} action="להחליף" onPlay={() => (s.chords.length > 1 ? onPlay(s.chords) : onPreview(s.chords[0]))} onUse={() => onReplace(s.chords)} />
              ))}
            </ul>
          </div>
        )}
        {before.length > 0 && (
          <div className="space-y-2">
            <h3 className="font-bold">⤵ להכניס לפניו</h3>
            <ul className="space-y-1.5">
              {before.map((s) => (
                <SubRow key={s.chords.join()} chords={s.chords} reason={s.reason} action="להכניס" onPlay={() => onPlay([...s.chords, chord])} onUse={() => onInsert(s.chords)} />
              ))}
            </ul>
          </div>
        )}
        <p className="text-xs text-muted">אקורד {index + 1} במהלך. אחרי שינוי אפשר לחזור אחורה עם ↶ ביטול.</p>
      </div>
    </Sheet>
  );
}

function SubRow({ chords, reason, action, onPlay, onUse }: { chords: string[]; reason: string; action: string; onPlay: () => void; onUse: () => void }) {
  return (
    <li className="flex items-center gap-2 rounded-xl bg-card p-2 ring-1 ring-line">
      <b className="min-w-16 shrink-0 text-center text-lg" dir="ltr">
        {chords.join(" ")}
      </b>
      <p className="min-w-0 flex-1 text-[14px] leading-snug">{reason}</p>
      <RoundButton label={`השמעת ${chords.join(" ")}`} onClick={onPlay}>
        ▶
      </RoundButton>
      <button className="shrink-0 rounded-full bg-accent px-3 py-2 text-sm font-medium text-on-accent" onClick={onUse}>
        {action}
      </button>
    </li>
  );
}

function TensionGraph({ tensions, funcs, labels, active }: { tensions: number[]; funcs: Func[]; labels: string[]; active: number }) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-xs text-muted">
        <span>גרף המתח</span>
        <span>0 = מנוחה · 10 = מתח שיא</span>
      </div>
      <div className="flex h-20 items-end gap-1 rounded-xl bg-background px-1.5 pt-1.5" dir="ltr">
        {tensions.map((t, i) => (
          <div key={i} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${labels[i]}: ${t}`}>
            <div className="rounded-t-md transition-all" style={{ height: `${Math.max(6, t * 10)}%`, background: FUNC_COLOR[funcs[i]], opacity: active === -1 || active === i ? 1 : 0.45 }} />
          </div>
        ))}
      </div>
    </div>
  );
}
