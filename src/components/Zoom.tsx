"use client";

// Wrap a card that opens a screen: on the way in the card grows into the screen, on the way back the
// screen shrinks into the card (src/app/template.tsx gives each screen the same name). Only one card per
// screen it opens on a page (two would share a name).

import { ViewTransition, type ReactElement } from "react";
import { zoomName } from "@/lib/client/zoom";

export function Zoom({ href, children }: { href: string; children: ReactElement }) {
  return (
    <ViewTransition name={zoomName(href)} share="zoom" default="none">
      {children}
    </ViewTransition>
  );
}
