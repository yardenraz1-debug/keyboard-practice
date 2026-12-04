"use client";

// Pieces of the play-along screen: the chord chart (current bar lit, tap a bar to go there), the big
// "now playing" card, and the band's mixer.

import { Sheet } from "@/components/Sheet";
import type { BandPos, Mix } from "@/lib/client/jam/band";
import type { Bar } from "@/lib/jam/chart";

/** Chord symbols with real flat and sharp signs: "Bbm7b5" -> "B♭m7♭5". */
export function prettyChord(s: string | null | undefined): string {
  if (!s) return "";
  return s
    .replace(/^([A-G])b/, "$1♭")
    .replace(/^([A-G])#/, "$1♯")
    .replace(/\/([A-G])b/, "/$1♭")
    .replace(/\/([A-G])#/, "/$1♯")
    .replace(/b(5|9|13)/g, "♭$1")
    .replace(/#(5|9|11)/g, "♯$1")
    .replace(/dim7/, "°7")
    .replace(/m7♭5/, "ø7");
}

export function ChartGrid({ bars, current, start, playing, onTap }: { bars: Bar[]; current: number; start: number; playing: boolean; onTap: (bar: number) => void }) {
  const rows: { bar: Bar; i: number }[][] = [];
  bars.forEach((bar, i) => {
    if (i % 4 === 0) rows.push([]);
    rows[rows.length - 1].push({ bar, i });
  });
  return (
    <div dir="ltr" className="space-y-1.5">
      {rows.map((row, r) => {
        return (
          <div key={r} className="flex items-stretch gap-1.5">
            <div className="w-6 shrink-0 pt-2 text-center text-sm font-bold text-accent">{row.find((x) => x.bar.section)?.bar.section ?? ""}</div>
            <div className="grid flex-1 grid-cols-4 gap-1.5">
              {row.map(({ bar, i }) => {
                const lit = playing ? i === current : i === start && start > 0;
                return (
                  <button
                    key={i}
                    onClick={() => onTap(i)}
                    aria-label={`תיבה ${i + 1}`}
                    className={`relative flex min-h-12 items-center justify-around gap-1 rounded-xl px-1 py-2 text-[15px] font-semibold ring-1 transition ${
                      lit ? "bg-accent text-on-accent ring-accent shadow-sm" : "bg-card ring-line active:bg-accent-soft"
                    }`}
                  >
                    <span className={`absolute left-1 top-0.5 text-[9px] font-normal ${lit ? "text-on-accent/80" : "text-muted"}`}>{i + 1}</span>
                    {bar.chords.map((c, k) => (
                      <span key={k} className={bar.chords.length > 2 ? "text-[12px]" : bar.chords.length > 1 ? "text-[13px]" : ""}>
                        {prettyChord(c.symbol)}
                      </span>
                    ))}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function NowPlaying({ pos, bars, beatsPerBar, total }: { pos: BandPos; bars: number; beatsPerBar: number; total: number }) {
  const counting = pos.kind === "count";
  let status = "לחצי ▶ והלהקה תתחיל";
  if (counting) status = "ספירה...";
  else if (pos.kind === "intro") status = "פתיחה - הכניסה שלך אחריה";
  else if (pos.kind === "chorus") status = `כורוס ${pos.chorus}${total ? ` מתוך ${total}` : ""} · תיבה ${pos.bar + 1}/${bars}`;
  else if (pos.kind === "end") status = "סיום";
  else if (pos.bar > 0) status = `יתחיל מתיבה ${pos.bar + 1}`;
  return (
    <section className="rounded-3xl bg-card p-4 ring-1 ring-line">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm text-muted">{counting ? "מתחילים ב:" : pos.playing ? "עכשיו" : "אקורד ראשון"}</div>
          <div dir="ltr" className="font-display truncate text-right text-5xl font-bold leading-tight">
            {prettyChord(pos.chord) || "-"}
          </div>
        </div>
        {counting ? (
          <div className="font-display text-6xl font-bold text-accent tabular-nums">{pos.countdown}</div>
        ) : (
          pos.next && (
            <div className="shrink-0 text-left">
              <div className="text-sm text-muted">הבא</div>
              <div dir="ltr" className="font-display text-2xl font-semibold text-muted">
                {prettyChord(pos.next)}
              </div>
            </div>
          )
        )}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="min-w-0 truncate text-sm text-muted">{status}</div>
        <div dir="ltr" className="flex gap-1.5">
          {Array.from({ length: beatsPerBar }, (_, k) => (
            <span key={k} className={`h-2.5 w-2.5 rounded-full transition ${pos.playing && pos.beat === k ? (k === 0 ? "bg-accent" : "bg-accent/60") : "bg-line"}`} />
          ))}
        </div>
      </div>
    </section>
  );
}

const MIX_ROWS: [keyof Mix, string, string][] = [
  ["piano", "🎹", "פסנתר"],
  ["bass", "🎸", "בס"],
  ["drums", "🥁", "תופים"],
  ["horns", "🎷", "נשיפה"],
];

export function MixerSheet({ mix, onChange, onClose }: { mix: Mix; onChange: (m: Partial<Mix>) => void; onClose: () => void }) {
  return (
    <Sheet title="🎚️ עוצמות הלהקה" onClose={onClose}>
      <div className="space-y-5 pt-2">
        {MIX_ROWS.map(([k, icon, label]) => (
          <div key={k} className="flex items-center gap-3">
            <button
              onClick={() => onChange({ [k]: mix[k] > 0 ? 0 : 1 })}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl ring-1 ${mix[k] > 0 ? "bg-accent-soft ring-line" : "bg-card opacity-50 ring-line"}`}
              aria-label={mix[k] > 0 ? `השתקת ${label}` : `החזרת ${label}`}
            >
              {icon}
            </button>
            <div className="w-16 shrink-0 font-medium">{label}</div>
            <input type="range" min={0} max={1.5} step={0.05} value={mix[k]} onChange={(e) => onChange({ [k]: Number(e.target.value) })} className="flex-1 accent-[var(--accent)]" dir="ltr" />
            <div className="w-10 shrink-0 text-left text-sm tabular-nums text-muted">{Math.round(mix[k] * 100)}%</div>
          </div>
        ))}
        <p className="text-sm text-muted">טיפ: כשמתרגלים לשמוע את האקורדים, אפשר להנמיך את התופים ולהגביר את הפסנתר.</p>
      </div>
    </Sheet>
  );
}
