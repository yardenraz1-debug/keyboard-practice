import { test } from "node:test";
import assert from "node:assert/strict";
import { barSections, emptyCounts, linesToNames, parseBpm, progress } from "../src/lib/practice";

test("barSections splits evenly and keeps the remainder", () => {
  assert.deepEqual(barSections(32, 8), ["תיבות 1-8", "תיבות 9-16", "תיבות 17-24", "תיבות 25-32"]);
  assert.deepEqual(barSections(10, 4), ["תיבות 1-4", "תיבות 5-8", "תיבות 9-10"]);
  assert.deepEqual(barSections(9, 4), ["תיבות 1-4", "תיבות 5-8", "תיבה 9"]);
  assert.deepEqual(barSections(0, 8), []);
  assert.deepEqual(barSections(8, 0), []);
  assert.equal(barSections(2000, 1).length, 100); // capped
});

test("linesToNames drops empty lines and squeezes spaces", () => {
  assert.deepEqual(linesToNames("פתיחה\n\n  בית   ראשון \r\nפזמון\n"), ["פתיחה", "בית ראשון", "פזמון"]);
});

test("parseBpm", () => {
  assert.equal(parseBpm(""), null);
  assert.equal(parseBpm(null), null);
  assert.equal(parseBpm("80"), 80);
  assert.equal(parseBpm(92.6), 93);
  assert.equal(parseBpm("10"), undefined);
  assert.equal(parseBpm("400"), undefined);
  assert.equal(parseBpm("abc"), undefined);
});

test("progress weights statuses", () => {
  const c = emptyCounts();
  assert.equal(progress(c), 0);
  c.solid = 2;
  c.new = 2;
  assert.equal(progress(c), 0.5);
});
