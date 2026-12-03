import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY, autoSectionSize, libraryComposers, normalize, searchLibrary } from "../src/lib/library";

test("catalog shape", () => {
  assert.ok(LIBRARY.length > 200);
  for (const e of LIBRARY) {
    assert.match(e.url, /^https:\/\/raw\.githubusercontent\.com\//);
    assert.match(e.file, /\.(krn|mxl)$/);
    assert.ok(e.title && e.composer && e.license);
  }
  // Modern copyrighted pieces mislabeled as public domain are left out.
  assert.equal(LIBRARY.filter((e) => /mariage|clayderman|senneville/i.test(e.title + e.composer)).length, 0);
});

test("normalize", () => {
  assert.equal(normalize("Für Élise"), "fur elise");
  assert.equal(normalize("שׁוֹפֵּן"), "שופנ");
  assert.equal(normalize("ג'ופלין"), "גופלינ");
});

test("search in Hebrew and English", () => {
  const elise = searchLibrary("לאליזה");
  assert.ok(elise.length >= 2 && elise.every((e) => /elise/i.test(e.title)));
  assert.ok(searchLibrary("fur elise")[0].title.toLowerCase().includes("elise"));
  assert.ok(searchLibrary("Für Elise").length >= 2);
  const mozart = searchLibrary("מוצרט", { limit: 500 });
  assert.ok(mozart.length > 60 && mozart.every((e) => e.composerHe === "מוצרט"));
  assert.ok(searchLibrary("מארש טורקי").some((e) => /turca|turk/i.test(e.title + e.movement)));
  assert.ok(searchLibrary("ג'ופלין entertainer").some((e) => /entertainer/i.test(e.title)));
  assert.equal(searchLibrary("xyzzy").length, 0);
  assert.ok(searchLibrary("", { easyOnly: true }).every((e) => e.easy));
  assert.ok(searchLibrary("", { composer: "שופן" }).every((e) => e.composerHe === "שופן"));
  assert.equal(libraryComposers()[0].he, "מוצרט");
});

test("autoSectionSize", () => {
  assert.equal(autoSectionSize(16), 4);
  assert.equal(autoSectionSize(64), 8);
  assert.equal(autoSectionSize(200), 16);
});
