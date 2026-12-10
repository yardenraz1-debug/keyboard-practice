"use client";

// A song: chords over the words (Hebrew right to left, English left to right). Transpose, simple chords,
// text size, the shape of every chord on a keyboard, play-along (chords sound and light up at a tempo)
// and auto-scroll. Her choices are saved with the song.

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Sheet } from "@/components/Sheet";
import { ChordKeys } from "@/components/song/ChordKeys";
import { btn, field, Loading } from "@/components/ui";
import { useApi } from "@/lib/client/useApi";
import { api, ApiError } from "@/lib/client/api";
import { SongPlayer } from "@/lib/client/songPlayer";
import { chordNoteNames, chordSequence, chordsUsed, mapChords, simplifyChord, songKey, songLines, transposeChord, flatsAfter } from "@/lib/chords";

interface Song {
  id: string;
  title: string;
  artist: string | null;
  content: string;
  source_url: string | null;
  settings: { transpose?: number; simple?: boolean; fontSize?: number; bpm?: number; beats?: number; scrollSpeed?: number };
}

const BEATS = [2, 4, 8];

function usePlayer(p: SongPlayer | null) {
  return useSyncExternalStore(
    (cb) => (p ? p.onChange(cb) : () => {}),
    () => (p ? `${p.playing}|${p.index}|${p.bpm}|${p.beats}|${p.sound}` : ""),
    () => "",
  );
}

function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => void lock?.release().catch(() => {});
  }, [on]);
}

export default function SongPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  // Kept while the app is open, and there before the screen slides in (useApi.ts).
  const loaded = useApi<{ song: Song }>(`/api/songs/${id}`);
  const song = loaded.data?.song ?? null;
  const error = loaded.error;
  const setSong = (x: Song) => loaded.mutate({ song: x });
  const first = song?.settings;
  const [transpose, setTranspose] = useState(first?.transpose ?? 0);
  const [simple, setSimple] = useState(!!first?.simple);
  const [fontSize, setFontSize] = useState(first?.fontSize ?? 18);
  const [showChords, setShowChords] = useState(true);
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [scrolling, setScrolling] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState(first?.scrollSpeed ?? 3);
  const scroller = useRef<HTMLElement>(null);

  // When the song arrives after the screen opened (the app's first screen, or a slow line): its saved
  // settings, once.
  const settled = useRef(!!song);
  useEffect(() => {
    if (!song || settled.current) return;
    settled.current = true;
    setTranspose(song.settings.transpose ?? 0);
    setSimple(!!song.settings.simple);
    setFontSize(song.settings.fontSize ?? 18);
    setScrollSpeed(song.settings.scrollSpeed ?? 3);
  }, [song]);

  // The song as shown: moved to the chosen key, chords simplified if chosen.
  const shown = useMemo(() => {
    if (!song) return "";
    const flats = flatsAfter(song.content, transpose);
    let c = transpose ? mapChords(song.content, (ch) => transposeChord(ch, transpose, flats)) : song.content;
    if (simple) c = mapChords(c, simplifyChord);
    return c;
  }, [song, transpose, simple]);
  const lines = useMemo(() => songLines(shown), [shown]);
  const sequence = useMemo(() => chordSequence(lines), [lines]);
  const used = useMemo(() => chordsUsed(shown), [shown]);
  const flats = song ? flatsAfter(song.content, transpose) : false;
  const key = song ? songKey(shown) : null;

  const player = useMemo(() => (sequence.length ? new SongPlayer(sequence.map((s) => s.chord)) : null), [sequence]);
  useEffect(() => {
    if (!player || !song) return;
    player.setTempo(song.settings.bpm ?? 80, song.settings.beats ?? 4);
    return () => player.destroy();
  }, [player, song]);
  usePlayer(player);
  useWakeLock(!!player?.playing || scrolling);

  // Save her view of the song (a moment after the last change).
  const save = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveSettings = (s: Song["settings"]) => {
    if (save.current) clearTimeout(save.current);
    save.current = setTimeout(() => void api(`/api/songs/${id}`, { method: "PATCH", body: { settings: s } }).catch(() => {}), 600);
  };

  // Play-along: keep the current chord in view.
  const current = player?.playing || (player && player.index > 0) ? sequence[player!.index] : null;
  useEffect(() => {
    if (!current || !player?.playing) return;
    const el = document.querySelector(`[data-chord="${current.line}-${current.seg}"]`);
    const sc = scroller.current;
    if (!el || !sc) return;
    const r = el.getBoundingClientRect();
    const box = sc.getBoundingClientRect();
    if (r.top < box.top + 40 || r.bottom > box.top + box.height * 0.65) sc.scrollBy({ top: r.top - box.top - box.height * 0.3, behavior: "smooth" });
  }, [current, player?.playing]);

  // Auto-scroll at a steady speed.
  useEffect(() => {
    if (!scrolling) return;
    let raf = 0;
    let last = performance.now();
    let carry = 0;
    const step = (now: number) => {
      const sc = scroller.current;
      if (sc) {
        carry += ((now - last) / 1000) * scrollSpeed * 9;
        const px = Math.floor(carry);
        if (px) {
          sc.scrollTop += px;
          carry -= px;
        }
        if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2) setScrolling(false);
      }
      last = now;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [scrolling, scrollSpeed]);

  if (error)
    return (
      <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 py-6">
        <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>
        <Link href="/songs" className="block text-center text-accent">
          חזרה לדף הבית
        </Link>
      </main>
    );
  if (!song) return <Loading />;

  const setT = (t: number) => {
    const v = ((t + 17) % 12) - 5; // keep within -5..+6
    setTranspose(v);
    saveSettings({ ...song.settings, transpose: v, simple, fontSize, scrollSpeed });
  };
  const chip = "shrink-0 rounded-full px-3 py-2 land:py-1.5";

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="z-20 flex min-h-14 shrink-0 items-center gap-2 bg-background/95 px-3 py-2 backdrop-blur land:min-h-11 land:py-1">
        <Link href="/songs" aria-label="חזרה" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl active:bg-accent-soft land:h-9 land:w-9">
          →
        </Link>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{song.title}</div>
          {song.artist && <div className="truncate text-xs text-muted">{song.artist}</div>}
        </div>
        <button aria-label="עריכה" onClick={() => setEditing(true)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl active:bg-accent-soft land:h-9 land:w-9">
          ✏️
        </button>
      </header>

      {/* View controls */}
      <div className="flex shrink-0 gap-2 overflow-x-auto border-b border-line px-3 pb-2 text-[14px]">
        <div className="flex shrink-0 items-center gap-1 rounded-full bg-accent-soft px-1">
          <button aria-label="חצי טון למטה" className="h-9 w-9 rounded-full text-lg" onClick={() => setT(transpose - 1)}>
            −
          </button>
          <span className="min-w-20 text-center" dir="ltr">
            {key?.name ?? "טון"} {transpose ? `(${transpose > 0 ? "+" : ""}${transpose})` : ""}
          </span>
          <button aria-label="חצי טון למעלה" className="h-9 w-9 rounded-full text-lg" onClick={() => setT(transpose + 1)}>
            +
          </button>
        </div>
        <button
          className={`${chip} ${simple ? "bg-accent text-on-accent" : "bg-accent-soft"}`}
          onClick={() => {
            setSimple(!simple);
            saveSettings({ ...song.settings, transpose, simple: !simple, fontSize, scrollSpeed });
          }}
        >
          🌱 אקורדים פשוטים
        </button>
        <button className={`${chip} ${showChords ? "bg-accent text-on-accent" : "bg-accent-soft"}`} onClick={() => setShowChords(!showChords)}>
          🎹 צורות
        </button>
        <button
          aria-label="טקסט קטן יותר"
          className={`${chip} bg-accent-soft`}
          onClick={() => {
            const f = Math.max(12, fontSize - 2);
            setFontSize(f);
            saveSettings({ ...song.settings, transpose, simple, fontSize: f, scrollSpeed });
          }}
        >
          א−
        </button>
        <button
          aria-label="טקסט גדול יותר"
          className={`${chip} bg-accent-soft`}
          onClick={() => {
            const f = Math.min(40, fontSize + 2);
            setFontSize(f);
            saveSettings({ ...song.settings, transpose, simple, fontSize: f, scrollSpeed });
          }}
        >
          א+
        </button>
      </div>

      {/* The chords of the song, as keyboard shapes */}
      {showChords && used.length > 0 && (
        <div className="flex shrink-0 gap-2 overflow-x-auto border-b border-line px-3 py-2 land:py-1">
          {used.map((c) => (
            <button key={c} onClick={() => setPicked(c)} className={`flex shrink-0 flex-col items-center gap-1 rounded-xl px-2 py-1 ${current?.chord === c ? "bg-accent-soft ring-2 ring-accent" : "bg-card ring-1 ring-line"}`}>
              <span className="font-bold text-accent" dir="ltr">
                {c}
              </span>
              <ChordKeys chord={c} bass={false} height={34} />
            </button>
          ))}
        </div>
      )}

      <main ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 py-4" onTouchStart={() => scrolling && setScrolling(false)}>
        <div className="mx-auto max-w-3xl space-y-1" style={{ fontSize }}>
          {lines.map((l, li) => {
            if (l.kind === "blank") return <div key={li} className="h-3" />;
            if (l.kind === "section")
              return (
                <div key={li} dir="auto" className="pt-2 font-bold text-accent">
                  {l.text}
                </div>
              );
            return (
              <div key={li} dir="auto" className="flex flex-wrap items-end leading-tight">
                {l.segments.map((s, si) => {
                  const isCurrent = current && current.line === li && current.seg === si;
                  return (
                    <span key={si} className="inline-flex flex-col">
                      {s.chord ? (
                        <button
                          data-chord={`${li}-${si}`}
                          dir="ltr"
                          onClick={() => {
                            setPicked(s.chord);
                            const idx = sequence.findIndex((x) => x.line === li && x.seg === si);
                            if (idx >= 0 && player) player.jump(idx);
                          }}
                          className={`self-start rounded-md px-0.5 text-start font-bold ${isCurrent ? "bg-accent text-on-accent" : "text-accent"}`}
                          style={{ fontSize: fontSize * 0.85 }}
                        >
                          {s.chord}
                        </button>
                      ) : (
                        !l.chordsOnly && <span style={{ fontSize: fontSize * 0.85 }}>&nbsp;</span>
                      )}
                      {(!l.chordsOnly || !s.chord) && <span className="whitespace-pre">{s.text || (s.chord ? " " : "")}</span>}
                      {l.chordsOnly && s.chord && <span className="whitespace-pre">{"  "}</span>}
                    </span>
                  );
                })}
              </div>
            );
          })}
          <div className="h-[40vh]" />
        </div>
      </main>

      {/* Play-along / scroll */}
      <footer className="safe-bottom z-30 shrink-0 border-t border-line bg-background/95 px-3 pt-2 backdrop-blur land:pt-1 land:pb-1">
        {player?.playing && current && (
          <div className="mb-2 flex items-center justify-center gap-4 land:hidden">
            <div className="flex flex-col items-center">
              <span className="text-2xl font-bold text-accent" dir="ltr">
                {current.chord}
              </span>
              <ChordKeys chord={current.chord} height={52} />
            </div>
            {sequence[player.index + 1] && (
              <div className="flex flex-col items-center opacity-50">
                <span className="text-sm">הבא</span>
                <span className="text-lg font-bold" dir="ltr">
                  {sequence[player.index + 1].chord}
                </span>
              </div>
            )}
          </div>
        )}
        <div className="mx-auto flex max-w-3xl items-center gap-2 overflow-x-auto pb-1 text-[14px]">
          {player && (
            <>
              <button
                aria-label={player.playing ? "עצירה" : "נגינה יחד"}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent text-2xl text-on-accent shadow-md land:h-10 land:w-10"
                onClick={() => {
                  setScrolling(false);
                  return player.playing ? player.pause() : void player.play();
                }}
              >
                {player.playing ? "⏸" : "▶"}
              </button>
              <div className="flex shrink-0 items-center gap-1 rounded-full bg-accent-soft px-1">
                <button aria-label="לאט יותר" className="h-9 w-9 rounded-full" onClick={() => (player.setTempo(player.bpm - 5), saveSettings({ ...song.settings, transpose, simple, fontSize, scrollSpeed, bpm: player.bpm - 5, beats: player.beats }))}>
                  🐢
                </button>
                <span className="w-14 text-center tabular-nums">{player.bpm} BPM</span>
                <button aria-label="מהר יותר" className="h-9 w-9 rounded-full" onClick={() => (player.setTempo(player.bpm + 5), saveSettings({ ...song.settings, transpose, simple, fontSize, scrollSpeed, bpm: player.bpm + 5, beats: player.beats }))}>
                  🐇
                </button>
              </div>
              <button
                className={`${chip} bg-accent-soft`}
                onClick={() => {
                  const b = BEATS[(BEATS.indexOf(player.beats) + 1) % BEATS.length] ?? 4;
                  player.setTempo(player.bpm, b);
                  saveSettings({ ...song.settings, transpose, simple, fontSize, scrollSpeed, bpm: player.bpm, beats: b });
                }}
              >
                ⏱ {player.beats} פעמות לאקורד
              </button>
              <button
                className={`${chip} ${player.sound ? "bg-accent-soft" : "bg-gray-200 text-muted"}`}
                onClick={() => player.setSound(!player.sound)}
              >
                {player.sound ? "🔊 צליל" : "🔇 בלי צליל"}
              </button>
            </>
          )}
          <button
            className={`${chip} ${scrolling ? "bg-accent text-on-accent" : "bg-accent-soft"}`}
            onClick={() => {
              player?.pause();
              setScrolling(!scrolling);
            }}
          >
            📜 גלילה
          </button>
          {scrolling && (
            <div className="flex shrink-0 items-center gap-1 rounded-full bg-accent-soft px-1">
              <button aria-label="גלילה איטית יותר" className="h-9 w-9 rounded-full" onClick={() => setScrollSpeed((v) => Math.max(1, v - 1))}>
                −
              </button>
              <span className="w-6 text-center tabular-nums">{scrollSpeed}</span>
              <button aria-label="גלילה מהירה יותר" className="h-9 w-9 rounded-full" onClick={() => setScrollSpeed((v) => Math.min(10, v + 1))}>
                +
              </button>
            </div>
          )}
        </div>
      </footer>

      {picked && (
        <Sheet title={<span dir="ltr">{picked}</span>} onClose={() => setPicked(null)}>
          <div className="flex flex-col items-center gap-3 pb-2">
            <ChordKeys chord={picked} height={110} fit />
            <div className="text-lg" dir="ltr">
              {chordNoteNames(picked, flats).join(" · ")}
            </div>
            <p className="text-center text-sm text-muted">סגול: יד ימין · טורקיז: יד שמאל (הבס)</p>
            <button className={btn.soft} onClick={() => void player?.preview(picked)}>
              🔊 להשמיע
            </button>
          </div>
        </Sheet>
      )}

      {editing && (
        <EditSong
          song={song}
          onSaved={(s) => {
            setSong(s);
            setEditing(false);
          }}
          onDeleted={() => router.replace("/songs")}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}

function EditSong({ song, onSaved, onDeleted, onClose }: { song: Song; onSaved: (s: Song) => void; onDeleted: () => void; onClose: () => void }) {
  const [title, setTitle] = useState(song.title);
  const [artist, setArtist] = useState(song.artist ?? "");
  const [content, setContent] = useState(song.content);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Sheet title="עריכת השיר" onClose={onClose} tall>
      <div className="space-y-3">
        <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="שם השיר" />
        <input className={field} value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="מבצע/ת" />
        <p className="text-sm text-muted">אקורדים בסוגריים מרובעים לפני המילה: [Am]שלום [G]עולם. אפשר גם שורת אקורדים מעל שורת מילים.</p>
        <textarea className={field + " min-h-72 font-mono text-[15px]"} dir="auto" value={content} onChange={(e) => setContent(e.target.value)} />
        {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-800">{error}</p>}
        <button
          className={btn.primary + " w-full"}
          disabled={busy || !title.trim()}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              const r = await api<{ song: Song }>(`/api/songs/${song.id}`, { method: "PATCH", body: { title, artist, content } });
              onSaved(r.song);
            } catch (e) {
              setError(e instanceof ApiError ? e.message : "שגיאה");
              setBusy(false);
            }
          }}
        >
          שמירה
        </button>
        {song.source_url && (
          <a href={song.source_url} target="_blank" rel="noreferrer" className="block text-center text-sm text-accent">
            המקור באתר ↗
          </a>
        )}
        <ConfirmButton
          label="מחיקת השיר"
          confirm="כן, למחוק"
          disabled={busy}
          onConfirm={async () => {
            await api(`/api/songs/${song.id}`, { method: "DELETE" });
            onDeleted();
          }}
        />
      </div>
    </Sheet>
  );
}
