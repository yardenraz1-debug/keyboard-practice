"use client";
// Small settings kept on this phone (browser storage), e.g. the keyboard range of each score.
// Storage can be missing or full; then the defaults are used.

export function loadPref<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`kp:${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function savePref(key: string, value: unknown) {
  try {
    localStorage.setItem(`kp:${key}`, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}
