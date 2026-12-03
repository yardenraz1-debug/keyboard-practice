import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeEntities, songFromHtml, titleFromPage } from "../src/lib/songPage";

test("entities", () => {
  assert.equal(decodeEntities("a&nbsp;&nbsp;b &amp; &#1488; &#x5d1;"), "a  b & א ב");
});

test("a Tab4u-like page: chord rows in a table over lyric rows", () => {
  const html = `<html><head><title>אקורדים לשיר ערב טוב של יוסי - Tab4u</title></head><body>
  <nav>תפריט אקורדים לשירים</nav>
  <div id="songContentTPL"><table>
  <tr><td class="chords">Am&nbsp;&nbsp;&nbsp;G</td></tr><tr><td class="song">ערב טוב</td></tr>
  <tr><td class="chords">F&nbsp;&nbsp;&nbsp;&nbsp;E</td></tr><tr><td class="song">לכולם כאן</td></tr>
  <tr><td>&nbsp;</td></tr>
  <tr><td>פזמון:</td></tr>
  <tr><td class="chords">C&nbsp;&nbsp;&nbsp;&nbsp;G</td></tr><tr><td class="song">שלום עולם</td></tr>
  <tr><td class="song">שורה בלי אקורדים</td></tr>
  </table></div><footer>כל הזכויות שמורות</footer></body></html>`;
  const s = songFromHtml(html)!;
  assert.equal(s.title, "ערב טוב");
  assert.equal(s.artist, "יוסי");
  assert.equal(s.content, "[Am]ערב [G]טוב\n[F]לכולם [E]כאן\n\nפזמון:\n[C]שלום [G]עולם\nשורה בלי אקורדים");
});

test("an Ultimate Guitar page (tab as JSON)", () => {
  const content = ["[Verse]", "[ch]C[/ch]       [ch]G[/ch]", "When I find myself"].join("\r\n");
  const data = { store: { page: { data: { tab: { song_name: "Let It Be", artist_name: "The Beatles" }, tab_view: { wiki_tab: { content } } } } } };
  const json = JSON.stringify(data).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const s = songFromHtml(`<div class="js-store" data-content="${json}"></div>`)!;
  assert.equal(s.title, "Let It Be");
  assert.equal(s.artist, "The Beatles");
  assert.equal(s.content, "[Verse]\n[C]When I [G]find myself");
});

test("no chords -> null; titles", () => {
  assert.equal(songFromHtml("<p>just text</p><p>more text</p>"), null);
  assert.deepEqual(titleFromPage("<title>Yesterday Chords by The Beatles @ Ultimate-Guitar.Com</title>"), { title: "Yesterday", artist: "The Beatles" });
});
