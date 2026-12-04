"use client";

// Falling notes: the notes come down onto a keyboard; a key lights up while it should be pressed.
// Right hand (upper staff) and left hand in the theme's two hand colours, on a dark stage.
// Focus on part of the keyboard: pinch to zoom, drag sideways to move, double-tap for the whole piece.
// "Follow" keeps the width and slides along with the music. Notes outside the view show as arrows at the edge.

import { useEffect, useRef } from "react";
import { firstNoteFrom, type ScoreModel } from "@/lib/score/model";
import { HIGHEST, LOWEST, clampView, isBlack, noteName, whiteIndex, type KeyView, type NameStyle } from "@/lib/score/keyboard";
import type { Player } from "@/lib/client/score/player";
import { themeColor } from "@/lib/client/theme";

// Colours from the current theme (read again when the theme changes).
const COLORS = { right: "#d9577f", rightLit: "#f58fae", left: "#2e9c87", leftLit: "#5fd0b8", stage: "#2a1a22", keyBlack: "#3a2530", keyLine: "#5a3b48", accent: "#c9466e" };
function readColors() {
  COLORS.right = themeColor("--hand-right", COLORS.right);
  COLORS.rightLit = themeColor("--hand-right-lit", COLORS.rightLit);
  COLORS.left = themeColor("--hand-left", COLORS.left);
  COLORS.leftLit = themeColor("--hand-left-lit", COLORS.leftLit);
  COLORS.stage = themeColor("--stage", COLORS.stage);
  COLORS.keyBlack = themeColor("--key-black", COLORS.keyBlack);
  COLORS.keyLine = themeColor("--key-line", COLORS.keyLine);
  COLORS.accent = themeColor("--accent", COLORS.accent);
}

// White-key index of every pitch on the piano (black keys get the white key below them).
const W_INDEX: number[] = [];
for (let p = LOWEST; p <= HIGHEST; p++) W_INDEX[p] = whiteIndex(p);

export interface ViewRequest {
  view: KeyView;
  follow: boolean;
  /** Changes every time a preset is picked, so the same preset can be picked again. */
  nonce: number;
}

export function FallingNotes({
  model,
  player,
  request,
  names,
  onUserMove,
  onDoubleTap,
}: {
  model: ScoreModel;
  player: Player;
  request: ViewRequest;
  names: NameStyle;
  /** She pinched or dragged. following = still in follow mode (a pinch only changes its width). */
  onUserMove: (v: KeyView, following: boolean) => void;
  onDoubleTap: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<KeyView>(request.view);
  const follow = useRef(request.follow);
  const namesRef = useRef(names);
  const moveCb = useRef(onUserMove);
  const tapCb = useRef(onDoubleTap);
  useEffect(() => {
    namesRef.current = names;
    moveCb.current = onUserMove;
    tapCb.current = onDoubleTap;
  });
  useEffect(() => {
    view.current = clampView(request.view);
    follow.current = request.follow;
  }, [request]);

  // The theme's colours, now and whenever it changes.
  useEffect(() => {
    readColors();
    window.addEventListener("kp-theme", readColors);
    return () => window.removeEventListener("kp-theme", readColors);
  }, []);

  // Drawing loop.
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const ctx = cv.getContext("2d")!;
    let raf = 0;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const W = cv.clientWidth;
      const H = cv.clientHeight;
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const t = player.time;
      const span = 3000 * player.rate; // the next 3 seconds of real time, whatever the speed
      const notes = model.notes;
      const from = firstNoteFrom(notes, t - 8000);

      // Follow: slide smoothly toward the notes coming up.
      if (follow.current) {
        let lo = 999;
        let hi = -1;
        for (let i = from; i < notes.length && notes[i].on < t + span * 0.8; i++) {
          if (notes[i].off < t) continue;
          lo = Math.min(lo, W_INDEX[notes[i].pitch] ?? 0);
          hi = Math.max(hi, W_INDEX[notes[i].pitch] ?? 0);
        }
        if (hi >= 0) {
          const v = view.current;
          const target = (lo + hi) / 2 - v.count / 2 + 0.5;
          view.current = clampView({ start: v.start + (target - v.start) * 0.05, count: v.count });
        }
      }

      const { start, count } = view.current;
      const kw = W / count; // width of one white key
      const keyH = Math.min(120, Math.max(70, H * 0.24));
      const fallH = H - keyH;
      const y = (time: number) => fallH - ((time - t) / span) * fallH;
      const keyX = (p: number) => (isBlack(p) ? (W_INDEX[p] + 0.68 - start) * kw : (W_INDEX[p] - start) * kw);
      const keyW = (p: number) => (isBlack(p) ? kw * 0.64 : kw);

      // Visible pitch range.
      let pLo = LOWEST;
      while (pLo < HIGHEST && W_INDEX[pLo] < Math.floor(start)) pLo++;
      let pHi = HIGHEST;
      while (pHi > LOWEST && W_INDEX[pHi] > Math.ceil(start + count)) pHi--;

      ctx.fillStyle = COLORS.stage;
      ctx.fillRect(0, 0, W, fallH);
      // A faint line at every C.
      ctx.strokeStyle = "rgba(255,255,255,0.07)";
      ctx.lineWidth = 1;
      for (let p = pLo; p <= pHi; p++) {
        if (p % 12 !== 0) continue;
        const x = keyX(p);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, fallH);
        ctx.stroke();
      }
      // Bar lines.
      ctx.strokeStyle = "rgba(255,255,255,0.13)";
      for (const m of model.measures) {
        if (m.on < t - 200 || m.on > t + span) continue;
        const yy = y(m.on);
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.lineTo(W, yy);
        ctx.stroke();
      }

      const lit = new Map<number, number>(); // pitch -> staff
      const offLeft: { y: number; right: boolean }[] = [];
      const offRight: { y: number; right: boolean }[] = [];
      for (let i = from; i < notes.length && notes[i].on < t + span; i++) {
        const n = notes[i];
        if (n.off < t) continue;
        const right = n.staff === 1;
        const on = n.on <= t;
        if (on) lit.set(n.pitch, n.staff);
        const x = keyX(n.pitch);
        const w = keyW(n.pitch);
        const bottom = Math.min(fallH, y(n.on));
        if (x + w < 0 || x > W) {
          (x > W ? offRight : offLeft).push({ y: bottom, right });
          continue;
        }
        const top = y(n.off);
        ctx.fillStyle = on ? (right ? COLORS.rightLit : COLORS.leftLit) : right ? COLORS.right : COLORS.left;
        const nw = Math.max(3, w - 2);
        ctx.beginPath();
        ctx.roundRect(x + 1, top, nw, Math.max(4, bottom - top), Math.min(5, nw / 2));
        ctx.fill();
      }

      // Arrows at the edges for notes outside the view.
      const arrow = (list: typeof offLeft, left: boolean) => {
        let last = -99;
        for (const a of list) {
          if (Math.abs(a.y - last) < 14) continue;
          last = a.y;
          ctx.fillStyle = a.right ? COLORS.rightLit : COLORS.leftLit;
          ctx.beginPath();
          if (left) {
            ctx.moveTo(13, a.y - 6);
            ctx.lineTo(13, a.y + 6);
            ctx.lineTo(3, a.y);
          } else {
            ctx.moveTo(W - 13, a.y - 6);
            ctx.lineTo(W - 13, a.y + 6);
            ctx.lineTo(W - 3, a.y);
          }
          ctx.closePath();
          ctx.fill();
        }
      };
      arrow(offLeft, true);
      arrow(offRight, false);

      // The keyboard: white keys first, black keys on top.
      const style = namesRef.current;
      const fontPx = Math.min(13, kw * 0.42);
      ctx.textAlign = "center";
      ctx.direction = "ltr";
      ctx.textBaseline = "alphabetic";
      for (let p = pLo; p <= pHi; p++) {
        if (isBlack(p)) continue;
        const x = keyX(p);
        const s = lit.get(p);
        ctx.fillStyle = s !== undefined ? (s === 1 ? COLORS.rightLit : COLORS.leftLit) : "#ffffff";
        ctx.fillRect(x, fallH, kw, keyH);
        ctx.strokeStyle = COLORS.keyLine;
        ctx.strokeRect(x, fallH, kw, keyH);
        // Names: every white key when chosen; otherwise only the C's (with the octave) to find your way.
        if (fontPx >= 7) {
          // Octave numbers only with letters ("C4"); Hebrew names stay plain (mixed direction reads badly).
          const label = style !== "off" ? noteName(p, style, style === "letters" && p % 12 === 0) : p % 12 === 0 ? noteName(p, "letters", true) : "";
          if (label) {
            ctx.font = `${p === 60 ? "600 " : ""}${fontPx}px system-ui, sans-serif`;
            ctx.fillStyle = s !== undefined ? "#ffffff" : p === 60 ? COLORS.accent : "#8a83a0";
            ctx.fillText(label, x + kw / 2, fallH + keyH - 7);
          }
        }
      }
      for (let p = pLo; p <= pHi; p++) {
        if (!isBlack(p)) continue;
        const x = keyX(p);
        const s = lit.get(p);
        ctx.fillStyle = s !== undefined ? (s === 1 ? COLORS.rightLit : COLORS.leftLit) : COLORS.keyBlack;
        ctx.fillRect(x, fallH, kw * 0.64, keyH * 0.62);
      }
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(0, fallH - 2, W, 2);

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [model, player]);

  // Gestures: one finger drags, two fingers pinch, double-tap resets.
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const pts = new Map<number, { x: number; y: number }>();
    let base: { view: KeyView; x: number; dist: number; mid: number } | null = null;
    let moved = false;
    let lastTap = 0;

    const begin = () => {
      const list = [...pts.values()];
      const W = cv.clientWidth || 1;
      if (list.length === 1) base = { view: { ...view.current }, x: list[0].x, dist: 0, mid: list[0].x / W };
      else if (list.length >= 2) {
        const [a, b] = list;
        base = { view: { ...view.current }, x: (a.x + b.x) / 2, dist: Math.max(20, Math.abs(a.x - b.x)), mid: (a.x + b.x) / 2 / W };
      }
    };
    const down = (e: PointerEvent) => {
      cv.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      moved = false;
      begin();
    };
    const move = (e: PointerEvent) => {
      if (!pts.has(e.pointerId) || !base) return;
      pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      const W = cv.clientWidth || 1;
      const list = [...pts.values()];
      let next: KeyView;
      if (list.length >= 2) {
        const [a, b] = list;
        const dist = Math.max(20, Math.abs(a.x - b.x));
        const count = base.view.count * (base.dist / dist);
        const anchor = base.view.start + base.mid * base.view.count; // the key under the fingers stays put
        const mid = (a.x + b.x) / 2 / W;
        next = { start: anchor - mid * count, count };
      } else {
        const dx = list[0].x - base.x;
        if (Math.abs(dx) < 4 && !moved) return;
        next = { start: base.view.start - (dx / W) * base.view.count, count: base.view.count };
      }
      moved = true;
      if (list.length < 2) follow.current = false;
      view.current = clampView(next);
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (moved && pts.size === 0) moveCb.current(view.current, follow.current);
      if (!moved && pts.size === 0) {
        const now = performance.now();
        if (now - lastTap < 320) {
          lastTap = 0;
          tapCb.current();
        } else lastTap = now;
      }
      begin();
    };
    const wheel = (e: WheelEvent) => {
      // Mouse / trackpad on a computer: wheel zooms around the pointer, shift+wheel moves.
      e.preventDefault();
      const W = cv.clientWidth || 1;
      const v = view.current;
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        view.current = clampView({ start: v.start + ((e.deltaX || e.deltaY) / W) * v.count, count: v.count });
      } else {
        const count = v.count * Math.exp(e.deltaY * 0.002);
        const anchor = v.start + (e.offsetX / W) * v.count;
        view.current = clampView({ start: anchor - (e.offsetX / W) * count, count });
      }
      const zooming = !(e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY));
      if (!zooming) follow.current = false;
      moveCb.current(view.current, follow.current);
    };
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointercancel", up);
    cv.addEventListener("wheel", wheel, { passive: false });
    return () => {
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerup", up);
      cv.removeEventListener("pointercancel", up);
      cv.removeEventListener("wheel", wheel);
    };
  }, []);

  return <canvas ref={canvas} className="block h-full w-full touch-none select-none" />;
}
