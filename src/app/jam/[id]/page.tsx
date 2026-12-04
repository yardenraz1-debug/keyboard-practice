"use client";

// Play-along: the band plays a tune's chords (piano, bass, drums, horns if she wants) while she sings and
// improvises. Key (with a suggestion for her range), tempo, feel, choruses, count-in and intro; hints for
// the chord playing now; example solos (one chorus then hers, trading fours, call and response);
// recording herself over the band and listening back. Her settings are kept per tune in her profile.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { HintsCard } from "@/components/jam/HintsCard";
import { ChartGrid, MixerSheet, NowPlaying, prettyChord } from "@/components/jam/JamParts";
import { SoloStrip } from "@/components/jam/SoloStrip";
import { TakeList, TakeSheet, takesChanged, type Take } from "@/components/jam/Takes";
import { VocalRangeSheet } from "@/components/jam/VocalRangeSheet";
import { btn, TopBar } from "@/components/ui";
import { DEFAULT_MIX, JamBand, loadBand, loadHorns, type BandSettings } from "@/lib/client/jam/band";
import { MicError, micSupported, PitchTracker } from "@/lib/client/jam/mic";
import { getProfile, setTuneSettings, useJamProfile, type JamProfile } from "@/lib/client/jam/profile";
import { MAX_SECONDS, recordingSupported, TakeRecorder } from "@/lib/client/jam/recorder";
import { loadPref, savePref } from "@/lib/client/prefs";
import { FEEL_HE, keyAfter, type Feel, type Tune } from "@/lib/jam/chart";
import { suggestSteps } from "@/lib/jam/hints";
import { SOLO_INST_HE, SOLO_MODE_HE, type SoloInst, type SoloMode } from "@/lib/jam/solo";
import { tuneById } from "@/lib/jam/standards";

interface Common {
  choruses?: number;
  countIn?: number;
  intro?: boolean;
  solo?: SoloMode;
  soloInst?: SoloInst;
  horns?: boolean;
  hints?: boolean;
}

function settingsFor(tune: Tune, profile: JamProfile): BandSettings {
  const saved = profile.tunes[tune.id] ?? loadPref<{ steps?: number; tempo?: number; feel?: string }>(`jam.${tune.id}`, {});
  const common = loadPref<Common>("jam.common", {});
  const feels: Feel[] = tune.beatsPerBar === 3 ? ["waltz"] : ["swing", "ballad", "bossa"];
  return {
    steps: saved.steps ?? 0,
    tempo: saved.tempo ?? tune.tempo,
    feel: feels.includes(saved.feel as Feel) ? (saved.feel as Feel) : tune.feel,
    choruses: common.choruses ?? 3,
    countIn: common.countIn ?? 1,
    intro: common.intro ?? true,
    solo: common.solo ?? "off",
    soloInst: common.soloInst ?? "sax",
    horns: common.horns ?? false,
    voice: profile.vocal_low !== null && profile.vocal_high !== null ? [profile.vocal_low, profile.vocal_high] : null,
    mix: { ...DEFAULT_MIX, ...loadPref("jam.mix", {}) },
  };
}

/** What the server draws (no phone storage there): the tune's own settings. */
function plainSettings(tune: Tune): BandSettings {
  return { steps: 0, tempo: tune.tempo, feel: tune.feel, choruses: 3, countIn: 1, intro: true, solo: "off", soloInst: "sax", horns: false, voice: null, mix: { ...DEFAULT_MIX } };
}

const noop = () => () => {};
/** A browser ability, false on the server and during hydration (so both draw the same). */
function useCan(check: () => boolean): boolean {
  return useSyncExternalStore(noop, check, () => false);
}

function save(tune: Tune, s: BandSettings) {
  const mine: { steps?: number; tempo?: number; feel?: string } = {};
  if (s.steps) mine.steps = s.steps;
  if (s.tempo !== tune.tempo) mine.tempo = s.tempo;
  if (s.feel !== tune.feel) mine.feel = s.feel;
  savePref(`jam.${tune.id}`, mine);
  const cur = getProfile().tunes[tune.id] ?? {};
  if (JSON.stringify(cur) !== JSON.stringify(mine)) setTuneSettings(tune.id, mine);
  const common = loadPref<Common>("jam.common", {});
  savePref("jam.common", { ...common, choruses: s.choruses, countIn: s.countIn, intro: s.intro, solo: s.solo, soloInst: s.soloInst, horns: s.horns });
  savePref("jam.mix", s.mix);
}

const CHORUSES: [number, string][] = [
  [1, "1"],
  [2, "2"],
  [3, "3"],
  [4, "4"],
  [0, "∞"],
];

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`shrink-0 rounded-full px-3.5 py-2 text-[15px] ring-1 transition ${on ? "bg-accent text-on-accent ring-accent" : "bg-card ring-line"}`}>
      {children}
    </button>
  );
}

function Stepper({ label, value, sub, onMinus, onPlus }: { label: string; value: React.ReactNode; sub?: React.ReactNode; onMinus: () => void; onPlus: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <div className="w-14 shrink-0 text-sm text-muted">{label}</div>
      <button onClick={onMinus} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xl active:scale-95" aria-label={`${label} פחות`}>
        −
      </button>
      <div className="min-w-0 flex-1 text-center">
        <div className="font-display text-2xl font-bold tabular-nums">{value}</div>
        {sub && <div className="text-xs text-muted">{sub}</div>}
      </div>
      <button onClick={onPlus} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xl active:scale-95" aria-label={`${label} יותר`}>
        +
      </button>
    </div>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

type RecState =
  | { phase: "idle" }
  | { phase: "starting" }
  | { phase: "recording"; since: number }
  | { phase: "saving" }
  | { phase: "error"; message: string; download?: { url: string; name: string } };

export default function JamTunePage() {
  const { id } = useParams<{ id: string }>();
  const tune = tuneById(id);
  const profile = useJamProfile();
  const [band, setBand] = useState<JamBand | null>(null);
  const [mixer, setMixer] = useState(false);
  const [rangeSheet, setRangeSheet] = useState(false);
  const [showHints, setShowHints] = useState(true);
  const [voice, setVoice] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [rec, setRec] = useState<RecState>({ phase: "idle" });
  const [recSeconds, setRecSeconds] = useState(0);
  const [newTake, setNewTake] = useState<Take | null>(null);
  const canMic = useCan(micSupported);
  const canRecord = useCan(recordingSupported);
  const tracker = useRef<PitchTracker | null>(null);
  const recorder = useRef<TakeRecorder | null>(null);

  useEffect(() => {
    if (!tune) return;
    const b = new JamBand(tune, settingsFor(tune, getProfile()));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one band per screen, made on the client
    setBand(b);
    setShowHints(loadPref<Common>("jam.common", {}).hints ?? true);
    // Start loading the sounds now, so the first ▶ is quick.
    void loadBand().catch(() => {});
    if (b.settings.solo !== "off" || b.settings.horns) void loadHorns().catch(() => {});
    const t = tracker;
    const r = recorder;
    return () => {
      b.destroy();
      t.current?.stop();
      r.current?.cleanup();
    };
  }, [tune]);

  // Her saved settings arrive from the server: use them (unless the band is already playing).
  const tuneSaved = tune ? JSON.stringify(profile.tunes[tune.id] ?? null) : "";
  const range = profile.vocal_low !== null && profile.vocal_high !== null ? ([profile.vocal_low, profile.vocal_high] as [number, number]) : null;
  const rangeKey = range ? `${range[0]}-${range[1]}` : "";
  useEffect(() => {
    if (!band || !tune) return;
    const s = settingsFor(tune, getProfile());
    const change: Partial<BandSettings> = { voice: s.voice };
    if (!band.playing && tuneSaved !== "null") Object.assign(change, { steps: s.steps, tempo: s.tempo, feel: s.feel });
    band.update(change);
  }, [band, tune, tuneSaved, rangeKey]);

  useSyncExternalStore(
    (cb) => (band ? band.subscribe(cb) : () => {}),
    () => band?.version ?? -1,
    () => -1,
  );

  const playing = !!band?.playing;
  const recording = rec.phase === "recording";

  // The recording ends when the band stops (end of the tune, or ⏹), or at the time limit.
  const finishRef = useRef<() => Promise<void>>(async () => {});
  // What happens when a recording ends: save it, or offer it for download if saving fails.
  useEffect(() => {
    finishRef.current = async () => {
      const r = recorder.current;
      if (!r || !band || !tune) return;
      setRec({ phase: "saving" });
      const take = await r.stop();
      if (!take || take.seconds < 2) {
        setRec({ phase: "error", message: take ? "ההקלטה קצרה מדי" : "לא נשמע כלום בהקלטה" });
        return;
      }
      const meta = { tune_id: tune.id, title: tune.title, key: keyAfter(tune, band.settings.steps), tempo: band.settings.tempo, feel: band.settings.feel, seconds: take.seconds, offset_ms: take.offsetMs };
      try {
        const res = await fetch("/api/jam/takes", { method: "POST", headers: { "Content-Type": take.mime, "X-Take": encodeURIComponent(JSON.stringify(meta)) }, body: take.blob });
        const data = (await res.json().catch(() => ({}))) as { take?: Take; error?: string };
        if (!res.ok || !data.take) throw new Error(data.error || "השמירה לא הצליחה");
        setNewTake(data.take);
        takesChanged();
        setRec({ phase: "idle" });
      } catch (e) {
        // Not saved (offline...): she can still download it from here.
        const ext = take.mime.includes("mp4") ? "m4a" : take.mime.split("/")[1];
        setRec({ phase: "error", message: `${(e as Error).message}.`, download: { url: URL.createObjectURL(take.blob), name: `${tune.title}.${ext}` } });
      }
    };
  });
  useEffect(() => {
    if (!recording || playing) return;
    void finishRef.current();
  }, [recording, playing]);
  useEffect(() => {
    if (rec.phase !== "recording") return;
    const since = rec.since;
    const t = setInterval(() => {
      const secs = (performance.now() - since) / 1000;
      setRecSeconds(secs);
      if (secs >= MAX_SECONDS) band?.stop();
    }, 250);
    return () => clearInterval(t);
  }, [rec, band]);

  if (!tune) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-8">
        <TopBar back="/jam" title="🎤 אלתור ושירה" />
        <p className="py-10 text-center text-muted">השיר לא נמצא</p>
        <Link href="/jam" className={btn.soft + " w-full"}>
          לכל השירים
        </Link>
      </main>
    );
  }

  const s = band?.settings ?? plainSettings(tune);
  const pos = band?.pos;
  const change = (c: Partial<BandSettings>) => {
    if (!band) return;
    band.update(c);
    save(tune, band.settings);
  };
  const feels: Feel[] = tune.beatsPerBar === 3 ? ["waltz"] : ["swing", "ballad", "bossa"];
  const stepsLabel =
    s.steps === 0 ? (
      "הסולם המקורי"
    ) : (
      <>
        <span dir="ltr">{`${s.steps > 0 ? "+" : ""}${s.steps}`}</span> חצאי טון מהמקור (<span dir="ltr">{prettyChord(tune.key)}</span>)
      </>
    );
  const suggestion = range ? suggestSteps(tune, range[0], range[1]) : null;

  const toggleHints = () => {
    const v = !showHints;
    setShowHints(v);
    savePref("jam.common", { ...loadPref<Common>("jam.common", {}), hints: v });
  };

  const listen = async () => {
    setMicError(null);
    if (listening) {
      tracker.current?.stop();
      setListening(false);
      setVoice(null);
      return;
    }
    const t = tracker.current ?? new PitchTracker();
    tracker.current = t;
    t.onHeard((h) => setVoice(h.midi));
    try {
      await t.start();
      setListening(true);
    } catch (e) {
      setMicError(e instanceof MicError ? e.message : "לא הצלחתי לפתוח את המיקרופון");
    }
  };

  const startRecording = async () => {
    if (!band || rec.phase === "starting" || rec.phase === "recording" || rec.phase === "saving") return;
    setRec({ phase: "starting" });
    setNewTake(null);
    if (listening) {
      tracker.current?.stop();
      setListening(false);
      setVoice(null);
    }
    const r = recorder.current ?? new TakeRecorder();
    recorder.current = r;
    try {
      await r.prepare();
      if (band.playing) band.stop();
      await band.play();
      await r.start();
      setRecSeconds(0);
      setRec({ phase: "recording", since: performance.now() });
    } catch (e) {
      r.cleanup();
      band.stop();
      setRec({ phase: "error", message: e instanceof MicError ? e.message : "ההקלטה לא התחילה" });
    }
  };

  const mainButton = () => {
    if (recording) band?.stop();
    else band?.toggle();
  };

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-32 safe-bottom land:max-w-3xl">
      <TopBar back="/jam" title={<span dir="auto">{tune.title}</span>}>
        <button onClick={() => setMixer(true)} className="flex h-11 w-11 items-center justify-center rounded-full text-xl active:bg-accent-soft" aria-label="עוצמות">
          🎚️
        </button>
      </TopBar>

      {band && pos && <NowPlaying pos={pos} bars={band.bars.length} beatsPerBar={tune.beatsPerBar} total={s.choruses} />}

      {band && playing && s.solo !== "off" && <SoloStrip band={band} mode={s.solo} inst={s.soloInst} beatsPerBar={tune.beatsPerBar} />}

      {showHints ? (
        <div className="space-y-1">
          <HintsCard chord={pos?.chord ?? null} next={pos?.next ?? null} range={range} voice={voice} listening={listening} onListen={canMic && !recording ? listen : null} />
          {micError && <p className="px-1 text-sm text-red-700">{micError}</p>}
          <button className="w-full text-center text-xs text-muted underline" onClick={toggleHints}>
            להסתיר את הרמזים
          </button>
        </div>
      ) : (
        <button className={btn.ghost + " w-full"} onClick={toggleHints}>
          💡 להראות רמזים לאלתור
        </button>
      )}

      <section className="rounded-2xl bg-card p-3 ring-1 ring-line">
        {band && <ChartGrid bars={band.bars} current={pos?.bar ?? -1} start={band.startBar} playing={playing && pos?.kind !== "count"} onTap={(i) => !recording && band.jumpTo(i)} />}
        <div className="mt-2 text-center text-xs text-muted">{recording ? "בזמן הקלטה הלהקה מנגנת עד הסוף" : playing ? "לחיצה על תיבה קופצת אליה" : "לחיצה על תיבה: להתחיל ממנה"}</div>
      </section>

      <section className="space-y-4 rounded-2xl bg-card p-4 ring-1 ring-line">
        <Stepper
          label="סולם"
          value={<span dir="ltr">{prettyChord(keyAfter(tune, s.steps))}</span>}
          sub={stepsLabel}
          onMinus={() => change({ steps: Math.max(-7, s.steps - 1) })}
          onPlus={() => change({ steps: Math.min(7, s.steps + 1) })}
        />
        {suggestion ? (
          suggestion.steps !== s.steps ? (
            <button className="w-full rounded-xl bg-good-soft px-3 py-2 text-sm" onClick={() => change({ steps: suggestion.steps })}>
              🎙️ מתאים לטווח שלך: <span dir="ltr" className="font-semibold">{prettyChord(keyAfter(tune, suggestion.steps))}</span> - להחליף
            </button>
          ) : (
            <div className="text-center text-sm text-good">🎙️ הסולם הזה מתאים לטווח שלך</div>
          )
        ) : (
          <button className="w-full text-center text-sm text-accent underline" onClick={() => setRangeSheet(true)}>
            🎙️ למצוא את הטווח שלי ולקבל סולם מתאים
          </button>
        )}
        <Stepper
          label="טמפו"
          value={s.tempo}
          sub={s.tempo === tune.tempo ? "BPM (המקורי)" : `BPM (מקור: ${tune.tempo})`}
          onMinus={() => change({ tempo: Math.max(40, s.tempo - 4) })}
          onPlus={() => change({ tempo: Math.min(260, s.tempo + 4) })}
        />
        <input type="range" min={40} max={260} step={1} value={s.tempo} onChange={(e) => change({ tempo: Number(e.target.value) })} className="w-full accent-[var(--accent)]" dir="ltr" aria-label="טמפו" />
        {(s.steps !== 0 || s.tempo !== tune.tempo) && (
          <button className="w-full text-center text-sm text-accent underline" onClick={() => change({ steps: 0, tempo: tune.tempo })}>
            חזרה לסולם ולטמפו המקוריים
          </button>
        )}
      </section>

      <section className="space-y-3 rounded-2xl bg-card p-4 ring-1 ring-line">
        <div className="font-semibold">🎷 סולו לדוגמה</div>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(SOLO_MODE_HE) as SoloMode[]).map((m) => (
            <Chip key={m} on={s.solo === m} onClick={() => change({ solo: m })}>
              {SOLO_MODE_HE[m]}
            </Chip>
          ))}
        </div>
        {s.solo !== "off" && (
          <>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(SOLO_INST_HE) as SoloInst[]).map((k) => (
                <Chip key={k} on={s.soloInst === k} onClick={() => change({ soloInst: k })}>
                  {SOLO_INST_HE[k]}
                </Chip>
              ))}
            </div>
            <p className="text-sm text-muted">
              {s.solo === "example" && (s.choruses === 1 ? "הסולו לוקח את הכורוס היחיד. כדאי לבחור 2 כורוסים ומעלה כדי שיישאר לך תור." : "בכורוס הראשון הכלי מנגן סולו שהאפליקציה כתבה, ומהשני זה התור שלך.")}
              {s.solo === "trade" && "4 תיבות הכלי, 4 תיבות את, וכך הלאה. כמו 'טרייד' בהופעת ג'אז."}
              {s.solo === "call" && `הכלי מנגן משפט קצר של 2 תיבות, ואת שרה אותו בחזרה ב-2 התיבות הבאות.${range ? " המשפטים בטווח שלך." : ""}`}
            </p>
          </>
        )}
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={s.horns} onChange={(e) => change({ horns: e.target.checked })} className="h-5 w-5 accent-[var(--accent)]" />
          <span>כלי נשיפה ברקע: סקסופון וחצוצרה מחזיקים את הצלילים המנחים</span>
        </label>
      </section>

      <section className="space-y-3 rounded-2xl bg-card p-4 ring-1 ring-line">
        {feels.length > 1 && (
          <div className="space-y-1.5">
            <div className="text-sm text-muted">סגנון</div>
            <div className="flex flex-wrap gap-2">
              {feels.map((f) => (
                <Chip key={f} on={s.feel === f} onClick={() => change({ feel: f })}>
                  {FEEL_HE[f]}
                </Chip>
              ))}
            </div>
          </div>
        )}
        <div className="space-y-1.5">
          <div className="text-sm text-muted">כמה פעמים (כורוסים)</div>
          <div className="flex flex-wrap gap-2">
            {CHORUSES.map(([n, label]) => (
              <Chip key={n} on={s.choruses === n} onClick={() => change({ choruses: n })}>
                {label}
              </Chip>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="text-sm text-muted">לפני שמתחילים</div>
          <div className="flex flex-wrap gap-2">
            <Chip on={s.countIn === 0} onClick={() => change({ countIn: 0 })}>
              בלי ספירה
            </Chip>
            <Chip on={s.countIn === 1} onClick={() => change({ countIn: 1 })}>
              ספירה של תיבה
            </Chip>
            <Chip on={s.countIn === 2} onClick={() => change({ countIn: 2 })}>
              2 תיבות
            </Chip>
          </div>
          <label className="flex items-center gap-2 pt-1">
            <input type="checkbox" checked={s.intro} onChange={(e) => change({ intro: e.target.checked })} className="h-5 w-5 accent-[var(--accent)]" />
            <span>פתיחה: הלהקה מנגנת את 4 התיבות האחרונות, כדי לשמוע את הסולם</span>
          </label>
        </div>
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">📼 ההקלטות שלי בשיר הזה</h2>
          <Link href="/jam/takes" className="text-sm text-accent underline">
            כל ההקלטות
          </Link>
        </div>
        <TakeList tune={tune.id} empty={<p className="text-sm text-muted">עוד אין. לוחצים ⏺ למטה, שרים עם הלהקה, ושומעים אחר כך. עם אוזניות זה יוצא הכי טוב.</p>} />
      </section>

      {tune.about && <p className="px-1 text-sm text-muted">{tune.about}</p>}

      <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center bg-gradient-to-t from-background via-background/90 to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-6">
        <div className="w-full max-w-md space-y-2">
          {rec.phase === "error" && (
            <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200">
              {rec.message}{" "}
              {rec.download && (
                <a className="underline" href={rec.download.url} download={rec.download.name}>
                  להוריד את ההקלטה
                </a>
              )}
              <button className="ms-2 underline" onClick={() => setRec({ phase: "idle" })}>
                סגירה
              </button>
            </div>
          )}
          {recording && (
            <div className="flex items-center justify-center gap-2 text-sm font-medium text-red-700">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-600" /> מקליטה {clock(recSeconds)}
            </div>
          )}
          <div className="flex gap-2">
            {canRecord && !playing && rec.phase !== "saving" && rec.phase !== "starting" && (
              <button onClick={startRecording} disabled={!band} className="flex h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-card px-4 font-semibold text-red-700 ring-1 ring-red-200 active:scale-[0.98]">
                ⏺ הקלטה
              </button>
            )}
            <button onClick={mainButton} disabled={!band || rec.phase === "saving" || rec.phase === "starting"} className={btn.primary + " flex-1 text-lg"}>
              {rec.phase === "starting" ? "מתחילים..." : rec.phase === "saving" ? "שומרת את ההקלטה..." : recording ? "⏹ סיום הקלטה" : playing ? "⏹ עצירה" : pos && pos.bar > 0 ? `▶ נגנו מתיבה ${pos.bar + 1}` : "▶ נגנו"}
            </button>
          </div>
        </div>
      </div>

      {mixer && band && <MixerSheet mix={s.mix} onChange={(m) => change({ mix: { ...s.mix, ...m } })} onClose={() => setMixer(false)} />}
      {rangeSheet && <VocalRangeSheet low={profile.vocal_low} high={profile.vocal_high} onClose={() => setRangeSheet(false)} />}
      {newTake && (
        <TakeSheet
          take={newTake}
          onClose={() => setNewTake(null)}
          onChanged={() => takesChanged()}
          onDeleted={() => {
            setNewTake(null);
            takesChanged();
          }}
        />
      )}
    </main>
  );
}
