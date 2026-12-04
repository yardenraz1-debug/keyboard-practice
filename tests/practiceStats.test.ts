import { test } from "node:test";
import assert from "node:assert/strict";
import { clock, dayLabel, ideasForToday, lastDays, lastNote, minutesText, streak, tempoHistory, todaySeconds, type PlanPiece, type PracticeSession } from "../src/lib/practiceStats";

const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).toISOString();
let n = 0;
const ses = (day: number, seconds: number, extra: Partial<PracticeSession> = {}): PracticeSession => ({
  id: String(++n),
  started_at: at(day, 18),
  seconds,
  piece_id: null,
  section_id: null,
  song_id: null,
  title: null,
  bpm: null,
  note: null,
  ...extra,
});
const NOW = new Date(2026, 11, 10, 20, 0);

test("today, streak and the last week", () => {
  const list = [ses(10, 600), ses(10, 300), ses(9, 900), ses(8, 30), ses(7, 1200), ses(6, 600)];
  assert.equal(todaySeconds(list, NOW), 900);
  assert.equal(streak(list, NOW), 2); // the 8th had only 30 seconds
  // No practice yet today: yesterday's streak is still alive.
  assert.equal(streak([ses(9, 900), ses(8, 900)], NOW), 2);
  assert.equal(streak([ses(7, 900)], NOW), 0);
  const week = lastDays(list, 7, NOW);
  assert.equal(week.length, 7);
  assert.equal(week[6].seconds, 900);
  assert.equal(week[6].today, true);
  assert.equal(week[6].label, "ה׳"); // Thursday 10.12.2026
  assert.equal(week[0].seconds, 0);
});

test("durations in Hebrew", () => {
  assert.equal(clock(754), "12:34");
  assert.equal(clock(3754), "1:02:34");
  assert.equal(minutesText(1500), "25 דקות");
  assert.equal(minutesText(60), "דקה");
  assert.equal(minutesText(3900), "שעה ו-5 דקות");
  assert.equal(minutesText(7200), "שעתיים");
  assert.equal(minutesText(20), "פחות מדקה");
  assert.equal(dayLabel(at(10, 9), NOW), "היום");
  assert.equal(dayLabel(at(9, 9), NOW), "אתמול");
  assert.equal(dayLabel(at(7, 9), NOW), "לפני 3 ימים");
  assert.equal(dayLabel(at(1, 9), NOW), "1.12");
});

test("ideas for today", () => {
  const pieces: PlanPiece[] = [
    {
      id: "p1",
      title: "לאליזה",
      status: "learning",
      sections: [
        { id: "s1", name: "תיבות 1-8", status: "solid", target_bpm: 80, current_bpm: 80, position: 0 },
        { id: "s2", name: "תיבות 9-16", status: "almost", target_bpm: 80, current_bpm: 70, position: 1 },
        { id: "s3", name: "תיבות 17-24", status: "learning", target_bpm: null, current_bpm: null, position: 2 },
        { id: "s4", name: "תיבות 25-32", status: "new", target_bpm: null, current_bpm: null, position: 3 },
      ],
    },
    { id: "p2", title: "מינואט", status: "repertoire", sections: [] },
    { id: "p3", title: "ישן", status: "archived", sections: [{ id: "x", name: "a", status: "new", target_bpm: null, current_bpm: null, position: 0 }] },
  ];
  const sessions = [ses(10, 600, { section_id: "s3", piece_id: "p1" }), ses(2, 600, { piece_id: "p2" })];
  const ideas = ideasForToday(pieces, sessions, NOW);
  assert.equal(ideas.length, 3);
  assert.equal(ideas[0].target.id, "s2"); // almost done, not practiced yet
  assert.ok(ideas.some((i) => i.target.id === "p2" && /רפרטואר/.test(i.reason)));
  assert.ok(!ideas.some((i) => i.target.id === "s1" || i.target.id === "x")); // solid and archived are skipped
  assert.deepEqual(ideasForToday([], [], NOW), []);
});

test("last note and tempo history", () => {
  const list = [ses(8, 600, { note: "לאט ביד שמאל", section_id: "s2", bpm: 60 }), ses(9, 600, { section_id: "s2", bpm: 66 }), ses(5, 600, { note: "ישן" })];
  assert.equal(lastNote(list)?.note, "לאט ביד שמאל");
  assert.deepEqual(tempoHistory(list, "s2").map((x) => x.bpm), [60, 66]);
});
