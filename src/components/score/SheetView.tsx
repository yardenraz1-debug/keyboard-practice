"use client";

// Sheet music: every page as an SVG. A vertical cursor glides along the music (like MuseScore),
// the notes being played light up, and the page follows the cursor. Tap anywhere on a line of music
// to jump there (to the nearest note in time at that spot).

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { soundingAt, type ScoreModel } from "@/lib/score/model";
import type { Player } from "@/lib/client/score/player";

/** Where the cursor stands at one moment of the music, in px inside the sheet box. */
interface CursorStop {
  t: number; // score time of this onset
  x: number; // centre of the notehead
  top: number; // top of the staves at this spot (all staves of the line, without titles or tempo text)
  height: number;
  right: number; // right edge of this note's bar (where the cursor heads before a repeat jump or a new line)
  system: Element;
}

/** Find the cursor stops: one per distinct onset time, at the first note playing then. */
function measureStops(root: HTMLElement, model: ScoreModel): CursorStop[] {
  const box = root.getBoundingClientRect();
  const stops: CursorStop[] = [];
  const staffSpan = new Map<Element, { top: number; height: number; right: number }>();
  let lastT = -1;
  for (const n of model.notes) {
    if (n.on === lastT) continue;
    const el = root.querySelector(`[id="${CSS.escape(n.id)}"]`);
    const head = el?.querySelector(".notehead") ?? el;
    const system = el?.closest(".system");
    if (!head || !system) continue;
    lastT = n.on;
    let span = staffSpan.get(system);
    if (!span) {
      // The staff lines of the line's first measure give the height (the system box also holds titles).
      const sys = system.getBoundingClientRect();
      const lines = Array.from(system.querySelector(".measure")?.querySelectorAll(":scope > .staff") ?? []).map((st) => st.getBoundingClientRect());
      const top = lines.length ? Math.min(...lines.map((r) => r.top)) : sys.top;
      const bottom = lines.length ? Math.max(...lines.map((r) => r.bottom)) : sys.bottom;
      span = { top: top - box.top, height: bottom - top, right: sys.right - box.left };
      staffSpan.set(system, span);
    }
    const hr = head.getBoundingClientRect();
    const bar = el?.closest(".measure")?.getBoundingClientRect();
    const right = bar ? bar.right - box.left : span.right;
    stops.push({ t: n.on, x: hr.left + hr.width / 2 - box.left, top: span.top, height: span.height, right, system });
  }
  return stops;
}

/** The time at a tapped spot: the line whose staves are nearest, then the onset nearest to the tap on it. */
export function timeAtPoint(stops: CursorStop[], x: number, y: number): number | null {
  if (!stops.length) return null;
  let best: CursorStop | null = null;
  let bestDy = Infinity;
  for (const s of stops) {
    const dy = y < s.top ? s.top - y : y > s.top + s.height ? y - s.top - s.height : 0;
    if (dy < bestDy) {
      bestDy = dy;
      best = s;
    }
  }
  if (!best || bestDy > 24) return null; // a tap far from any music (title, margins)
  let pick: CursorStop | null = null;
  for (const s of stops) {
    if (s.system !== best.system) continue;
    if (!pick || Math.abs(s.x - x) < Math.abs(pick.x - x)) pick = s;
  }
  return pick ? pick.t : null;
}

/** Cursor x / top / height at time t: between the onset before and the one after, on the same line. */
function cursorAt(stops: CursorStop[], t: number): { x: number; top: number; height: number } | null {
  if (!stops.length) return null;
  if (t <= stops[0].t) return stops[0];
  let lo = 0;
  let hi = stops.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (stops[mid].t <= t) lo = mid;
    else hi = mid - 1;
  }
  const a = stops[lo];
  const b = stops[lo + 1];
  if (!b) return a;
  const f = Math.min(1, Math.max(0, (t - a.t) / Math.max(1, b.t - a.t)));
  // Next note further on the same line: glide to it. Otherwise (next line, or a repeat going back):
  // glide to the end of this bar (the barline / repeat sign), then jump.
  const targetX = b.system === a.system && b.x >= a.x ? b.x : Math.max(a.x, a.right - 6);
  return { x: a.x + (targetX - a.x) * f, top: a.top, height: a.height };
}

export function SheetView({ pages, model, player, scroller }: { pages: string[]; model: ScoreModel; player: Player; scroller: RefObject<HTMLElement | null> }) {
  const box = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const stopsRef = useRef<CursorStop[]>([]);
  const html = useMemo(() => pages.map((svg) => `<div class="sheet-page">${svg}</div>`).join(""), [pages]);
  const firstOn = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of model.notes) if (!m.has(n.id)) m.set(n.id, n.on);
    return m;
  }, [model]);

  useEffect(() => {
    const root = box.current;
    const line = cursor.current;
    if (!root || !line) return;
    let stops: CursorStop[] = [];
    let measured = false;
    let lit = new Map<string, Element>();
    let raf = 0;
    let lastScroll = 0;

    // Positions change when the layout does (new pages, zoom, turning the phone).
    const ro = new ResizeObserver(() => (measured = false));
    ro.observe(root);

    const tick = () => {
      if (!measured) {
        stops = measureStops(root, model);
        stopsRef.current = stops;
        measured = true;
      }
      const t = player.time;

      // Light up the sounding notes.
      const want = new Set(soundingAt(model.notes, t).map((n) => n.id));
      for (const [id, el] of lit) if (!want.has(id)) el.classList.remove("playing");
      const next = new Map<string, Element>();
      for (const id of want) {
        const el = lit.get(id) ?? root.querySelector(`[id="${CSS.escape(id)}"]`);
        if (el) {
          el.classList.add("playing");
          next.set(id, el);
        }
      }
      lit = next;

      // Move the cursor.
      const c = cursorAt(stops, t);
      if (c) {
        line.style.display = "block";
        line.style.transform = `translate(${c.x - 1.5}px, ${c.top - 4}px)`;
        line.style.height = `${c.height + 8}px`;
      } else line.style.display = "none";

      // Follow the cursor: keep its line in the upper part of the screen.
      const sc = scroller.current;
      if (c && sc && player.playing && performance.now() - lastScroll > 400) {
        const r = line.getBoundingClientRect();
        const view = sc.getBoundingClientRect();
        const top = r.top - view.top;
        if (top < 8 || r.bottom - view.top > view.height * 0.85) {
          sc.scrollBy({ top: top - view.height * 0.2, behavior: "smooth" });
          lastScroll = performance.now();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      for (const el of lit.values()) el.classList.remove("playing");
    };
  }, [model, player, html, scroller]);

  return (
    <div className="relative">
      <div
        ref={box}
        dir="ltr"
        className="sheet space-y-2"
        onClick={(e) => {
          // A note exactly: its time. Anywhere else on a line: the nearest onset there.
          const note = (e.target as Element).closest?.(".note, .chord");
          const id = note?.classList.contains("chord") ? note.querySelector(".note")?.id : note?.id;
          let t = id ? firstOn.get(id) : undefined;
          if (t === undefined && box.current) {
            const r = box.current.getBoundingClientRect();
            t = timeAtPoint(stopsRef.current, e.clientX - r.left, e.clientY - r.top) ?? undefined;
          }
          if (t !== undefined) player.seek(t);
        }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <div ref={cursor} aria-hidden className="sheet-cursor pointer-events-none absolute left-0 top-0 hidden w-[3px] rounded-full" />
    </div>
  );
}
