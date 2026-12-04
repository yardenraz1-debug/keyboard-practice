"use client";
// One sound engine for the whole app (piano, chords, metronome), kept working on iPhone:
// - plays through the ringer's silent switch, like a music app (audio session "playback");
// - unlocks on a real tap (touchend / click), which iPhone requires, not only on touchstart;
// - never waits forever for iPhone to resume sound (resume() can hang), it starts a fresh engine instead;
// - after the app was in the background (screen locked, another app, a call, a Clock alarm) the old
//   engine can stay silent while saying "running", so the next tap starts a fresh one.
// Everyone (pianos, players, the metronome) uses this one AudioContext; when it is replaced they get
// an "audio reset" so they can re-anchor their timing.

type Ctor = typeof AudioContext;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let stale = false; // the app was in the background: start fresh on the next tap
let hiddenAt = 0;
let installed = false;
let hold = 0; // recording: never swap the engine under it
let sessionType: "playback" | "play-and-record" = "playback";
const resetListeners = new Set<() => void>();

/** iPhone: play even when the silent switch is on; "play-and-record" while the microphone is in use. */
export function playbackSession() {
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  try {
    if (nav.audioSession && nav.audioSession.type !== sessionType) nav.audioSession.type = sessionType;
  } catch {
    /* not supported */
  }
}

/** The microphone is on (recording, pitch): iPhone needs the "play-and-record" audio session. */
export function setMicSession(on: boolean) {
  sessionType = on ? "play-and-record" : "playback";
  playbackSession();
}

/** While recording, the engine stays as it is (a fresh one would cut the recording). */
export function holdAudioEngine(on: boolean) {
  hold = Math.max(0, hold + (on ? 1 : -1));
}

function create() {
  playbackSession();
  const C: Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: Ctor }).webkitAudioContext;
  ctx = new C({ latencyHint: "interactive" });
  // A gentle limiter so big chords don't distort.
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.ratio.value = 4;
  master = ctx.createGain();
  master.gain.value = 1;
  master.connect(comp).connect(ctx.destination);
  // Another sound took over (Siri, an alarm, a call): on iPhone it may not come back by itself.
  const mine = ctx;
  mine.onstatechange = () => {
    if (mine === ctx && (mine.state as string) === "interrupted") stale = true;
  };
}

/** The app's AudioContext (created on first use; starts silent until a tap wakes it). */
export function audioContext(): AudioContext {
  if (!ctx || ctx.state === "closed") create();
  return ctx!;
}

/** Where every sound connects. */
export function output(): AudioNode {
  audioContext();
  return master!;
}

/** Called when the engine was replaced (timing starts over). */
export function onAudioReset(fn: () => void): () => void {
  resetListeners.add(fn);
  return () => resetListeners.delete(fn);
}

function recreate() {
  const old = ctx;
  ctx = null;
  master = null;
  try {
    void old?.close().catch(() => {});
  } catch {
    /* already closed */
  }
  create();
  for (const fn of resetListeners) fn();
}

/** One silent sample: iPhone wants real output started inside the tap. */
function prime(c: AudioContext) {
  try {
    const src = c.createBufferSource();
    src.buffer = c.createBuffer(1, 1, c.sampleRate);
    src.connect(c.destination);
    src.start(0);
  } catch {
    /* ignore */
  }
}

const settle = (p: Promise<void>, ms: number) => Promise.race([p.then(() => true).catch(() => false), new Promise<boolean>((r) => setTimeout(() => r(false), ms))]);

let waking: Promise<AudioContext> | null = null;

/**
 * Make sure sound can play now. Call it from a tap: everything iPhone checks (starting a silent sample,
 * asking to resume) happens right away, inside the tap, before anything is awaited.
 */
export function wakeAudio(): Promise<AudioContext> {
  playbackSession();
  if (stale && ctx && !hold) {
    stale = false;
    recreate();
  }
  const c = audioContext();
  prime(c);
  if (c.state === "running") return Promise.resolve(c);
  const asked = c.resume();
  if (waking) return waking;
  waking = (async () => {
    try {
      await settle(asked, 700);
      if ((c.state as AudioContextState) === "running") return c;
      if (ctx !== c || hold) return audioContext();
      // Stuck ("interrupted", or resume never answered): a fresh engine. This is no longer inside the
      // tap, so if it stays silent the next tap anywhere finishes waking it (see installAudioUnlock).
      recreate();
      const n = audioContext();
      prime(n);
      await settle(n.resume(), 700);
      return n;
    } finally {
      waking = null;
    }
  })();
  return waking;
}

const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Listen for taps and for coming back to the app, to keep the engine healthy. Run once on the client. */
export function installAudioUnlock() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  playbackSession();
  const onTap = () => {
    if (ctx && (stale || ctx.state !== "running")) void wakeAudio();
  };
  for (const type of ["touchend", "click", "keydown"]) document.addEventListener(type, onTap, { capture: true, passive: true });
  // iPhone: after the app was away (locked screen, another app, a call) its old engine may be silent
  // even when it says "running", so the next tap starts a fresh one. Elsewhere, waking it is enough.
  const ios = isIOS();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") hiddenAt = Date.now();
    else if (ios && ctx && hiddenAt && Date.now() - hiddenAt > 1000) stale = true;
  });
  // Coming back from the app switcher on iPhone doesn't always fire visibilitychange.
  window.addEventListener("pageshow", (e) => {
    if (ios && (e as PageTransitionEvent).persisted && ctx) stale = true;
  });
}
