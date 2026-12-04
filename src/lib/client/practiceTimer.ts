"use client";
// The running practice session, kept on the phone (survives switching apps, reloading and moving between
// screens): when it started, time already counted, whether it runs now, and what is being practiced.

import { useEffect, useState, useSyncExternalStore } from "react";
import type { Target } from "../practiceStats";

export interface Running {
  startedAt: string;
  /** Milliseconds counted before the current run. */
  accumulated: number;
  /** When the current run began (null = paused). */
  since: number | null;
  target: Target | null;
}

const KEY = "kp:practice.running";
const listeners = new Set<() => void>();
let cache: Running | null | undefined;

function read(): Running | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Running) : null;
  } catch {
    return null;
  }
}

function write(r: Running | null) {
  try {
    if (r) localStorage.setItem(KEY, JSON.stringify(r));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: keep it in memory */
  }
  cache = r;
  for (const fn of listeners) fn();
}

export function getRunning(): Running | null {
  if (cache === undefined) cache = read();
  return cache;
}

export function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = read();
      fn();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

export function elapsedSeconds(r: Running, now = Date.now()): number {
  return Math.floor((r.accumulated + (r.since ? now - r.since : 0)) / 1000);
}

export function startPractice(target: Target | null) {
  write({ startedAt: new Date().toISOString(), accumulated: 0, since: Date.now(), target });
}

export function pausePractice() {
  const r = getRunning();
  if (r?.since) write({ ...r, accumulated: r.accumulated + Date.now() - r.since, since: null });
}

export function resumePractice() {
  const r = getRunning();
  if (r && !r.since) write({ ...r, since: Date.now() });
}

export function setPracticeTarget(target: Target | null) {
  const r = getRunning();
  if (r) write({ ...r, target });
}

export function clearPractice() {
  write(null);
}

export function useRunning(): Running | null {
  return useSyncExternalStore(subscribe, getRunning, () => null);
}

/** Re-render every second while `on`. */
export function useTick(on: boolean) {
  const [, setN] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setN((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [on]);
}
