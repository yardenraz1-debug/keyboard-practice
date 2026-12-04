"use client";

// Play-along: the band plays a tune's chords (piano, bass, drums) while she sings and improvises.
// Key (to fit her voice), tempo, feel, how many choruses, count-in and intro; tap a bar to start there.
// Her choices are kept per tune on this phone.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ChartGrid, MixerSheet, NowPlaying, prettyChord } from "@/components/jam/JamParts";
import { btn, TopBar } from "@/components/ui";
import { DEFAULT_MIX, JamBand, loadBand, type BandSettings } from "@/lib/client/jam/band";
import { loadPref, savePref } from "@/lib/client/prefs";
import { FEEL_HE, keyAfter, type Feel, type Tune } from "@/lib/jam/chart";
import { tuneById } from "@/lib/jam/standards";

type Saved = Partial<Omit<BandSettings, "mix">>;

function settingsFor(tune: Tune): BandSettings {
  const saved = loadPref<Saved>(`jam.${tune.id}`, {});
  const common = loadPref<{ choruses?: number; countIn?: number; intro?: boolean }>("jam.common", {});
  return {
    steps: saved.steps ?? 0,
    tempo: saved.tempo ?? tune.tempo,
    feel: saved.feel ?? tune.feel,
    choruses: common.choruses ?? 3,
    countIn: common.countIn ?? 1,
    intro: common.intro ?? true,
    mix: { ...DEFAULT_MIX, ...loadPref("jam.mix", {}) },
  };
}

function save(tune: Tune, s: BandSettings) {
  const mine: Saved = {};
  if (s.steps) mine.steps = s.steps;
  if (s.tempo !== tune.tempo) mine.tempo = s.tempo;
  if (s.feel !== tune.feel) mine.feel = s.feel;
  savePref(`jam.${tune.id}`, mine);
  savePref("jam.common", { choruses: s.choruses, countIn: s.countIn, intro: s.intro });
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

export default function JamTunePage() {
  const { id } = useParams<{ id: string }>();
  const tune = tuneById(id);
  const [band, setBand] = useState<JamBand | null>(null);
  const [mixer, setMixer] = useState(false);

  useEffect(() => {
    if (!tune) return;
    const b = new JamBand(tune, settingsFor(tune));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one band per screen, made on the client
    setBand(b);
    // Start loading the sounds now, so the first ▶ is quick.
    void loadBand().catch(() => {});
    return () => b.destroy();
  }, [tune]);

  useSyncExternalStore(
    (cb) => (band ? band.subscribe(cb) : () => {}),
    () => band?.version ?? -1,
    () => -1,
  );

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

  const s = band?.settings ?? settingsFor(tune);
  const pos = band?.pos;
  const playing = !!band?.playing;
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

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-28 safe-bottom land:max-w-3xl">
      <TopBar back="/jam" title={<span dir="auto">{tune.title}</span>}>
        <button onClick={() => setMixer(true)} className="flex h-11 w-11 items-center justify-center rounded-full text-xl active:bg-accent-soft" aria-label="עוצמות">
          🎚️
        </button>
      </TopBar>

      {band && pos && <NowPlaying pos={pos} bars={band.bars.length} beatsPerBar={tune.beatsPerBar} total={s.choruses} />}

      <section className="rounded-2xl bg-card p-3 ring-1 ring-line">
        {band && <ChartGrid bars={band.bars} current={pos?.bar ?? -1} start={band.startBar} playing={playing && pos?.kind !== "count"} onTap={(i) => band.jumpTo(i)} />}
        <div className="mt-2 text-center text-xs text-muted">{playing ? "לחיצה על תיבה קופצת אליה" : "לחיצה על תיבה: להתחיל ממנה"}</div>
      </section>

      <section className="space-y-4 rounded-2xl bg-card p-4 ring-1 ring-line">
        <Stepper
          label="סולם"
          value={<span dir="ltr">{prettyChord(keyAfter(tune, s.steps))}</span>}
          sub={stepsLabel}
          onMinus={() => change({ steps: Math.max(-7, s.steps - 1) })}
          onPlus={() => change({ steps: Math.min(7, s.steps + 1) })}
        />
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

      {tune.about && <p className="px-1 text-sm text-muted">{tune.about}</p>}

      <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center bg-gradient-to-t from-background via-background/90 to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-6">
        <button onClick={() => band?.toggle()} disabled={!band} className={btn.primary + " w-full max-w-md text-lg"}>
          {playing ? "⏹ עצירה" : pos && pos.bar > 0 ? `▶ נגנו מתיבה ${pos.bar + 1}` : "▶ נגנו"}
        </button>
      </div>

      {mixer && band && <MixerSheet mix={s.mix} onChange={(m) => change({ mix: { ...s.mix, ...m } })} onClose={() => setMixer(false)} />}
    </main>
  );
}
