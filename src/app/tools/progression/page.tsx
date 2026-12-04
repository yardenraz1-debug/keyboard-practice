"use client";

// The progression helper: she writes a few chords, sees what each does in the key (degree, function,
// tension), and gets ideas for the next chord: to build up tension, keep it, or release it.

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { TopBar, btn, field } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { loadPref, savePref } from "@/lib/client/prefs";
import { SongPlayer } from "@/lib/client/songPlayer";
import { isChord } from "@/lib/chords";
import {
  ALL_KEYS,
  FUNC_HE,
  FUNC_HINT,
  GOAL_HE,
  analyze,
  detectKeys,
  endingCadence,
  keyChords,
  keyId,
  keyName,
  suggestNext,
  type Func,
  type Goal,
} from "@/lib/progression";

const FUNC_COLOR: Record<Func, string> = { T: "#2f9e6b", S: "#d4911a", D: "#d0465a", X: "#8a8399" };
const GOALS: { goal: Goal; icon: string; hint: string }[] = [
  { goal: "build", icon: "⬆️", hint: "יותר ציפייה, רוצה להמשיך" },
  { goal: "keep", icon: "↔️", hint: "צבע אחר, אותה רמת מתח" },
  { goal: "release", icon: "⬇️", hint: "מנוחה, חזרה הביתה" },
];
const MAX = 16;

function usePlayer(p: SongPlayer) {
  return useSyncExternalStore(
    (cb) => p.onChange(cb),
    () => `${p.playing}|${p.index}`,
    () => "",
  );
}

export default function ProgressionPage() {
  const router = useRouter();
  const [chords, setChords] = useState<string[]>([]);
  const [keyPick, setKeyPick] = useState("auto");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [player] = useState(() => new SongPlayer([]));
  usePlayer(player);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore once
    setChords(loadPref<string[]>("tools.progression", []));
    setKeyPick(loadPref("tools.progressionKey", "auto"));
    player.setTempo(100, 4);
    return () => player.destroy();
  }, [player]);

  useEffect(() => {
    player.setChords(chords);
  }, [player, chords]);

  const change = (next: string[]) => {
    const list = next.slice(0, MAX);
    setChords(list);
    savePref("tools.progression", list);
  };
  const pickKey = (k: string) => {
    setKeyPick(k);
    savePref("tools.progressionKey", k);
  };

  const detected = useMemo(() => detectKeys(chords)[0].key, [chords]);
  const key = keyPick === "auto" ? detected : (ALL_KEYS.find((k) => keyId(k) === keyPick) ?? detected);
  const analyses = useMemo(() => chords.map((c) => analyze(c, key)), [chords, key]);
  const suggestions = useMemo(() => suggestNext(chords, key), [chords, key]);
  const cadence = useMemo(() => endingCadence(chords, key), [chords, key]);
  const palette = useMemo(() => keyChords(key), [key]);
  const playingAt = player.playing ? player.index : -1;
  const lastTension = analyses.length ? analyses[analyses.length - 1].tension : null;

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

      <section className="space-y-3 rounded-2xl bg-card p-3 ring-1 ring-line">
        {chords.length === 0 ? (
          <p className="p-2 text-center text-[15px] text-muted">בחרי או כתבי כמה אקורדים, ואציע מה יכול לבוא אחריהם: להגביר את המתח, לשמור עליו או להרפות.</p>
        ) : (
          <>
            <ol className="flex flex-wrap gap-1.5" dir="ltr">
              {chords.map((c, i) => {
                const a = analyses[i];
                return (
                  <li key={i} className="relative">
                    <button
                      onClick={() => void player.preview(c)}
                      className={`flex min-w-14 flex-col items-center rounded-xl border-b-4 px-2.5 pb-1 pt-1.5 ring-1 transition ${i === playingAt ? "bg-accent text-white ring-accent" : "bg-background ring-line"}`}
                      style={{ borderBottomColor: FUNC_COLOR[a.func] }}
                    >
                      <span className="text-lg font-bold leading-tight">{c}</span>
                      <span className={`text-xs ${i === playingAt ? "text-white/85" : "text-muted"}`}>{a.roman}</span>
                    </button>
                    <button
                      onClick={() => change(chords.filter((_, j) => j !== i))}
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-card text-xs text-muted ring-1 ring-line"
                      aria-label={`הסרת ${c}`}
                    >
                      ✕
                    </button>
                  </li>
                );
              })}
            </ol>

            <TensionGraph tensions={analyses.map((a) => a.tension)} funcs={analyses.map((a) => a.func)} labels={chords} active={playingAt} />

            {cadence && <p className="rounded-xl bg-accent-soft px-3 py-2 text-[15px]">🎯 הסיום: {cadence}</p>}
            {analyses.length > 0 && <p className="text-sm text-muted">{analyses[analyses.length - 1].note}</p>}

            <div className="flex flex-wrap gap-2">
              <button className={btn.primary + " px-4 py-2.5 text-[16px]"} onClick={() => (player.playing ? player.pause() : void player.play(0))}>
                {player.playing ? "⏸ עצירה" : "▶ נגני את המהלך"}
              </button>
              <button className={btn.ghost + " px-3 py-2.5"} onClick={() => change(chords.slice(0, -1))}>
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
      </section>

      {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}

      <section className="space-y-3">
        <h2 className="text-lg font-bold">{chords.length ? "מה יכול לבוא אחרי" : "איך להתחיל"}</h2>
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
                  {goal === "release" && lastTension === 0 ? "האקורד האחרון הוא הטוניקה: כבר במנוחה. אפשר לשמור על המתח או להגביר." : goal === "build" ? "כבר במתח גבוה: הצעד הטבעי הוא לשמור או להרפות." : "אין הצעה מתאימה כאן."}
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {list.map((s) => (
                    <li key={s.chord} className="flex items-center gap-2">
                      <div className="flex w-16 shrink-0 flex-col items-center rounded-xl border-b-4 bg-background py-1 ring-1 ring-line" style={{ borderBottomColor: FUNC_COLOR[s.analysis.func] }} dir="ltr">
                        <span className="text-lg font-bold leading-tight">{s.chord}</span>
                        <span className="text-xs text-muted">{s.analysis.roman}</span>
                      </div>
                      <p className="min-w-0 flex-1 text-[14px] leading-snug">
                        {s.reason}
                        {lastTension !== null && (
                          <span className="block text-xs text-muted">
                            מתח {lastTension} ← {s.analysis.tension}
                          </span>
                        )}
                      </p>
                      <button className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft" onClick={() => void player.preview(s.chord)} aria-label={`השמעת ${s.chord}`}>
                        ▶
                      </button>
                      <button className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-white" onClick={() => add(s.chord)} aria-label={`הוספת ${s.chord}`}>
                        ➕
                      </button>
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
          <div className="mb-1.5 text-sm text-muted">האקורדים של {keyName(key)}</div>
          <div className="flex flex-wrap gap-1.5" dir="ltr">
            {palette
              .filter((p) => p.group === "diatonic")
              .map((p) => (
                <PaletteChip key={p.chord} chord={p.chord} roman={analyze(p.chord, key).roman} func={analyze(p.chord, key).func} onAdd={add} />
              ))}
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-sm text-muted">צבעים נוספים: ספטאקורדים, השהיות, דומיננטות משניות ואקורדים מושאלים</div>
          <div className="flex flex-wrap gap-1.5" dir="ltr">
            {palette
              .filter((p) => p.group === "color")
              .map((p) => (
                <PaletteChip key={p.chord} chord={p.chord} roman={analyze(p.chord, key).roman} func={analyze(p.chord, key).func} onAdd={add} />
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

      <section className="space-y-1.5 rounded-2xl bg-card p-3 text-sm ring-1 ring-line">
        <h2 className="font-semibold">מה הצבעים אומרים</h2>
        {(["T", "S", "D", "X"] as Func[]).map((f) => (
          <div key={f} className="flex items-center gap-2">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: FUNC_COLOR[f] }} />
            <b>{FUNC_HE[f]}</b>
            <span className="text-muted">{FUNC_HINT[f]}</span>
          </div>
        ))}
        <p className="pt-1 text-muted">המספרים הרומיים הם המדרגה בסולם: I הוא הבית, V הדומיננטה. אות קטנה = מינור.</p>
      </section>
    </main>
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
