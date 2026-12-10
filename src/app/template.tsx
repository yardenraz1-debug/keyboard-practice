"use client";

// Moving between screens, like a phone app:
// - forward (any link or button): the new screen slides in over the whole width from the left (Hebrew),
//   the old one moves aside and dims;
// - back (the arrow at the top, the phone's back button): the screen slides away and the one under it
//   comes back;
// - a card (<Zoom>) grows into the screen it opens, and the screen shrinks back into it;
// - the bottom tabs crossfade.
// The phone's back button gets the same "back" slide from a script in <head> (src/lib/headScripts.ts).
// Going back or to a tab returns to where she was on that screen (src/lib/client/scrollMemory.ts).
// Only the screen moves: the tab bar stays on top. Off in settings (globals.css).
import { usePathname } from "next/navigation";
import { ViewTransition } from "react";
import { useScrollMemory } from "@/lib/client/scrollMemory";
import { zoomName } from "@/lib/client/zoom";

const ENTER = { "nav-back": "back-in", "nav-tab": "tab-in", "nav-zoom": "fwd-in", default: "fwd-in" };
const EXIT = { "nav-back": "back-out", "nav-tab": "tab-out", "nav-zoom": "zoom-under", default: "fwd-out" };

export default function Template({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  useScrollMemory(path);
  return (
    // Keyed by the whole address: Next.js keeps this template when only a deeper part changes (/practice ->
    // /practice/chords), which would move nothing; a new key makes it a screen change too.
    <ViewTransition key={path} name={zoomName(path)} share="zoom" enter={ENTER} exit={EXIT} default="none">
      <div className="flex flex-1 flex-col">{children}</div>
    </ViewTransition>
  );
}
