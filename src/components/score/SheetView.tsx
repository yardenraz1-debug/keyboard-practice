"use client";

// Sheet music: every page as an SVG. Notes being played light up, and the page follows them.
// Tap a note to jump there.

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { soundingAt, type ScoreModel } from "@/lib/score/model";
import type { Player } from "@/lib/client/score/player";

export function SheetView({ pages, model, player, scroller }: { pages: string[]; model: ScoreModel; player: Player; scroller: RefObject<HTMLElement | null> }) {
  const box = useRef<HTMLDivElement>(null);
  const html = useMemo(() => pages.map((svg) => `<div class="sheet-page">${svg}</div>`).join(""), [pages]);
  const firstOn = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of model.notes) if (!m.has(n.id)) m.set(n.id, n.on);
    return m;
  }, [model]);

  // Highlight loop: mark sounding notes, scroll when they leave the view.
  useEffect(() => {
    const root = box.current;
    if (!root) return;
    let lit = new Map<string, Element>();
    let raf = 0;
    let lastScroll = 0;
    const tick = () => {
      const now = soundingAt(model.notes, player.time);
      const want = new Set(now.map((n) => n.id));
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
      // Follow the music: keep the playing notes in the upper part of the screen.
      const first = next.values().next().value as Element | undefined;
      const sc = scroller.current;
      if (first && sc && player.playing && performance.now() - lastScroll > 400) {
        const r = first.getBoundingClientRect();
        const box = sc.getBoundingClientRect();
        const top = r.top - box.top;
        if (top < 10 || r.bottom - box.top > box.height * 0.72) {
          sc.scrollBy({ top: top - box.height * 0.25, behavior: "smooth" });
          lastScroll = performance.now();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      for (const el of lit.values()) el.classList.remove("playing");
    };
  }, [model, player, html, scroller]);

  return (
    <div
      ref={box}
      dir="ltr"
      className="sheet space-y-2"
      onClick={(e) => {
        const note = (e.target as Element).closest?.(".note, .chord");
        const id = note?.classList.contains("chord") ? note.querySelector(".note")?.id : note?.id;
        const t = id ? firstOn.get(id) : undefined;
        if (t !== undefined) player.seek(t);
      }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
