"use client";

// Her recordings: a list (of one tune, or all), each with play/pause, a position bar, and in its sheet the
// balance between the band and her voice, moving her voice to sit with the band, sharing and deleting.

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Sheet } from "@/components/Sheet";
import { btn } from "@/components/ui";
import { api } from "@/lib/client/api";
import { TakePlayer } from "@/lib/client/jam/takePlayer";
import { prettyChord } from "./JamParts";

export interface Take {
  id: string;
  tune_id: string;
  title: string;
  key: string | null;
  tempo: number | null;
  feel: string | null;
  seconds: number;
  offset_ms: number;
  band_level: number;
  voice_level: number;
  mime: string;
  size: number;
  stereo: boolean;
  created_at: string;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const when = (iso: string) => new Date(iso).toLocaleString("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

/** Takes changed somewhere (a new recording): lists reload. */
export function takesChanged() {
  window.dispatchEvent(new Event("kp-takes"));
}

export function TakeList({ tune, showTune = false, empty }: { tune?: string; showTune?: boolean; empty?: React.ReactNode }) {
  const [takes, setTakes] = useState<Take[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Take | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      api<{ takes: Take[] }>(`/api/jam/takes${tune ? `?tune=${encodeURIComponent(tune)}` : ""}`)
        .then((r) => alive && setTakes(r.takes))
        .catch((e: Error) => alive && setError(e.message));
    void load();
    window.addEventListener("kp-takes", load);
    return () => {
      alive = false;
      window.removeEventListener("kp-takes", load);
    };
  }, [tune]);

  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!takes) return <p className="text-sm text-muted">טוען הקלטות...</p>;
  if (!takes.length) return <>{empty ?? <p className="text-sm text-muted">עוד אין הקלטות.</p>}</>;
  return (
    <>
      <ul className="space-y-2">
        {takes.map((t) => (
          <li key={t.id}>
            <button onClick={() => setOpen(t)} className="flex w-full items-center gap-3 rounded-2xl bg-card p-3 text-start ring-1 ring-line active:bg-accent-soft">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xl">▶</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium" dir="auto">
                  {showTune ? t.title : when(t.created_at)}
                </span>
                <span className="block truncate text-sm text-muted">
                  {showTune ? `${when(t.created_at)} · ` : ""}
                  {clock(t.seconds)}
                  {t.key ? (
                    <>
                      {" · "}
                      <span dir="ltr">{prettyChord(t.key)}</span>
                    </>
                  ) : null}
                  {t.tempo ? ` · ${t.tempo} BPM` : ""}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <TakeSheet
          take={open}
          onClose={() => setOpen(null)}
          onChanged={(t) => setTakes((list) => (list ?? []).map((x) => (x.id === t.id ? t : x)))}
          onDeleted={(id) => {
            setTakes((list) => (list ?? []).filter((x) => x.id !== id));
            setOpen(null);
          }}
        />
      )}
    </>
  );
}

function usePlayer(p: TakePlayer | null) {
  return useSyncExternalStore(
    (cb) => (p ? p.onChange(cb) : () => {}),
    () => (p ? `${p.playing}|${p.duration}|${p.mix.offsetMs}|${p.mix.band}|${p.mix.voice}` : ""),
    () => "",
  );
}

export function TakeSheet({ take, onClose, onChanged, onDeleted }: { take: Take; onClose: () => void; onChanged: (t: Take) => void; onDeleted: (id: string) => void }) {
  const [player, setPlayer] = useState<TakePlayer | null>(null);
  const [pos, setPos] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  usePlayer(player);

  useEffect(() => {
    const p = new TakePlayer(take.id, { offsetMs: take.offset_ms, band: take.band_level, voice: take.voice_level });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one player per open take
    setPlayer(p);
    p.load().catch(() => setError("ההקלטה לא נטענה"));
    const t = setInterval(() => setPos(p.position), 200);
    return () => {
      clearInterval(t);
      p.destroy();
    };
  }, [take.id, take.offset_ms, take.band_level, take.voice_level]);

  const saveMix = (m: { offset_ms?: number; band_level?: number; voice_level?: number }) => {
    void api<{ take: Take }>(`/api/jam/takes/${take.id}`, { method: "PATCH", body: m })
      .then((r) => onChanged(r.take))
      .catch(() => {});
  };

  const share = async () => {
    if (!player) return;
    setBusy("מכינה קובץ...");
    try {
      const blob = await player.exportWav();
      const name = `${take.title.replace(/[^\p{L}\p{N} _.-]/gu, "")} ${new Date(take.created_at).toISOString().slice(0, 10)}.wav`;
      const file = new File([blob], name, { type: "audio/wav" });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (nav.share && nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title: take.title });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError("השיתוף לא הצליח");
    }
    setBusy(null);
  };

  const remove = async () => {
    setBusy("מוחקת...");
    try {
      await api(`/api/jam/takes/${take.id}`, { method: "DELETE" });
      onDeleted(take.id);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };

  const m = player?.mix ?? { offsetMs: take.offset_ms, band: take.band_level, voice: take.voice_level };
  const dur = player?.duration || take.seconds;
  return (
    <Sheet title={<span dir="auto">{take.title}</span>} onClose={onClose}>
      <div className="space-y-4 pt-1">
        <div className="text-sm text-muted">
          {when(take.created_at)}
          {take.key ? (
            <>
              {" · "}
              <span dir="ltr">{prettyChord(take.key)}</span>
            </>
          ) : null}
          {take.tempo ? ` · ${take.tempo} BPM` : ""}
          {" · "}
          <Link href={`/jam/${take.tune_id}`} className="text-accent underline">
            לשיר
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <button onClick={() => player?.toggle()} disabled={!player || !player.duration} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent text-2xl text-on-accent disabled:opacity-50" aria-label={player?.playing ? "השהיה" : "ניגון"}>
            {player?.playing ? "⏸" : "▶"}
          </button>
          <div className="min-w-0 flex-1">
            <input type="range" min={0} max={dur || 1} step={0.1} value={Math.min(pos, dur || 1)} onChange={(e) => player?.seek(Number(e.target.value))} className="w-full accent-[var(--accent)]" dir="ltr" aria-label="מיקום" />
            <div className="flex justify-between text-xs tabular-nums text-muted" dir="ltr">
              <span>{clock(pos)}</span>
              <span>{clock(dur)}</span>
            </div>
          </div>
        </div>

        {player && !player.stereo && player.duration > 0 && <p className="text-sm text-muted">ההקלטה נשמרה כערוץ אחד, אז אין כאן איזון נפרד בין הלהקה לקול.</p>}

        {(!player || player.stereo) && (
          <div className="space-y-3 rounded-2xl bg-card p-3 ring-1 ring-line">
            {(
              [
                ["🎤 הקול שלי", "voice", 0, 3, "voice_level"],
                ["🎹 הלהקה", "band", 0, 2, "band_level"],
              ] as const
            ).map(([label, k, min, max, field]) => (
              <label key={k} className="flex items-center gap-3">
                <span className="w-24 shrink-0 text-sm">{label}</span>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={0.05}
                  value={m[k]}
                  onChange={(e) => player?.setMix({ [k]: Number(e.target.value) })}
                  onPointerUp={(e) => saveMix({ [field]: Number((e.target as HTMLInputElement).value) })}
                  onKeyUp={(e) => saveMix({ [field]: Number((e.target as HTMLInputElement).value) })}
                  className="flex-1 accent-[var(--accent)]"
                  dir="ltr"
                />
              </label>
            ))}
            <div>
              <div className="flex items-center justify-between text-sm">
                <span>⏱ סנכרון הקול עם הלהקה</span>
                <span className="tabular-nums text-muted" dir="ltr">
                  {m.offsetMs} ms
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                {[20, -20].map((d) => (
                  <button
                    key={d}
                    className="h-9 shrink-0 rounded-full bg-accent-soft px-3 text-sm"
                    onClick={() => {
                      const v = Math.max(-500, Math.min(800, m.offsetMs + d));
                      player?.setMix({ offsetMs: v });
                      saveMix({ offset_ms: v });
                    }}
                  >
                    {d > 0 ? "הקול מוקדם יותר" : "הקול מאוחר יותר"}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-xs text-muted">אם הקול שלך נשמע אחרי הקצב (קורה עם אוזניות בלוטות&apos;), ללחוץ &quot;הקול מוקדם יותר&quot; עד שזה יושב.</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-2">
          <button className={btn.soft} onClick={share} disabled={!!busy || !player}>
            📤 שיתוף כקובץ שמע
          </button>
          {busy && <p className="text-center text-sm text-muted">{busy}</p>}
          {error && <p className="text-center text-sm text-red-700">{error}</p>}
          <ConfirmButton label="🗑️ מחיקת ההקלטה" confirm="כן, למחוק" onConfirm={remove} disabled={!!busy} />
        </div>
      </div>
    </Sheet>
  );
}
