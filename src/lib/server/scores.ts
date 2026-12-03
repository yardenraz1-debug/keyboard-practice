// Score files: saved in the private "scores" bucket, one row each, always scoped to their owner.
import "server-only";
import { randomUUID } from "node:crypto";
import { db, must } from "./db";
import { AppError } from "./http";
import { createPiece } from "./pieces";
import { formatOf, titleFromFileName, titleFromText, type ScoreFormat } from "../score/model";

export const BUCKET_SCORES = "scores";
export const MAX_SCORE = 4 * 1024 * 1024; // Vercel's request limit is ~4.5 MB

export interface ScoreRow {
  id: string;
  piece_id: string | null;
  title: string;
  composer: string | null;
  format: ScoreFormat;
  bytes: number | null;
  source: string;
  source_url: string | null;
  created_at: string;
}
const COLS = "id, piece_id, title, composer, format, bytes, source, source_url, created_at";

const uuid = (id: string, what: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError(`${what} לא נמצא/ה`, 404);
};

export async function listScores(ownerId: string, pieceId?: string): Promise<ScoreRow[]> {
  let q = db().from("scores").select(COLS).eq("owner_id", ownerId).order("created_at", { ascending: false });
  if (pieceId) {
    uuid(pieceId, "היצירה");
    q = q.eq("piece_id", pieceId);
  }
  return must(await q) as ScoreRow[];
}

export async function getScore(ownerId: string, id: string): Promise<ScoreRow & { path: string }> {
  uuid(id, "קובץ התווים");
  const row = must(await db().from("scores").select(COLS + ", path").eq("id", id).eq("owner_id", ownerId).maybeSingle()) as
    | (ScoreRow & { path: string })
    | null;
  if (!row) throw new AppError("קובץ התווים לא נמצא", 404);
  return row;
}

export async function scoreFile(ownerId: string, id: string): Promise<{ data: ArrayBuffer; row: ScoreRow }> {
  const row = await getScore(ownerId, id);
  const { data, error } = await db().storage.from(BUCKET_SCORES).download(row.path);
  if (error || !data) throw new AppError("הקובץ לא נמצא באחסון", 404);
  return { data: await data.arrayBuffer(), row };
}

/** Light check that the bytes look like the format the name says. */
function looksRight(format: ScoreFormat, data: Buffer): boolean {
  const head = data.subarray(0, 4096).toString("utf8");
  switch (format) {
    case "midi":
      return data.subarray(0, 4).toString("latin1") === "MThd";
    case "mxl":
      return data[0] === 0x50 && data[1] === 0x4b; // zip
    case "musicxml":
      return /<score-(partwise|timewise)/.test(data.subarray(0, 20000).toString("utf8"));
    case "mei":
      return /<mei[\s>]/.test(data.subarray(0, 20000).toString("utf8"));
    case "krn":
      return /\*\*kern/.test(data.subarray(0, 50000).toString("utf8"));
    case "abc":
      return /^X:\s*\d+/m.test(head) || /^K:/m.test(head);
  }
}

/**
 * Save an uploaded score. With pieceId it is added to that piece; otherwise a new piece is made
 * with the score's title, so it shows up in "my pieces".
 */
export async function saveScore(
  ownerId: string,
  input: { fileName: string; data: Buffer; pieceId?: string | null; source?: string; sourceUrl?: string | null; title?: string; composer?: string },
): Promise<ScoreRow> {
  const format = formatOf(input.fileName);
  if (!format) throw new AppError("סוג הקובץ לא נתמך. אפשר: MusicXML (.musicxml, .xml, .mxl), MIDI (.mid), MEI, Humdrum (.krn), ABC");
  if (!input.data.length) throw new AppError("הקובץ ריק");
  if (input.data.length > MAX_SCORE) throw new AppError("הקובץ גדול מדי (עד 4 MB)");
  if (!looksRight(format, input.data)) throw new AppError("הקובץ לא נראה כמו קובץ תווים תקין");

  const inside = format === "midi" || format === "mxl" ? {} : titleFromText(input.data.toString("utf8"), format);
  const title = (input.title || inside.title || titleFromFileName(input.fileName)).slice(0, 120);
  const composer = (input.composer || inside.composer || "").slice(0, 120) || null;

  // Check the table first, so a missing table leaves no empty piece or orphan file behind.
  must(await db().from("scores").select("id").limit(1));

  let pieceId = input.pieceId || null;
  if (pieceId) {
    uuid(pieceId, "היצירה");
    const own = must(await db().from("pieces").select("id").eq("id", pieceId).eq("owner_id", ownerId).maybeSingle());
    if (!own) throw new AppError("היצירה לא נמצאה", 404);
  } else {
    pieceId = (await createPiece(ownerId, { title, composer })).id;
  }

  const path = `${ownerId}/${randomUUID()}.${format}`;
  const up = await db().storage.from(BUCKET_SCORES).upload(path, input.data, { contentType: "application/octet-stream", upsert: false });
  if (up.error) throw new Error(`storage: ${up.error.message}`);
  const row = must(
    await db()
      .from("scores")
      .insert({ owner_id: ownerId, piece_id: pieceId, title, composer, format, path, bytes: input.data.length, source: input.source ?? "upload", source_url: input.sourceUrl ?? null })
      .select(COLS)
      .single(),
  ) as ScoreRow;
  await db().from("pieces").update({ updated_at: new Date().toISOString() }).eq("id", pieceId);
  return row;
}

export async function deleteScore(ownerId: string, id: string): Promise<void> {
  const row = await getScore(ownerId, id);
  await db().storage.from(BUCKET_SCORES).remove([row.path]);
  must(await db().from("scores").delete().eq("id", id).eq("owner_id", ownerId));
}

/** Files of a piece, removed from storage before the piece is deleted (rows would only lose their link). */
export async function deletePieceScores(ownerId: string, pieceId: string): Promise<void> {
  const res = await db().from("scores").select("id, path").eq("owner_id", ownerId).eq("piece_id", pieceId);
  // Before phase 3's table exists there are no files to remove: deleting the piece still works.
  if (res.error && (res.error.code === "PGRST205" || res.error.code === "42P01")) return;
  const rows = must(res) as { id: string; path: string }[];
  if (!rows.length) return;
  await db().storage.from(BUCKET_SCORES).remove(rows.map((r) => r.path));
  must(await db().from("scores").delete().in("id", rows.map((r) => r.id)));
}
