// Find the chord sheet in a web page (Tab4u, Nagnu, Ultimate Guitar, most chord sites). No network here,
// so it can be unit-tested with saved HTML.

import { isChordLine, isSectionTitle, toChordPro } from "./chords";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rlm: "", lrm: "", ndash: "-", mdash: "-", hellip: "..." };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? (n === 160 ? " " : String.fromCodePoint(n)) : all;
    }
    return ENTITIES[e.toLowerCase()] ?? all;
  });
}

/**
 * Page HTML -> text lines, keeping the spaces that line chords up over the words. Spaces in the HTML
 * source are only layout (collapsed), except inside <pre>; &nbsp; is a real space.
 */
export function htmlToLines(html: string): string[] {
  const cleaned = html
    .replace(/<(script|style|noscript|svg|head|iframe|template)[\s\S]*?<\/\1>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  const parts = cleaned.split(/(<pre[^>]*>[\s\S]*?<\/pre>)/i);
  const body = parts
    .map((part) => {
      if (/^<pre/i.test(part)) return "\n" + part.replace(/<\/?pre[^>]*>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "") + "\n";
      return part
        .replace(/\s+/g, " ")
        .replace(/<br\s*\/?>/gi, "\n")
        // Block tags end a line; several in a row (</tr><tr>) are still one line break.
        .replace(/<\/?(p|div|tr|li|h[1-6]|table|tbody|section|article|header|footer|nav|aside|main|form|ul|ol|dl|dt|dd)\b[^>]*>/gi, "\u0001")
        .replace(/<\/td>[ \t]*<td[^>]*>/gi, " ")
        .replace(/<[^>]+>/g, "")
        .replace(/ ?\u0001[\u0001 ]*/g, "\n")
        .replace(/\n /g, "\n")
        .replace(/^ /, "");
    })
    .join("");
  return decodeEntities(body)
    .replace(/\r/g, "")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    .split("\n")
    .map((l) => l.replace(/\s+$/, ""));
}

/** The longest run of the page that looks like a chord sheet (chord lines with words between them). */
export function findChordBlock(lines: string[]): string[] | null {
  let best: [number, number, number] | null = null; // start, end, chord lines
  let start = -1;
  let last = -1;
  let count = 0;
  for (let i = 0; i < lines.length; i++) {
    if (!isChordLine(lines[i])) continue;
    // A gap of more than 6 lines without chords ends a block.
    if (start < 0 || i - last > 6) {
      if (start >= 0 && (!best || count > best[2])) best = [start, last, count];
      start = i;
      count = 0;
    }
    last = i;
    count++;
  }
  if (start >= 0 && (!best || count > best[2])) best = [start, last, count];
  if (!best || best[2] < 2) return null;
  let [a, b] = best;
  // Take a section title just before the first chords, and the words under the last chord line,
  // and lyric lines that follow (the last part of a song often has words without new chords).
  if (a > 0 && isSectionTitle(lines[a - 1])) a--;
  // Words without chords after the last chord line: up to the end of that verse, stopping at page text.
  const pageText = /זכויות|©|copyright|שתפו|שיתוף|הדפס|תגובות|הוסיפו|להורדה|share|print|comments|advertis|פרסומת|tab4u|ultimate guitar/i;
  let tail = 0;
  while (b + 1 < lines.length && tail < 8) {
    const l = lines[b + 1].trim();
    if (!l || l.length > 70 || pageText.test(l)) break;
    b++;
    tail++;
  }
  return lines.slice(a, b + 1);
}

/** Ultimate Guitar keeps the tab as JSON inside the page. */
function ultimateGuitar(html: string): { content: string; title?: string; artist?: string } | null {
  const store = html.match(/class="js-store"\s+data-content="([^"]+)"/);
  let data: unknown = null;
  if (store) {
    try {
      data = JSON.parse(decodeEntities(store[1]));
    } catch {
      /* not this layout */
    }
  }
  const find = (o: unknown, key: string): unknown => {
    if (!o || typeof o !== "object") return undefined;
    if (key in (o as Record<string, unknown>)) return (o as Record<string, unknown>)[key];
    for (const v of Object.values(o as Record<string, unknown>)) {
      const r = find(v, key);
      if (r !== undefined) return r;
    }
    return undefined;
  };
  if (data) {
    const wiki = find(data, "wiki_tab") as { content?: string } | undefined;
    const tab = find(data, "tab") as { song_name?: string; artist_name?: string } | undefined;
    if (wiki?.content) return { content: wiki.content, title: tab?.song_name, artist: tab?.artist_name };
  }
  // Other layout: the content string somewhere in the page's JSON.
  const m = html.match(/"wiki_tab"\s*:\s*\{\s*"content"\s*:\s*("(?:[^"\\]|\\.)*")/);
  if (m) {
    try {
      return { content: JSON.parse(m[1]) as string };
    } catch {
      /* give up */
    }
  }
  return null;
}

/** Song title and artist from the page title ("X - Y - אקורדים", "אקורדים לשיר X של Y", "X Chords by Y"). */
export function titleFromPage(html: string): { title?: string; artist?: string } {
  const og = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1];
  const raw = decodeEntities(og ?? html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  if (!raw) return {};
  let m = raw.match(/(?:אקורדים|מילים ואקורדים)\s+(?:לשיר|של השיר)\s+(.+?)\s+(?:של|-)\s+(.+?)(?:\s*[|\-–]\s*.*)?$/);
  if (m) return { title: m[1].trim(), artist: m[2].trim() };
  m = raw.match(/^(.+?)\s+(?:Chords|Tab|Tabs|Ukulele)\s+by\s+(.+?)(?:\s*[|@-].*)?$/i);
  if (m) return { title: m[1].trim(), artist: m[2].trim() };
  const parts = raw
    .split(/\s+[|\-–]\s+/)
    .map((p) => p.replace(/\b(אקורדים|מילים|לשיר|chords|tabs?|lyrics|tab4u|ultimate guitar|נגנו|nagnu)\b/gi, "").trim())
    .filter((p) => p && !/\.(com|co\.il)$/i.test(p));
  return { title: parts[0], artist: parts[1] };
}

/** The song in a page: ChordPro content plus title/artist when found. Null when there are no chords. */
export function songFromHtml(html: string): { content: string; title?: string; artist?: string } | null {
  const ug = ultimateGuitar(html);
  if (ug) {
    const content = toChordPro(ug.content);
    const fromTitle = titleFromPage(html);
    return { content, title: ug.title ?? fromTitle.title, artist: ug.artist ?? fromTitle.artist };
  }
  const block = findChordBlock(htmlToLines(html));
  if (!block) return null;
  return { content: toChordPro(block.join("\n")), ...titleFromPage(html) };
}
