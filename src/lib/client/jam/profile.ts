"use client";
// Her singing profile, kept in Supabase (and on the phone for a quick start and offline): vocal range and
// her key, tempo and feel for each tune.

import { useSyncExternalStore } from "react";
import { api } from "../api";
import { loadPref, savePref } from "../prefs";

export interface TuneSettings {
  steps?: number;
  tempo?: number;
  feel?: string;
}
export interface JamProfile {
  vocal_low: number | null;
  vocal_high: number | null;
  tunes: Record<string, TuneSettings>;
}

const EMPTY: JamProfile = { vocal_low: null, vocal_high: null, tunes: {} };
let profile: JamProfile | null = null;
let fetched = false;
let version = 0;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let pending: Record<string, unknown> = {};

function emit() {
  version++;
  for (const fn of listeners) fn();
}

function local(): JamProfile {
  if (!profile) {
    const p = loadPref<JamProfile>("jam.profile", EMPTY);
    // Settings kept per tune before the profile existed.
    profile = { ...EMPTY, ...p, tunes: { ...(p.tunes ?? {}) } };
  }
  return profile;
}

/** Fetch the saved profile once per visit (the phone's copy shows meanwhile). */
export function refreshProfile() {
  if (fetched || typeof window === "undefined") return;
  fetched = true;
  api<{ profile: JamProfile }>("/api/jam/profile")
    .then(({ profile: p }) => {
      const mine = local();
      // Anything changed here but not yet sent wins over the server's copy.
      profile = { ...p, ...("vocal_low" in pending ? { vocal_low: mine.vocal_low, vocal_high: mine.vocal_high } : {}), tunes: { ...p.tunes, ...((pending.tunes as JamProfile["tunes"]) ?? {}) } };
      savePref("jam.profile", profile);
      emit();
    })
    .catch(() => {
      fetched = false;
    });
}

export function getProfile(): JamProfile {
  return local();
}

function send(change: Record<string, unknown>) {
  pending = { ...pending, ...change, ...(change.tunes ? { tunes: { ...((pending.tunes as object) ?? {}), ...(change.tunes as object) } } : {}) };
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    const body = pending;
    pending = {};
    void api("/api/jam/profile", { method: "PUT", body }).catch(() => {
      // Offline or not saved: try again with the next change.
      pending = { ...body, ...pending };
    });
  }, 800);
}

export function setVocalRange(low: number | null, high: number | null) {
  profile = { ...local(), vocal_low: low, vocal_high: high };
  savePref("jam.profile", profile);
  send({ vocal_low: low, vocal_high: high });
  emit();
}

export function setTuneSettings(id: string, s: TuneSettings) {
  const tunes = { ...local().tunes };
  if (Object.keys(s).length) tunes[id] = s;
  else delete tunes[id];
  profile = { ...local(), tunes };
  savePref("jam.profile", profile);
  send({ tunes: { [id]: s } });
  emit();
}

export function useJamProfile(): JamProfile {
  const v = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      refreshProfile();
      return () => listeners.delete(fn);
    },
    () => version,
    () => -1,
  );
  // The server's render (and hydration) shows the empty profile; the phone's copy right after.
  return v === -1 ? EMPTY : local();
}
