"use client";
// Data for the screens, kept while the app is open and shared between screens (home, practice and the
// drills all read /api/practice once).
//
// Moving to a screen: the screen transition starts only once the new screen has its data (at most
// WAIT_MS), so it slides in filled, not as a spinner that fills in after. This works by suspending the
// first render of a screen during the navigation (React keeps the old screen up meanwhile). On the first
// load of the app (and during hydration) nothing suspends: the screen shows its loading state and fills in.
//
// A screen she comes back to shows its last data at once and refreshes it quietly. Any change sent to the
// server (POST, PATCH, DELETE) marks everything for a refresh the next time a screen shows it.

import { use, useCallback, useEffect, useSyncExternalStore } from "react";
import { api, ApiError, lastChange } from "./api";

const WAIT_MS = 1500;
const FRESH_MS = 1500;

interface Entry {
  data?: unknown;
  error?: string;
  at: number;
}

const entries = new Map<string, Entry>();
const inflight = new Map<string, Promise<void>>();
const waits = new Map<string, Promise<void>>();
const listeners = new Map<string, Set<() => void>>();
let ready = false;

function set(url: string, e: Entry) {
  entries.set(url, e);
  listeners.get(url)?.forEach((l) => l());
}

function load(url: string): Promise<void> {
  const running = inflight.get(url);
  if (running) return running;
  const p = api(url)
    .then((data) => set(url, { data, at: Date.now() }))
    .catch((e) => {
      const old = entries.get(url);
      // Keep showing what she had if a refresh fails; report the error only when there is nothing.
      if (old?.data !== undefined) set(url, { ...old, at: Date.now() });
      else set(url, { error: e instanceof ApiError ? e.message : "שגיאה", at: Date.now() });
    })
    .finally(() => inflight.delete(url));
  inflight.set(url, p);
  return p;
}

/** The data, or a wait of at most WAIT_MS for it (the same promise every time, as React's use() wants). */
function waitFor(url: string): Promise<void> {
  let w = waits.get(url);
  if (!w) {
    w = Promise.race([load(url), new Promise<void>((r) => setTimeout(r, WAIT_MS))]);
    waits.set(url, w);
    void w.then(() => setTimeout(() => waits.delete(url), 0));
  }
  return w;
}

/** Put data in the cache from outside a screen (e.g. what a save returned). */
export function primeApi(url: string, data: unknown) {
  set(url, { data, at: Date.now() });
}

const noop = () => () => {};

export function useApi<T>(url: string | null) {
  const subscribe = useCallback(
    (cb: () => void) => {
      if (!url) return () => {};
      let s = listeners.get(url);
      if (!s) listeners.set(url, (s = new Set()));
      s.add(cb);
      return () => s.delete(cb);
    },
    [url],
  );
  const entry = useSyncExternalStore(
    subscribe,
    () => (url ? entries.get(url) : undefined),
    () => undefined,
  );
  // True after hydration; false while the server renders and while the first screen hydrates.
  const hydrated = useSyncExternalStore(noop, () => true, () => false);

  if (url && ready && hydrated && entry?.data === undefined && entry?.error === undefined) use(waitFor(url));

  useEffect(() => {
    ready = true;
    if (!url) return;
    const e = entries.get(url);
    if (!e || e.data === undefined || Date.now() - e.at > FRESH_MS || e.at < lastChange()) void load(url);
  }, [url]);

  const mutate = useCallback(
    (v: T | ((cur: T | undefined) => T)) => {
      if (!url) return;
      const cur = entries.get(url)?.data as T | undefined;
      set(url, { data: typeof v === "function" ? (v as (c: T | undefined) => T)(cur) : v, at: Date.now() });
    },
    [url],
  );
  const reload = useCallback(() => (url ? load(url) : Promise.resolve()), [url]);

  return { data: entry?.data as T | undefined, error: entry?.error ?? null, mutate, reload };
}

/** A value from localStorage that is there on the first render of a screen opened in the app (undefined on
 * the server and while the first screen hydrates, as the server doesn't know it; null when not set). */
export function useStored(key: string): string | null | undefined {
  return useSyncExternalStore(
    noop,
    () => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    () => undefined,
  );
}
