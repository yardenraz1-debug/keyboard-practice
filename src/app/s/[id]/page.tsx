"use client";

// The live notes player: sheet music or falling notes, with sound, speed, bar loops and one-hand practice.
// Works upright and sideways: sideways ("land:") the controls fold into one row so the music gets the screen.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { FallingNotes, type ViewRequest } from "@/components/score/FallingNotes";
import { LoopSheet, type LoopChoice } from "@/components/score/LoopSheet";
import { RangeSheet } from "@/components/score/RangeSheet";
import { SheetView } from "@/components/score/SheetView";
import { Loading, Tabs } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { loadPref, savePref } from "@/lib/client/prefs";
import { loadScore, renderPages, type LoadedScore } from "@/lib/client/score/load";
import { Player, type Hands } from "@/lib/client/score/player";
import type { ScoreInfo } from "@/lib/client/score/upload";
import { PRESET_LABEL, presetView, type KeyView, type NameStyle, type RangePreset } from "@/lib/score/keyboard";
import { barAt, barRange } from "@/lib/score/model";
import { barSections, type PieceWithSections, type Section } from "@/lib/practice";
import { autoSectionSize } from "@/lib/library";

type View = "sheet" | "keys";
type SavedRange = { preset: RangePreset | "custom"; view: KeyView };

const HANDS: { value: Hands | "none"; label: string }[] = [
  { value: "none", label: "👐 שתי הידיים" },
  { value: "right", label: "✋ אני מנגנת יד ימין" },
  { value: "left", label: "🤚 אני מנגנת יד שמאל" },
];

const chip = "shrink-0 rounded-full px-3 py-2 land:py-1.5";

function usePlayer(player: Player | null) {
  return useSyncExternalStore(
    (cb) => (player ? player.onChange(cb) : () => {}),
    () => (player ? `${player.playing}|${player.rate}|${player.muted}|${player.loop?.start ?? ""}` : ""),
    () => "",
  );
}

/** Keep the screen on while music plays. */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => void lock?.release().catch(() => {});
  }, [on]);
}

/** Full screen (Android). iPhone has no full screen for pages; there the home-screen app is already full screen. */
function useFullscreen() {
  const [can, setCan] = useState(false);
  const [on, setOn] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once on open
    setCan(!!document.fullscreenEnabled);
    const f = () => setOn(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
  };
  return { can, on, toggle };
}

/**
 * Turn the screen sideways (or back) from a button: works even when the phone's auto-rotate is off,
 * and in an installed app that still has the old "portrait only" setting. Android only (iPhone has no
 * orientation lock for web apps; there it follows the phone when its rotation lock is off).
 */
function useRotate() {
  const [can, setCan] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once on open
    setCan(!ios && !!o && typeof o.lock === "function");
    return () => {
      try {
        screen.orientation?.unlock();
      } catch {
        /* not locked */
      }
    };
  }, []);
  const rotate = async () => {
    const o = screen.orientation as ScreenOrientation & { lock: (o: string) => Promise<void> };
    const to = o.type.startsWith("portrait") ? "landscape" : "portrait";
    setMsg(null);
    try {
      await o.lock(to);
    } catch {
      // Outside an installed app, Chrome allows the lock only in full screen.
      try {
        if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: "hide" });
        await o.lock(to);
      } catch {
        setMsg("לא הצלחתי לסובב. אפשר להפעיל \"סיבוב אוטומטי\" בהגדרות הטלפון ולסובב אותו.");
      }
    }
  };
  return { can, rotate, msg, clearMsg: () => setMsg(null) };
}

function TimeBar({ player, onSeek }: { player: Player; onSeek: (t: number) => void }) {
  const [, setFrame] = useState(0);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      if (now - last > 120) {
        setFrame((f) => f + 1);
        last = now;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const t = player.time;
  const bar = barAt(player.model, t);
  return (
    <div className="flex items-center gap-3 land:w-52 land:shrink-0 land:gap-2">
      <input
        type="range"
        dir="ltr"
        min={0}
        max={Math.max(1, Math.round(player.model.duration))}
        value={Math.round(t)}
        onChange={(e) => onSeek(Number(e.target.value))}
        className="min-w-0 flex-1 accent-[var(--accent)]"
        aria-label="מיקום ביצירה"
      />
      <span className="w-16 shrink-0 text-center text-sm tabular-nums text-muted land:w-14 land:text-xs">{bar !== null ? `תיבה ${bar}` : ""}</span>
    </div>
  );
}

export default function PlayerPage() {
  const { id } = useParams<{ id: string }>();
  const [info, setInfo] = useState<ScoreInfo | null>(null);
  const [loaded, setLoaded] = useState<LoadedScore | null>(null);
  const [sections, setSections] = useState<Section[] | null>(null);
  const [splitAsked, setSplitAsked] = useState(false);
  const [stage, setStage] = useState("טוען...");
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>("sheet");
  const [zoom, setZoom] = useState(1);
  const [pages, setPages] = useState<string[]>([]);
  const [loopOpen, setLoopOpen] = useState(false);
  const [loopChoice, setLoopChoice] = useState<LoopChoice | null>(null);
  const [rangeOpen, setRangeOpen] = useState(false);
  const [preset, setPreset] = useState<RangePreset | "custom">("piece");
  const [request, setRequest] = useState<ViewRequest | null>(null);
  const [names, setNames] = useState<NameStyle>("off");
  const [starting, setStarting] = useState(false);
  const scroller = useRef<HTMLElement>(null);
  const sheetBox = useRef<HTMLDivElement>(null);
  const fs = useFullscreen();
  const rot = useRotate();

  // Load: details -> file -> notation engine.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { score } = await api<{ score: ScoreInfo }>(`/api/scores/${id}`);
        if (cancelled) return;
        setInfo(score);
        if (score.piece_id) {
          api<{ piece: PieceWithSections }>(`/api/pieces/${score.piece_id}`)
            .then((r) => !cancelled && setSections(r.piece.sections))
            .catch(() => !cancelled && setSections([]));
        }
        setStage("מוריד את התווים...");
        const res = await fetch(`/api/scores/${id}/file`);
        if (!res.ok) throw new Error("הקובץ לא נמצא");
        const data = await res.arrayBuffer();
        setStage(score.format === "midi" ? "קורא את הקובץ..." : "טוען את מנוע התווים (רק בפעם הראשונה זה לוקח קצת זמן)...");
        const l = await loadScore(score.format, data);
        if (cancelled) return;
        // The keyboard part she looked at last time for this score, and her note-names choice.
        const saved = loadPref<SavedRange | null>(`range:${id}`, null);
        setPreset(saved?.preset ?? "piece");
        setRequest({
          view: saved?.view ?? presetView("piece", l.model.notes),
          follow: saved?.preset === "follow",
          nonce: 0,
        });
        setNames(loadPref<NameStyle>("names", "off"));
        setSplitAsked(loadPref<boolean>(`split-asked:${score.piece_id}`, false));
        setLoaded(l);
        if (!l.toolkit) setView("keys");
      } catch (e) {
        if (!cancelled) setError(e instanceof ApiError || e instanceof Error ? e.message : "שגיאה");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const player = useMemo(() => (loaded ? new Player(loaded.model) : null), [loaded]);
  useEffect(() => () => player?.destroy(), [player]);
  usePlayer(player);
  useWakeLock(!!player?.playing);

  // Lay out the sheet for the width (again when the phone turns, or on zoom).
  useEffect(() => {
    const tk = loaded?.toolkit;
    const el = sheetBox.current;
    if (!tk || !el || view !== "sheet") return;
    let width = 0;
    const draw = () => {
      const w = Math.round(el.clientWidth);
      if (!w || Math.abs(w - width) < 20) return;
      width = w;
      setPages(renderPages(tk, w, zoom));
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loaded, zoom, view]);

  if (error)
    return (
      <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 py-6">
        <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>
        <Link href="/" className="block text-center text-accent">
          חזרה לדף הבית
        </Link>
      </main>
    );
  if (!info || !loaded || !player || !request) return <Loading text={stage} />;

  const back = info.piece_id ? `/p/${info.piece_id}` : "/";
  const ratePct = Math.round(player.rate * 100);
  const bpm = loaded.model.tempo ? Math.round(loaded.model.tempo * player.rate) : null;
  const setRate = (pct: number) => player.setRate(Math.min(150, Math.max(25, pct)) / 100);
  // A piece with no sections yet (e.g. from the library): offer to split it by bars.
  const lastBar = loaded.model.measures.reduce((m, x) => Math.max(m, x.n), 0);
  const splitSize = autoSectionSize(lastBar);
  const offerSplit = !!info.piece_id && sections !== null && sections.length === 0 && lastBar >= 4 && !splitAsked;
  const split = async (yes: boolean) => {
    setSplitAsked(true);
    savePref(`split-asked:${info.piece_id}`, true);
    if (!yes) return;
    try {
      const r = await api<{ piece: PieceWithSections }>(`/api/pieces/${info.piece_id}/sections`, { body: { names: barSections(lastBar, splitSize) } });
      setSections(r.piece.sections);
    } catch {
      /* she can split it from the piece screen */
    }
  };
  const pickLoop = (c: LoopChoice | null) => {
    setLoopChoice(c);
    player.setLoop(c ? barRange(loaded.model, c.from, c.to) : null);
    setLoopOpen(false);
  };
  const pickRange = (p: RangePreset) => {
    const v = presetView(p, loaded.model.notes);
    setPreset(p);
    setRequest((r) => ({ view: v, follow: p === "follow", nonce: (r?.nonce ?? 0) + 1 }));
    savePref(`range:${id}`, { preset: p, view: v } satisfies SavedRange);
    setRangeOpen(false);
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="z-20 flex min-h-14 shrink-0 items-center gap-2 bg-background/95 px-3 py-2 backdrop-blur land:min-h-11 land:py-1">
        <Link href={back} aria-label="חזרה" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl active:bg-accent-soft land:h-9 land:w-9 land:text-xl">
          →
        </Link>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold land:text-[15px]">{info.title}</div>
          {info.composer && <div className="truncate text-xs text-muted land:hidden">{info.composer}</div>}
        </div>
        {loaded.toolkit && (
          <div className="w-40 shrink-0 land:w-36">
            <Tabs<View>
              value={view}
              onChange={setView}
              items={[
                ["sheet", "תווים"],
                ["keys", "מקלדת"],
              ]}
            />
          </div>
        )}
        {rot.can && (
          <button aria-label="סיבוב המסך" onClick={() => void rot.rotate()} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl active:bg-accent-soft land:h-9 land:w-9">
            🔄
          </button>
        )}
        {fs.can && (
          <button aria-label={fs.on ? "יציאה ממסך מלא" : "מסך מלא"} onClick={fs.toggle} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl active:bg-accent-soft land:h-9 land:w-9">
            {fs.on ? "🗗" : "⛶"}
          </button>
        )}
      </header>

      {rot.msg && (
        <button className="shrink-0 bg-amber-50 px-4 py-2 text-start text-sm text-amber-900" onClick={rot.clearMsg}>
          {rot.msg}
        </button>
      )}

      <main ref={scroller} className={`min-h-0 flex-1 ${view === "sheet" && loaded.toolkit ? "overflow-y-auto" : "overflow-hidden"}`}>
        {view === "sheet" && loaded.toolkit ? (
          <div ref={sheetBox} className="mx-auto w-full max-w-4xl px-2 pb-6">
            {pages.length ? <SheetView pages={pages} model={loaded.model} player={player} scroller={scroller} /> : <Loading text="מסדר את התווים..." />}
          </div>
        ) : (
          <FallingNotes
            model={loaded.model}
            player={player}
            request={request}
            names={names}
            onUserMove={(v, following) => {
              const p = following ? "follow" : "custom";
              setPreset(p);
              savePref(`range:${id}`, { preset: p, view: v } satisfies SavedRange);
            }}
            onDoubleTap={() => pickRange("piece")}
          />
        )}
      </main>

      {offerSplit && (
        <div className="z-30 flex shrink-0 items-center gap-2 bg-accent-soft px-4 py-2 text-[14px] land:py-0.5 land:text-[13px]">
          <span className="min-w-0 flex-1 land:truncate">
            לחלק את היצירה לקטעים של {splitSize} תיבות? ({Math.ceil(lastBar / splitSize)} קטעים, כדי לתרגל ולחזור על כל אחד)
          </span>
          <button className="shrink-0 rounded-full bg-accent px-3 py-1.5 font-semibold text-white" onClick={() => void split(true)}>
            כן
          </button>
          <button className="shrink-0 rounded-full px-2 py-1.5 text-muted" onClick={() => void split(false)}>
            לא
          </button>
        </div>
      )}

      <footer className="safe-bottom z-30 shrink-0 border-t border-line bg-background/95 px-4 pt-3 backdrop-blur land:px-3 land:pt-1.5 land:pb-1.5">
        <div className="mx-auto max-w-md space-y-3 land:flex land:max-w-none land:items-center land:gap-3 land:space-y-0">
          <TimeBar player={player} onSeek={(t) => player.seek(t)} />
          <div className="flex items-center justify-between gap-2 land:shrink-0 land:justify-start">
            <button
              aria-label="להתחלה"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-xl land:h-10 land:w-10 land:text-lg"
              onClick={() => player.seek(player.loop?.start ?? 0)}
            >
              ⏮
            </button>
            <button
              aria-label={player.playing ? "השהיה" : "ניגון"}
              disabled={starting}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-accent text-3xl text-white shadow-md active:scale-95 disabled:opacity-60 land:h-12 land:w-12 land:text-2xl"
              onClick={async () => {
                if (player.playing) return player.pause();
                setStarting(true);
                try {
                  await player.play();
                } catch {
                  setError("לא הצלחתי להפעיל צליל");
                } finally {
                  setStarting(false);
                }
              }}
            >
              {starting ? <span className="h-6 w-6 animate-spin rounded-full border-4 border-white/40 border-t-white" /> : player.playing ? "⏸" : "▶"}
            </button>
            <div className="flex items-center gap-1 rounded-2xl bg-accent-soft p-1">
              <button aria-label="לאט יותר" className="h-10 w-10 rounded-xl text-lg active:bg-card land:h-9 land:w-9" onClick={() => setRate(ratePct - 5)}>
                🐢
              </button>
              <div className="w-14 text-center leading-tight">
                <div className="font-semibold tabular-nums">{ratePct}%</div>
                {bpm && <div className="text-[11px] text-muted">{bpm} BPM</div>}
              </div>
              <button aria-label="מהר יותר" className="h-10 w-10 rounded-xl text-lg active:bg-card land:h-9 land:w-9" onClick={() => setRate(ratePct + 5)}>
                🐇
              </button>
            </div>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 text-[14px] land:min-w-0 land:flex-1 land:pb-0 land:text-[13px]">
            <button className={`${chip} ${loopChoice ? "bg-accent text-white" : "bg-accent-soft"}`} onClick={() => setLoopOpen(true)}>
              🔁 {loopChoice ? loopChoice.label : "חזרה על תיבות"}
            </button>
            <button
              className={`${chip} ${player.muted !== "none" ? "bg-accent text-white" : "bg-accent-soft"}`}
              onClick={() => {
                const i = HANDS.findIndex((h) => h.value === player.muted);
                player.setMuted(HANDS[(i + 1) % HANDS.length].value);
              }}
            >
              {HANDS.find((h) => h.value === player.muted)?.label}
            </button>
            {view === "keys" && (
              <button className={`${chip} ${preset !== "piece" ? "bg-accent text-white" : "bg-accent-soft"}`} onClick={() => setRangeOpen(true)}>
                🎹 {preset === "custom" ? "טווח מותאם" : PRESET_LABEL[preset]}
              </button>
            )}
            {view === "sheet" && loaded.toolkit && (
              <>
                <button aria-label="הקטנה" className={`${chip} bg-accent-soft`} onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))}>
                  🔍−
                </button>
                <button aria-label="הגדלה" className={`${chip} bg-accent-soft`} onClick={() => setZoom((z) => Math.min(1.9, +(z + 0.15).toFixed(2)))}>
                  🔍+
                </button>
              </>
            )}
          </div>
        </div>
      </footer>

      {loopOpen && <LoopSheet model={loaded.model} sections={sections ?? []} current={loopChoice} onPick={pickLoop} onClose={() => setLoopOpen(false)} />}
      {rangeOpen && (
        <RangeSheet
          current={preset}
          names={names}
          onPick={pickRange}
          onNames={(n) => {
            setNames(n);
            savePref("names", n);
          }}
          onClose={() => setRangeOpen(false)}
        />
      )}
    </div>
  );
}
