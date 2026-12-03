// Pieces and sections. Every query is scoped to the signed-in person: a section is reached only
// through a piece she owns.
import "server-only";
import { db, must } from "./db";
import { AppError } from "./http";
import {
  PIECE_STATUSES,
  SECTION_STATUSES,
  cleanText,
  emptyCounts,
  parseBpm,
  type Piece,
  type PieceStatus,
  type PieceSummary,
  type PieceWithSections,
  type Section,
  type SectionStatus,
} from "../practice";

const PIECE_COLS = "id, title, composer, notes, status, created_at, updated_at";
const SECTION_COLS = "id, piece_id, name, position, status, target_bpm, current_bpm, notes";
const now = () => new Date().toISOString();

export async function listPieces(ownerId: string): Promise<PieceSummary[]> {
  const pieces = must(
    await db().from("pieces").select(PIECE_COLS).eq("owner_id", ownerId).order("updated_at", { ascending: false }),
  ) as Piece[];
  if (!pieces.length) return [];
  const secs = must(
    await db().from("sections").select("piece_id, status").in("piece_id", pieces.map((p) => p.id)),
  ) as { piece_id: string; status: SectionStatus }[];
  return pieces.map((p) => {
    const counts = emptyCounts();
    for (const s of secs) if (s.piece_id === p.id) counts[s.status]++;
    const total = SECTION_STATUSES.reduce((a, s) => a + counts[s], 0);
    return { ...p, counts, total, solid: counts.solid };
  });
}

async function ownPiece(ownerId: string, id: string): Promise<Piece> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError("היצירה לא נמצאה", 404);
  const p = must(await db().from("pieces").select(PIECE_COLS).eq("id", id).eq("owner_id", ownerId).maybeSingle()) as Piece | null;
  if (!p) throw new AppError("היצירה לא נמצאה", 404);
  return p;
}

async function touch(pieceId: string) {
  await db().from("pieces").update({ updated_at: now() }).eq("id", pieceId);
}

export async function getPiece(ownerId: string, id: string): Promise<PieceWithSections> {
  const p = await ownPiece(ownerId, id);
  const sections = must(
    await db().from("sections").select(SECTION_COLS).eq("piece_id", id).order("position").order("created_at"),
  ) as Section[];
  return { ...p, sections };
}

export async function createPiece(
  ownerId: string,
  input: { title?: unknown; composer?: unknown; notes?: unknown; sections?: unknown },
): Promise<PieceWithSections> {
  const title = cleanText(input.title, 120);
  if (!title) throw new AppError("צריך שם ליצירה");
  const piece = must(
    await db()
      .from("pieces")
      .insert({ owner_id: ownerId, title, composer: cleanText(input.composer, 120), notes: cleanText(input.notes, 2000) })
      .select(PIECE_COLS)
      .single(),
  ) as Piece;
  const names = Array.isArray(input.sections)
    ? input.sections.map((n) => cleanText(n, 80)).filter((n): n is string => !!n).slice(0, 100)
    : [];
  if (names.length) {
    must(await db().from("sections").insert(names.map((name, i) => ({ piece_id: piece.id, name, position: i }))));
  }
  return getPiece(ownerId, piece.id);
}

export async function updatePiece(
  ownerId: string,
  id: string,
  input: { title?: unknown; composer?: unknown; notes?: unknown; status?: unknown },
): Promise<PieceWithSections> {
  await ownPiece(ownerId, id);
  const patch: Record<string, unknown> = { updated_at: now() };
  if (input.title !== undefined) {
    const t = cleanText(input.title, 120);
    if (!t) throw new AppError("צריך שם ליצירה");
    patch.title = t;
  }
  if (input.composer !== undefined) patch.composer = cleanText(input.composer, 120);
  if (input.notes !== undefined) patch.notes = cleanText(input.notes, 2000);
  if (input.status !== undefined) {
    if (!PIECE_STATUSES.includes(input.status as PieceStatus)) throw new AppError("מצב לא תקין");
    patch.status = input.status;
  }
  must(await db().from("pieces").update(patch).eq("id", id).eq("owner_id", ownerId));
  return getPiece(ownerId, id);
}

export async function deletePiece(ownerId: string, id: string): Promise<void> {
  await ownPiece(ownerId, id);
  const { deletePieceScores } = await import("./scores");
  await deletePieceScores(ownerId, id);
  must(await db().from("pieces").delete().eq("id", id).eq("owner_id", ownerId));
}

/** Add sections at the end of a piece. */
export async function addSections(ownerId: string, pieceId: string, names: unknown): Promise<PieceWithSections> {
  await ownPiece(ownerId, pieceId);
  const list = (Array.isArray(names) ? names : [names])
    .map((n) => cleanText(n, 80))
    .filter((n): n is string => !!n)
    .slice(0, 100);
  if (!list.length) throw new AppError("צריך שם לקטע");
  const last = must(
    await db().from("sections").select("position").eq("piece_id", pieceId).order("position", { ascending: false }).limit(1),
  ) as { position: number }[];
  const start = (last[0]?.position ?? -1) + 1;
  must(await db().from("sections").insert(list.map((name, i) => ({ piece_id: pieceId, name, position: start + i }))));
  await touch(pieceId);
  return getPiece(ownerId, pieceId);
}

async function ownSection(ownerId: string, id: string): Promise<Section> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError("הקטע לא נמצא", 404);
  const s = must(await db().from("sections").select(SECTION_COLS).eq("id", id).maybeSingle()) as Section | null;
  if (!s) throw new AppError("הקטע לא נמצא", 404);
  await ownPiece(ownerId, s.piece_id);
  return s;
}

export async function updateSection(
  ownerId: string,
  id: string,
  input: { name?: unknown; status?: unknown; target_bpm?: unknown; current_bpm?: unknown; notes?: unknown },
): Promise<PieceWithSections> {
  const s = await ownSection(ownerId, id);
  const patch: Record<string, unknown> = { updated_at: now() };
  if (input.name !== undefined) {
    const n = cleanText(input.name, 80);
    if (!n) throw new AppError("צריך שם לקטע");
    patch.name = n;
  }
  if (input.status !== undefined) {
    if (!SECTION_STATUSES.includes(input.status as SectionStatus)) throw new AppError("מצב לא תקין");
    patch.status = input.status;
  }
  for (const key of ["target_bpm", "current_bpm"] as const) {
    if (input[key] === undefined) continue;
    const bpm = parseBpm(input[key]);
    if (bpm === undefined) throw new AppError("הטמפו צריך להיות מספר בין 20 ל-300");
    patch[key] = bpm;
  }
  if (input.notes !== undefined) patch.notes = cleanText(input.notes, 1000);
  must(await db().from("sections").update(patch).eq("id", id));
  await touch(s.piece_id);
  return getPiece(ownerId, s.piece_id);
}

export async function deleteSection(ownerId: string, id: string): Promise<PieceWithSections> {
  const s = await ownSection(ownerId, id);
  must(await db().from("sections").delete().eq("id", id));
  await touch(s.piece_id);
  return getPiece(ownerId, s.piece_id);
}

/** New order of a piece's sections (all their ids, in order). */
export async function reorderSections(ownerId: string, pieceId: string, ids: unknown): Promise<PieceWithSections> {
  const piece = await getPiece(ownerId, pieceId);
  const want = Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [];
  const have = new Set(piece.sections.map((s) => s.id));
  if (want.length !== have.size || !want.every((id) => have.has(id))) throw new AppError("הסדר לא תואם לקטעים");
  await Promise.all(want.map((id, i) => db().from("sections").update({ position: i }).eq("id", id).eq("piece_id", pieceId)));
  await touch(pieceId);
  return getPiece(ownerId, pieceId);
}
