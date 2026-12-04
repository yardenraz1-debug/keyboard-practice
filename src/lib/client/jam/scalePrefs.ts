"use client";
// Which scale or mode she likes for each kind of chord (e.g. Aeolian instead of Dorian over minor chords),
// kept on the phone. Applies to every chord of that kind until she changes it.

import { useSyncExternalStore } from "react";
import { loadPref, savePref } from "../prefs";

const EMPTY: Record<string, string> = {};
let prefs: Record<string, string> | null = null;
let version = 0;
const listeners = new Set<() => void>();

const get = () => (prefs ??= loadPref<Record<string, string>>("jam.scales", {}));

export function setScalePref(kind: string, id: string | null) {
  const next = { ...get() };
  if (id) next[kind] = id;
  else delete next[kind];
  prefs = next;
  savePref("jam.scales", next);
  version++;
  for (const fn of listeners) fn();
}

export function useScalePrefs(): Record<string, string> {
  const v = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => version,
    () => -1,
  );
  return v === -1 ? EMPTY : get();
}
