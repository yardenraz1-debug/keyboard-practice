// Songs (chords over lyrics): each person's own, imported from a link or pasted text.
import "server-only";
import { db, must } from "./db";
import { FetchError, fetchPage } from "./fetchPage";
import { AppError } from "./http";
import { chordsUsed, toChordPro } from "../chords";
import { songFromHtml } from "../songPage";

export interface SongSettings {
  transpose?: number;
  simple?: boolean;
  fontSize?: number;
  bpm?: number;
  beats?: number;
  scrollSpeed?: number;
}
export interface Song {
  id: string;
  title: string;
  artist: string | null;
  content: string;
  source_url: string | null;
  settings: SongSettings;
  created_at: string;
  updated_at: string;
}
export type SongListItem = Omit<Song, "content" | "settings"> & { chords: string[] };

const COLS = "id, title, artist, content, source_url, settings, created_at, updated_at";
const MAX_CONTENT = 30000;

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) || null : null);

function checkId(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError("השיר לא נמצא", 404);
}

export async function listSongs(ownerId: string): Promise<SongListItem[]> {
  const rows = must(await db().from("songs").select(COLS).eq("owner_id", ownerId).order("updated_at", { ascending: false })) as Song[];
  return rows.map(({ content, settings: _settings, ...r }) => ({ ...r, chords: chordsUsed(content).slice(0, 8) }));
}

export async function getSong(ownerId: string, id: string): Promise<Song> {
  checkId(id);
  const row = must(await db().from("songs").select(COLS).eq("id", id).eq("owner_id", ownerId).maybeSingle()) as Song | null;
  if (!row) throw new AppError("השיר לא נמצא", 404);
  return row;
}

/** New song from pasted text, or from a link (the chord sheet is found in the page). */
export async function createSong(ownerId: string, input: { url?: unknown; text?: unknown; title?: unknown; artist?: unknown }): Promise<Song> {
  let content: string;
  let title = clean(input.title, 120);
  let artist = clean(input.artist, 120);
  let sourceUrl: string | null = null;

  if (typeof input.url === "string" && input.url.trim()) {
    sourceUrl = input.url.trim().slice(0, 1000);
    const existing = must(await db().from("songs").select(COLS).eq("owner_id", ownerId).eq("source_url", sourceUrl).limit(1)) as Song[];
    if (existing.length) return existing[0];
    let html: string;
    try {
      html = (await fetchPage(sourceUrl)).html;
    } catch (e) {
      const msg = e instanceof FetchError ? e.message : "לא הצלחתי לפתוח את הדף";
      throw new AppError(`${msg}. אפשר להעתיק את המילים והאקורדים מהאתר ולהדביק כאן.`);
    }
    const found = songFromHtml(html);
    if (!found) throw new AppError("לא מצאתי אקורדים בדף הזה. אפשר להעתיק את המילים והאקורדים מהאתר ולהדביק כאן.");
    content = found.content;
    title = title ?? clean(found.title, 120);
    artist = artist ?? clean(found.artist, 120);
  } else if (typeof input.text === "string" && input.text.trim()) {
    let text = input.text.slice(0, MAX_CONTENT).replace(/^\s+/, "");
    if (!title) {
      // A short first line with no chords, followed by the chords: that's the song's name.
      const [first, ...rest] = text.split("\n");
      const firstPro = toChordPro(first);
      if (first.trim().length <= 60 && !/\[/.test(firstPro) && rest.length && chordsUsed(toChordPro(rest.join("\n"))).length) {
        title = clean(first, 120);
        text = rest.join("\n");
      }
    }
    content = toChordPro(text);
  } else throw new AppError("צריך קישור או טקסט של השיר");

  if (!chordsUsed(content).length) throw new AppError("לא מצאתי אקורדים בטקסט. אקורדים צריכים להיות בשורה משלהם מעל המילים, או בסוגריים מרובעים כמו [Am].");
  const row = must(
    await db()
      .from("songs")
      .insert({ owner_id: ownerId, title: title ?? "שיר חדש", artist, content: content.slice(0, MAX_CONTENT), source_url: sourceUrl })
      .select(COLS)
      .single(),
  ) as Song;
  return row;
}

export async function updateSong(ownerId: string, id: string, input: { title?: unknown; artist?: unknown; content?: unknown; settings?: unknown }): Promise<Song> {
  const song = await getSong(ownerId, id);
  const patch: Record<string, unknown> = {};
  if (input.title !== undefined) patch.title = clean(input.title, 120) ?? song.title;
  if (input.artist !== undefined) patch.artist = clean(input.artist, 120);
  if (typeof input.content === "string") {
    const c = toChordPro(input.content.slice(0, MAX_CONTENT));
    if (!c.trim()) throw new AppError("השיר ריק");
    patch.content = c;
  }
  if (input.settings && typeof input.settings === "object") {
    const s = input.settings as Record<string, unknown>;
    const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : undefined);
    const next: SongSettings = { ...song.settings };
    if ("transpose" in s) next.transpose = num(s.transpose, -11, 11) ?? 0;
    if ("simple" in s) next.simple = !!s.simple;
    if ("fontSize" in s) next.fontSize = num(s.fontSize, 12, 40);
    if ("bpm" in s) next.bpm = num(s.bpm, 30, 240);
    if ("beats" in s) next.beats = num(s.beats, 1, 16);
    if ("scrollSpeed" in s) next.scrollSpeed = num(s.scrollSpeed, 1, 10);
    patch.settings = next;
  }
  if (Object.keys(patch).length) {
    patch.updated_at = new Date().toISOString();
    must(await db().from("songs").update(patch).eq("id", id).eq("owner_id", ownerId));
  }
  return getSong(ownerId, id);
}

export async function deleteSong(ownerId: string, id: string): Promise<void> {
  await getSong(ownerId, id);
  must(await db().from("songs").delete().eq("id", id).eq("owner_id", ownerId));
}
