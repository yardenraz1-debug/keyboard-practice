// Practice sessions: today's minutes, the streak, the last week, durations in Hebrew, and what to
// practice today. Days are the phone's local days. No browser or server code here, so it is unit-tested.

import type { SectionStatus } from "./practice";

export interface PracticeSession {
  id: string;
  started_at: string;
  seconds: number;
  piece_id: string | null;
  section_id: string | null;
  song_id: string | null;
  title: string | null;
  bpm: number | null;
  note: string | null;
}

export const GOAL_MIN = 5;
export const GOAL_MAX = 240;
/** A day counts for the streak with at least this much practice. */
export const STREAK_SECONDS = 60;

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-04" in the phone's own time. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function secondsByDay(sessions: PracticeSession[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of sessions) {
    const k = dayKey(new Date(s.started_at));
    out.set(k, (out.get(k) ?? 0) + s.seconds);
  }
  return out;
}

export function todaySeconds(sessions: PracticeSession[], now = new Date()): number {
  return secondsByDay(sessions).get(dayKey(now)) ?? 0;
}

/** Days in a row with practice, up to today (a day without practice yet today doesn't break it). */
export function streak(sessions: PracticeSession[], now = new Date()): number {
  const days = secondsByDay(sessions);
  const has = (d: Date) => (days.get(dayKey(d)) ?? 0) >= STREAK_SECONDS;
  let d = has(now) ? now : addDays(now, -1);
  let n = 0;
  while (has(d) && n < 3650) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

const WEEKDAY = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];

/** The last `n` days, oldest first, with their practice time. */
export function lastDays(sessions: PracticeSession[], n = 7, now = new Date()): { key: string; label: string; seconds: number; today: boolean }[] {
  const days = secondsByDay(sessions);
  return Array.from({ length: n }, (_, i) => {
    const d = addDays(now, i - n + 1);
    const key = dayKey(d);
    return { key, label: WEEKDAY[d.getDay()], seconds: days.get(key) ?? 0, today: i === n - 1 };
  });
}

/** 754 -> "12:34", 3754 -> "1:02:34". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** 1500 -> "25 דקות", 60 -> "דקה", 3900 -> "שעה ו-5 דקות", 30 -> "פחות מדקה". */
export function minutesText(seconds: number): string {
  const total = Math.round(seconds / 60);
  if (seconds > 0 && total === 0) return "פחות מדקה";
  const h = Math.floor(total / 60);
  const m = total % 60;
  const mins = m === 1 ? "דקה" : m === 2 ? "שתי דקות" : `${m} דקות`;
  if (!h) return total === 0 ? "0 דקות" : mins;
  const hours = h === 1 ? "שעה" : h === 2 ? "שעתיים" : `${h} שעות`;
  return m ? `${hours} ו-${mins}` : hours;
}

/** "היום", "אתמול", "לפני 3 ימים", or a date. */
export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const k = dayKey(d);
  if (k === dayKey(now)) return "היום";
  if (k === dayKey(addDays(now, -1))) return "אתמול";
  const days = Math.round((new Date(dayKey(now)).getTime() - new Date(k).getTime()) / 86400000);
  if (days > 1 && days < 7) return `לפני ${days} ימים`;
  return `${d.getDate()}.${d.getMonth() + 1}`;
}

// ---------- what to practice today ----------

export interface PlanSection {
  id: string;
  name: string;
  status: SectionStatus;
  target_bpm: number | null;
  current_bpm: number | null;
  position: number;
}
export interface PlanPiece {
  id: string;
  title: string;
  status: "learning" | "repertoire" | "archived";
  sections: PlanSection[];
}
export interface PlanSong {
  id: string;
  title: string;
  artist: string | null;
}

export type Target =
  | { kind: "section"; id: string; title: string; subtitle: string; pieceId: string; targetBpm: number | null; currentBpm: number | null }
  | { kind: "piece"; id: string; title: string; subtitle?: string }
  | { kind: "song"; id: string; title: string; subtitle?: string };

export interface Idea {
  target: Target;
  reason: string;
}

const STATUS_WEIGHT: Record<SectionStatus, number> = { almost: 3, learning: 2, new: 1, solid: 0 };

/** When each section, piece and song was last practiced. */
export function lastPracticed(sessions: PracticeSession[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of sessions) {
    const t = Date.parse(s.started_at);
    for (const id of [s.section_id, s.piece_id, s.song_id]) if (id && (out.get(id) ?? 0) < t) out.set(id, t);
  }
  return out;
}

export function sectionTarget(p: PlanPiece, s: PlanSection): Target {
  return { kind: "section", id: s.id, title: s.name, subtitle: p.title, pieceId: p.id, targetBpm: s.target_bpm, currentBpm: s.current_bpm };
}

/**
 * Up to `max` ideas for today: sections still being learned that waited longest (almost-done ones first),
 * and one repertoire piece that wasn't played for a while, so it isn't forgotten.
 */
export function ideasForToday(pieces: PlanPiece[], sessions: PracticeSession[], now = new Date(), max = 3): Idea[] {
  const last = lastPracticed(sessions);
  const daysSince = (id: string) => {
    const t = last.get(id);
    return t === undefined ? Infinity : Math.floor((now.getTime() - t) / 86400000);
  };
  const open = pieces
    .filter((p) => p.status === "learning")
    .flatMap((p) => p.sections.filter((s) => s.status !== "solid").map((s) => ({ p, s, days: daysSince(s.id) })));
  open.sort((a, b) => {
    // Not today yet first; then the longest wait; almost-done before new; then the piece's order.
    const ta = a.days === 0 ? 1 : 0;
    const tb = b.days === 0 ? 1 : 0;
    if (ta !== tb) return ta - tb;
    const wa = Math.min(a.days, 30) + STATUS_WEIGHT[a.s.status] * 2;
    const wb = Math.min(b.days, 30) + STATUS_WEIGHT[b.s.status] * 2;
    if (wa !== wb) return wb - wa;
    return a.s.position - b.s.position;
  });
  const reasonFor = (s: PlanSection, days: number) =>
    days === Infinity
      ? s.status === "new"
        ? "קטע חדש: להתחיל לאט"
        : s.status === "almost"
          ? "כמעט שם: עוד קצת ל-✓"
          : "עוד לא תרגלת אותו עם הטיימר"
      : days === 0
        ? "כבר תרגלת היום, עוד סיבוב"
        : s.status === "almost"
          ? `כמעט שם, לא תרגלת ${days === 1 ? "מאתמול" : `${days} ימים`}`
          : `לא תרגלת ${days === 1 ? "מאתמול" : `${days} ימים`}`;
  const ideas: Idea[] = [];
  const perPiece = new Map<string, number>();
  for (const { p, s, days } of open) {
    if (ideas.length >= Math.max(1, max - 1)) break;
    if ((perPiece.get(p.id) ?? 0) >= 2) continue;
    perPiece.set(p.id, (perPiece.get(p.id) ?? 0) + 1);
    ideas.push({ target: sectionTarget(p, s), reason: reasonFor(s, days) });
  }
  const rep = pieces
    .filter((p) => p.status === "repertoire")
    .map((p) => ({ p, days: daysSince(p.id) }))
    .filter((x) => x.days >= 3)
    .sort((a, b) => b.days - a.days)[0];
  if (rep && ideas.length < max) ideas.push({ target: { kind: "piece", id: rep.p.id, title: rep.p.title }, reason: rep.days === Infinity ? "מהרפרטואר: לנגן כדי לא לשכוח" : `מהרפרטואר: לא ניגנת ${rep.days} ימים` });
  // Room left: more sections.
  for (const { p, s, days } of open) {
    if (ideas.length >= max) break;
    if (ideas.some((i) => i.target.id === s.id)) continue;
    ideas.push({ target: sectionTarget(p, s), reason: reasonFor(s, days) });
  }
  return ideas.slice(0, max);
}

/** The latest "next time" note. */
export function lastNote(sessions: PracticeSession[]): PracticeSession | null {
  return [...sessions].filter((s) => s.note).sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))[0] ?? null;
}

/** A section's tempo over time (oldest first), from sessions that recorded one. */
export function tempoHistory(sessions: PracticeSession[], sectionId: string): { at: string; bpm: number }[] {
  return sessions
    .filter((s) => s.section_id === sectionId && s.bpm)
    .sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at))
    .map((s) => ({ at: s.started_at, bpm: s.bpm! }));
}
