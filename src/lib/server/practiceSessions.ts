// Practice sessions (the practice timer) and the daily goal. Every query is scoped to the signed-in person.
import "server-only";
import { db, must } from "./db";
import { AppError } from "./http";
import { SECTION_STATUSES, cleanText, parseBpm, type SectionStatus } from "../practice";
import { GOAL_MAX, GOAL_MIN, type PlanPiece, type PlanSong, type PracticeSession } from "../practiceStats";

const COLS = "id, started_at, seconds, piece_id, section_id, song_id, title, bpm, note";
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

export async function listSessions(ownerId: string, opts: { days?: number; sectionId?: string } = {}): Promise<PracticeSession[]> {
  let q = db().from("practice_sessions").select(COLS).eq("owner_id", ownerId);
  if (opts.sectionId) {
    if (!isId(opts.sectionId)) return [];
    q = q.eq("section_id", opts.sectionId);
  } else q = q.gte("started_at", new Date(Date.now() - (opts.days ?? 120) * 86400000).toISOString());
  return must(await q.order("started_at", { ascending: false }).limit(1000)) as PracticeSession[];
}

/** Her pieces (not archived) with their sections, and her songs: what she can pick to practice. */
export async function practiceItems(ownerId: string): Promise<{ pieces: PlanPiece[]; songs: PlanSong[] }> {
  const songsQuery = db().from("songs").select("id, title, artist").eq("owner_id", ownerId).order("updated_at", { ascending: false });
  const pieces = must(await db().from("pieces").select("id, title, status").eq("owner_id", ownerId).neq("status", "archived").order("updated_at", { ascending: false })) as Omit<PlanPiece, "sections">[];
  const sections = pieces.length
    ? (must(
        await db()
          .from("sections")
          .select("id, piece_id, name, status, target_bpm, current_bpm, position")
          .in(
            "piece_id",
            pieces.map((p) => p.id),
          )
          .order("position"),
      ) as (PlanPiece["sections"][number] & { piece_id: string })[])
    : [];
  const songs = must(await songsQuery) as PlanSong[];
  return { pieces: pieces.map((p) => ({ ...p, sections: sections.filter((s) => s.piece_id === p.id) })), songs };
}

export async function getGoal(ownerId: string): Promise<number> {
  const row = must(await db().from("users").select("goal_minutes").eq("id", ownerId).maybeSingle()) as { goal_minutes: number } | null;
  return row?.goal_minutes ?? 15;
}

export async function setGoal(ownerId: string, minutes: unknown): Promise<number> {
  const m = Math.round(Number(minutes));
  if (!(m >= GOAL_MIN && m <= GOAL_MAX)) throw new AppError(`יעד יומי בין ${GOAL_MIN} ל-${GOAL_MAX} דקות`);
  must(await db().from("users").update({ goal_minutes: m }).eq("id", ownerId));
  return m;
}

/**
 * Save a finished session. With a section: the tempo she reached becomes the section's current tempo,
 * and a new status can be set at the same time.
 */
export async function createSession(
  ownerId: string,
  input: { seconds?: unknown; startedAt?: unknown; pieceId?: unknown; sectionId?: unknown; songId?: unknown; title?: unknown; bpm?: unknown; note?: unknown; status?: unknown },
): Promise<PracticeSession> {
  const seconds = Math.round(Number(input.seconds));
  if (!(seconds >= 1 && seconds <= 43200)) throw new AppError("משך התרגול לא תקין");
  let started = typeof input.startedAt === "string" ? new Date(input.startedAt) : new Date(Date.now() - seconds * 1000);
  if (Number.isNaN(started.getTime()) || started.getTime() > Date.now() + 60000) started = new Date(Date.now() - seconds * 1000);
  const bpm = parseBpm(input.bpm);
  if (bpm === undefined) throw new AppError("טמפו בין 20 ל-300");

  let pieceId: string | null = null;
  let sectionId: string | null = null;
  let songId: string | null = null;
  let title = cleanText(input.title, 160);

  if (isId(input.sectionId)) {
    const s = must(await db().from("sections").select("id, name, piece_id").eq("id", input.sectionId).maybeSingle()) as { id: string; name: string; piece_id: string } | null;
    const piece = s ? (must(await db().from("pieces").select("id, title").eq("id", s.piece_id).eq("owner_id", ownerId).maybeSingle()) as { id: string; title: string } | null) : null;
    if (!s || !piece) throw new AppError("הקטע לא נמצא", 404);
    sectionId = s.id;
    pieceId = s.piece_id;
    title = `${piece.title} · ${s.name}`;
  } else if (isId(input.pieceId)) {
    const p = must(await db().from("pieces").select("id, title").eq("id", input.pieceId).eq("owner_id", ownerId).maybeSingle()) as { id: string; title: string } | null;
    if (!p) throw new AppError("היצירה לא נמצאה", 404);
    pieceId = p.id;
    title = p.title;
  } else if (isId(input.songId)) {
    const s = must(await db().from("songs").select("id, title").eq("id", input.songId).eq("owner_id", ownerId).maybeSingle()) as { id: string; title: string } | null;
    if (!s) throw new AppError("השיר לא נמצא", 404);
    songId = s.id;
    title = s.title;
  }

  const row = must(
    await db()
      .from("practice_sessions")
      .insert({ owner_id: ownerId, started_at: started.toISOString(), seconds, piece_id: pieceId, section_id: sectionId, song_id: songId, title, bpm, note: cleanText(input.note, 500) })
      .select(COLS)
      .single(),
  ) as PracticeSession;

  if (sectionId) {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (bpm) patch.current_bpm = bpm;
    if (typeof input.status === "string" && (SECTION_STATUSES as readonly string[]).includes(input.status)) patch.status = input.status as SectionStatus;
    if (Object.keys(patch).length > 1) must(await db().from("sections").update(patch).eq("id", sectionId));
  }
  if (pieceId) await db().from("pieces").update({ updated_at: new Date().toISOString() }).eq("id", pieceId);
  return row;
}

export async function deleteSession(ownerId: string, id: string): Promise<void> {
  if (!isId(id)) throw new AppError("לא נמצא", 404);
  must(await db().from("practice_sessions").delete().eq("id", id).eq("owner_id", ownerId));
}
