"use client";

// On every screen: the running practice timer (tap to go back to it) and the metronome, if it is ticking.

import { showsTabBar } from "@/lib/client/tabs";
import { usePathname, useRouter } from "next/navigation";
import { useMetronome } from "@/lib/client/metronome";
import { elapsedSeconds, pausePractice, resumePractice, useRunning, useTick } from "@/lib/client/practiceTimer";
import { clock } from "@/lib/practiceStats";

export function PracticeBar() {
  const path = usePathname();
  const router = useRouter();
  const running = useRunning();
  const m = useMetronome();
  useTick(!!running?.since);
  if (path === "/practice" || path.startsWith("/login")) return null;
  if (!running && !m.playing) return null;
  // Over the player and song screens the bottom is full of controls: show it at the top there.
  const top = path.startsWith("/s/") || path.startsWith("/song/") || (path.startsWith("/jam/") && path !== "/jam/takes");
  // Above the bottom tabs where they show.
  const tabs = showsTabBar(path);

  return (
    <div dir="rtl" style={{ viewTransitionName: "practicebar" }} className={`pointer-events-none fixed end-3 z-[60] flex flex-col items-end gap-2 ${top ? "top-[calc(env(safe-area-inset-top)+3.75rem)]" : tabs ? "bottom-[calc(env(safe-area-inset-bottom)+5.25rem)]" : "bottom-[calc(env(safe-area-inset-bottom)+1rem)]"}`}>
      {running && (
        <div className="pointer-events-auto flex items-center overflow-hidden rounded-2xl bg-foreground text-background shadow-lg ring-1 ring-background/20">
          <button onClick={() => router.push("/practice")} className="flex items-center gap-2 py-2.5 ps-3.5 pe-2" aria-label="חזרה לתרגול">
            <span>{running.since ? "⏱️" : "⏸️"}</span>
            <span className="font-mono text-lg font-bold tabular-nums">{clock(elapsedSeconds(running))}</span>
            {running.target && <span className="max-w-[8.5rem] truncate text-sm opacity-80">{running.target.title}</span>}
          </button>
          <button onClick={() => (running.since ? pausePractice() : resumePractice())} className="h-full border-s border-background/15 px-3 py-2.5 text-lg" aria-label={running.since ? "השהיה" : "המשך"}>
            {running.since ? "⏸" : "▶"}
          </button>
        </div>
      )}
      {m.playing && (
        <button onClick={() => m.stop()} className="pointer-events-auto flex items-center gap-2 rounded-2xl bg-accent px-3.5 py-2 text-on-accent shadow-lg" aria-label="עצירת המטרונום">
          <span>🥁</span>
          <span className="font-bold tabular-nums">{m.bpm}</span>
          <span className="text-sm opacity-85">⏹</span>
        </button>
      )}
    </div>
  );
}
