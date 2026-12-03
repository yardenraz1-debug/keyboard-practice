"use client";

// The live notes player: sheet music or falling notes, with sound, speed, bar loops and one-hand practice.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { FallingNotes } from "@/components/score/FallingNotes";
import { LoopSheet, type LoopChoice } from "@/components/score/LoopSheet";
import { SheetView } from "@/components/score/SheetView";
import { Loading, Tabs } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { loadScore, renderPages, type LoadedScore } from "@/lib/client/score/load";
import { Player, type Hands } from "@/lib/client/score/player";
import type { ScoreInfo } from "@/lib/client/score/upload";
import { barAt, barRange } from "@/lib/score/model";
import type { PieceWithSections, Section } from "@/lib/practice";

type View = "sheet" | "keys";

const HANDS: { value: Hands | "none"; label: string }[] = [
  { value: "none", label: "🎹 שתי הידיים" },
  { value: "right", label: "✋ אני מנגנת יד ימין" },
  { value: "left", label: "🤚 אני מנגנת יד שמאל" },
];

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
    <div className="flex items-center gap-3">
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
      <span className="w-16 shrink-0 text-center text-sm tabular-nums text-muted">{bar !== null ? `תיבה ${bar}` : ""}</span>
    </div>
  );
}

export default function PlayerPage() {
  const { id } = useParams<{ id: string }>();
  const [info, setInfo] = useState<ScoreInfo | null>(null);
  const [loaded, setLoaded] = useState<LoadedScore | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [stage, setStage] = useState("טוען...");
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>("sheet");
  const [zoom, setZoom] = useState(1);
  const [pages, setPages] = useState<string[]>([]);
  const [loopOpen, setLoopOpen] = useState(false);
  const [loopChoice, setLoopChoice] = useState<LoopChoice | null>(null);
  const [starting, setStarting] = useState(false);
  const sheetBox = useRef<HTMLDivElement>(null);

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
            .catch(() => {});
        }
        setStage("מוריד את התווים...");
        const res = await fetch(`/api/scores/${id}/file`);
        if (!res.ok) throw new Error("הקובץ לא נמצא");
        const data = await res.arrayBuffer();
        setStage(score.format === "midi" ? "קורא את הקובץ..." : "טוען את מנוע התווים (רק בפעם הראשונה זה לוקח קצת זמן)...");
        const l = await loadScore(score.format, data);
        if (cancelled) return;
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

  // Lay out the sheet for the screen width (again when the width or zoom changes).
  useEffect(() => {
    const tk = loaded?.toolkit;
    const el = sheetBox.current;
    if (!tk || !el) return;
    let width = 0;
    const draw = () => {
      const w = Math.round(el.clientWidth);
      if (!w || Math.abs(w - width) < 20) return;
      width = w;
      setPages(renderPages(tk, w, zoom));
    };
    width = 0;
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
  if (!info || !loaded || !player) return <Loading text={stage} />;

  const back = info.piece_id ? `/p/${info.piece_id}` : "/";
  const ratePct = Math.round(player.rate * 100);
  const bpm = loaded.model.tempo ? Math.round(loaded.model.tempo * player.rate) : null;

  const setRate = (pct: number) => player.setRate(Math.min(150, Math.max(25, pct)) / 100);
  const pickLoop = (c: LoopChoice | null) => {
    setLoopChoice(c);
    player.setLoop(c ? barRange(loaded.model, c.from, c.to) : null);
    setLoopOpen(false);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 flex min-h-14 items-center gap-2 bg-background/95 px-3 py-2 backdrop-blur">
        <Link href={back} aria-label="חזרה" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl active:bg-accent-soft">
          →
        </Link>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{info.title}</div>
          {info.composer && <div className="truncate text-xs text-muted">{info.composer}</div>}
        </div>
        {loaded.toolkit && (
          <div className="w-40 shrink-0">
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
      </header>

      <main className="flex-1">
        {view === "sheet" && loaded.toolkit ? (
          <div ref={sheetBox} className="mx-auto w-full max-w-3xl px-2 pb-48">
            {pages.length ? <SheetView pages={pages} model={loaded.model} player={player} /> : <Loading text="מסדר את התווים..." />}
          </div>
        ) : (
          <div className="h-[calc(100dvh-3.5rem-11rem)] min-h-64">
            <FallingNotes model={loaded.model} player={player} />
          </div>
        )}
      </main>

      <footer className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-background/95 px-4 pt-3 backdrop-blur">
        <div className="mx-auto max-w-md space-y-3">
          <TimeBar player={player} onSeek={(t) => player.seek(t)} />
          <div className="flex items-center justify-between gap-2">
            <button
              aria-label="להתחלה"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-xl"
              onClick={() => player.seek(player.loop?.start ?? 0)}
            >
              ⏮
            </button>
            <button
              aria-label={player.playing ? "השהיה" : "ניגון"}
              disabled={starting}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-accent text-3xl text-white shadow-md active:scale-95 disabled:opacity-60"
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
              <button aria-label="לאט יותר" className="h-10 w-10 rounded-xl text-lg active:bg-card" onClick={() => setRate(ratePct - 5)}>
                🐢
              </button>
              <div className="w-14 text-center leading-tight">
                <div className="font-semibold tabular-nums">{ratePct}%</div>
                {bpm && <div className="text-[11px] text-muted">{bpm} BPM</div>}
              </div>
              <button aria-label="מהר יותר" className="h-10 w-10 rounded-xl text-lg active:bg-card" onClick={() => setRate(ratePct + 5)}>
                🐇
              </button>
            </div>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 text-[14px]">
            <button className={`shrink-0 rounded-full px-3 py-2 ${loopChoice ? "bg-accent text-white" : "bg-accent-soft"}`} onClick={() => setLoopOpen(true)}>
              🔁 {loopChoice ? loopChoice.label : "חזרה על תיבות"}
            </button>
            <button
              className={`shrink-0 rounded-full px-3 py-2 ${player.muted !== "none" ? "bg-accent text-white" : "bg-accent-soft"}`}
              onClick={() => {
                const i = HANDS.findIndex((h) => h.value === player.muted);
                player.setMuted(HANDS[(i + 1) % HANDS.length].value);
              }}
            >
              {HANDS.find((h) => h.value === player.muted)?.label}
            </button>
            {view === "sheet" && loaded.toolkit && (
              <>
                <button aria-label="הקטנה" className="shrink-0 rounded-full bg-accent-soft px-3 py-2" onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))}>
                  🔍−
                </button>
                <button aria-label="הגדלה" className="shrink-0 rounded-full bg-accent-soft px-3 py-2" onClick={() => setZoom((z) => Math.min(1.9, +(z + 0.15).toFixed(2)))}>
                  🔍+
                </button>
              </>
            )}
          </div>
        </div>
      </footer>

      {loopOpen && <LoopSheet model={loaded.model} sections={sections} current={loopChoice} onPick={pickLoop} onClose={() => setLoopOpen(false)} />}
    </div>
  );
}
