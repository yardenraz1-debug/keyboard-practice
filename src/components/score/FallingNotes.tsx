"use client";

// Falling notes: the notes come down onto a keyboard; a key lights up while it should be pressed.
// Right hand (upper staff) in purple, left hand in teal.

import { useEffect, useRef } from "react";
import { firstNoteFrom, type ScoreModel } from "@/lib/score/model";
import type { Player } from "@/lib/client/score/player";

const BLACK = new Set([1, 3, 6, 8, 10]);
const isBlack = (p: number) => BLACK.has(((p % 12) + 12) % 12);
const COLORS = { right: "#6d4fc4", rightLit: "#9b7ff0", left: "#14a39a", leftLit: "#3fd1c6" };

/** Key layout for a range: x and width of every key, as fractions of the keyboard width. */
function layout(min: number, max: number) {
  let lo = min - 2;
  let hi = max + 2;
  while (lo % 12 !== 0) lo--; // start on a C
  while (hi % 12 !== 11) hi++; // end on a B
  const whites: number[] = [];
  for (let p = lo; p <= hi; p++) if (!isBlack(p)) whites.push(p);
  const w = 1 / whites.length;
  const keys = new Map<number, { x: number; w: number; black: boolean }>();
  whites.forEach((p, i) => keys.set(p, { x: i * w, w, black: false }));
  for (let p = lo; p <= hi; p++) {
    if (!isBlack(p)) continue;
    const left = keys.get(p - 1)!;
    keys.set(p, { x: left.x + w * 0.68, w: w * 0.64, black: true });
  }
  return { keys, lo, hi };
}

export function FallingNotes({ model, player }: { model: ScoreModel; player: Player }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const ctx = cv.getContext("2d")!;
    const { keys, lo, hi } = layout(model.minPitch, model.maxPitch);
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

      const keyH = Math.min(110, H * 0.22);
      const fallH = H - keyH;
      const t = player.time;
      // The next 3 seconds of real time are visible, whatever the speed.
      const span = 3000 * player.rate;
      const y = (time: number) => fallH - ((time - t) / span) * fallH;

      ctx.fillStyle = "#1c1630";
      ctx.fillRect(0, 0, W, fallH);
      // A faint line at every C.
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 1;
      for (let p = lo; p <= hi; p += 12) {
        const k = keys.get(p)!;
        ctx.beginPath();
        ctx.moveTo(k.x * W, 0);
        ctx.lineTo(k.x * W, fallH);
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
      const notes = model.notes;
      for (let i = firstNoteFrom(notes, t - 8000); i < notes.length && notes[i].on < t + span; i++) {
        const n = notes[i];
        if (n.off < t) continue;
        const k = keys.get(n.pitch);
        if (!k) continue;
        const right = n.staff === 1;
        const on = n.on <= t;
        if (on) lit.set(n.pitch, n.staff);
        const top = y(n.off);
        const bottom = Math.min(fallH, y(n.on));
        ctx.fillStyle = on ? (right ? COLORS.rightLit : COLORS.leftLit) : right ? COLORS.right : COLORS.left;
        const x = k.x * W + 1;
        const w = Math.max(3, k.w * W - 2);
        ctx.beginPath();
        ctx.roundRect(x, top, w, Math.max(4, bottom - top), Math.min(5, w / 2));
        ctx.fill();
      }

      // The keyboard: white keys first, black keys on top.
      const drawKey = (p: number) => {
        const k = keys.get(p)!;
        const s = lit.get(p);
        const h = k.black ? keyH * 0.62 : keyH;
        ctx.fillStyle = s !== undefined ? (s === 1 ? COLORS.rightLit : COLORS.leftLit) : k.black ? "#211a33" : "#ffffff";
        ctx.fillRect(k.x * W, fallH, k.w * W, h);
        ctx.strokeStyle = "#2a2240";
        ctx.strokeRect(k.x * W, fallH, k.w * W, h);
      };
      for (let p = lo; p <= hi; p++) if (!isBlack(p)) drawKey(p);
      for (let p = lo; p <= hi; p++) if (isBlack(p)) drawKey(p);
      // A dot on middle C.
      const c4 = keys.get(60);
      if (c4) {
        ctx.fillStyle = "#b9b2cc";
        ctx.beginPath();
        ctx.arc((c4.x + c4.w / 2) * W, fallH + keyH - 9, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(0, fallH - 2, W, 2);

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [model, player]);

  return <canvas ref={canvas} className="block h-full w-full touch-none" />;
}
