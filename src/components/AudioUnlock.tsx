"use client";
// Keeps the app's sound working (mainly on iPhone): wakes it on taps and after coming back to the app,
// and starts loading the piano samples on the first touch, so the first note is already a real piano.

import { useEffect } from "react";
import { installAudioUnlock } from "@/lib/client/audio";
import { loadPiano } from "@/lib/client/score/piano";

export function AudioUnlock() {
  useEffect(() => {
    installAudioUnlock();
    const first = () => {
      document.removeEventListener("pointerdown", first, true);
      void loadPiano().catch(() => {});
    };
    document.addEventListener("pointerdown", first, true);
    return () => document.removeEventListener("pointerdown", first, true);
  }, []);
  return null;
}
