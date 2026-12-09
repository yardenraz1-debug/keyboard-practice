// Every screen enters and leaves with a short slide: in Hebrew, a screen deeper in the app comes in from
// the left and "back" (the arrow at the top) goes the other way; the bottom tabs crossfade. Only the
// screen moves: the tab bar and the practice bar stay put. Off in settings, or when the phone asks for
// less motion (globals.css).
import { ViewTransition } from "react";

export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter={{ "nav-back": "page-back", "nav-tab": "page-fade", default: "page-forward" }} exit={{ "nav-back": "page-back", "nav-tab": "page-fade", default: "page-forward" }} default="none">
      <div className="flex flex-1 flex-col">{children}</div>
    </ViewTransition>
  );
}
