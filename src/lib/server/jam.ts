// Improvisation and singing on the server: her vocal range and settings per tune, and her recordings
// (stereo files: the band on the left, her voice on the right) in the private 'takes' bucket.
import "server-only";
import { db, must } from "./db";
import { AppError } from "./http";
import { tuneById } from "../jam/standards";

const BUCKET = "takes";
/** A take is uploaded through the app's server, which takes up to about 4.5 MB. */
export const MAX_TAKE = 4_400_000;

export interface TuneSettings {
  steps?: number;
  tempo?: number;
  feel?: string;
}
export interface JamProfile {
  vocal_low: number | null;
  vocal_high: number | null;
  tunes: Record<string, TuneSettings>;
}

export interface Take {
  id: string;
  tune_id: string;
  title: string;
  key: string | null;
  tempo: number | null;
  feel: string | null;
  seconds: number;
  offset_ms: number;
  band_level: number;
  voice_level: number;
  mime: string;
  size: number;
  stereo: boolean;
  created_at: string;
}

const COLS = "id, tune_id, title, key, tempo, feel, seconds, offset_ms, band_level, voice_level, mime, size, stereo, created_at";

const int = (v: unknown, lo: number, hi: number): number | null => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};
const num = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};

function checkId(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError("ההקלטה לא נמצאה", 404);
}

// ---------- profile ----------

export async function getProfile(userId: string): Promise<JamProfile> {
  const row = must(await db().from("jam_profiles").select("vocal_low, vocal_high, tunes").eq("user_id", userId).maybeSingle()) as JamProfile | null;
  return row ?? { vocal_low: null, vocal_high: null, tunes: {} };
}

function cleanTunes(v: unknown): Record<string, TuneSettings> {
  const out: Record<string, TuneSettings> = {};
  if (!v || typeof v !== "object") return out;
  for (const [id, s] of Object.entries(v as Record<string, unknown>)) {
    if (!tuneById(id) || !s || typeof s !== "object") continue;
    const o = s as Record<string, unknown>;
    const t: TuneSettings = {};
    const steps = int(o.steps, -11, 11);
    const tempo = int(o.tempo, 30, 320);
    if (steps) t.steps = steps;
    if (tempo) t.tempo = tempo;
    if (typeof o.feel === "string" && ["swing", "ballad", "bossa", "waltz"].includes(o.feel)) t.feel = o.feel;
    if (Object.keys(t).length) out[id] = t;
  }
  return out;
}

/** Update her range and/or settings of some tunes (merged into what's saved). */
export async function saveProfile(userId: string, body: Record<string, unknown>): Promise<JamProfile> {
  const cur = await getProfile(userId);
  const next: JamProfile = { ...cur };
  if ("vocal_low" in body || "vocal_high" in body) {
    const lo = body.vocal_low === null ? null : int(body.vocal_low, 24, 96);
    const hi = body.vocal_high === null ? null : int(body.vocal_high, 24, 96);
    if (lo !== null && hi !== null && hi - lo < 5) throw new AppError("הטווח קטן מדי (לפחות 5 חצאי טון)");
    next.vocal_low = lo;
    next.vocal_high = hi;
  }
  if (body.tunes && typeof body.tunes === "object") {
    const merged = { ...cur.tunes };
    for (const [id, s] of Object.entries(body.tunes as Record<string, unknown>)) {
      const c = cleanTunes({ [id]: s })[id];
      if (c) merged[id] = c;
      else if (tuneById(id)) delete merged[id];
    }
    next.tunes = merged;
  }
  must(await db().from("jam_profiles").upsert({ user_id: userId, ...next, updated_at: new Date().toISOString() }, { onConflict: "user_id" }).select("user_id"));
  return next;
}

// ---------- takes ----------

export async function listTakes(ownerId: string, tuneId?: string): Promise<Take[]> {
  let q = db().from("jam_takes").select(COLS).eq("owner_id", ownerId).order("created_at", { ascending: false }).limit(200);
  if (tuneId) q = q.eq("tune_id", tuneId);
  return must(await q) as Take[];
}

async function getTake(ownerId: string, id: string): Promise<Take & { path: string }> {
  checkId(id);
  const row = must(await db().from("jam_takes").select(COLS + ", path").eq("id", id).eq("owner_id", ownerId).maybeSingle()) as (Take & { path: string }) | null;
  if (!row) throw new AppError("ההקלטה לא נמצאה", 404);
  return row;
}

export interface NewTake {
  data: Buffer;
  mime: string;
  meta: Record<string, unknown>;
}

const MIMES = ["audio/mp4", "audio/webm", "audio/ogg", "audio/aac", "audio/mpeg", "audio/wav"];

export async function saveTake(ownerId: string, input: NewTake): Promise<Take> {
  if (!input.data.length) throw new AppError("ההקלטה ריקה");
  if (input.data.length > MAX_TAKE) throw new AppError("ההקלטה ארוכה מדי לשמירה");
  const mime = input.mime.split(";")[0].trim().toLowerCase();
  if (!MIMES.includes(mime)) throw new AppError("סוג קובץ לא נתמך");
  const m = input.meta;
  const tune = typeof m.tune_id === "string" ? tuneById(m.tune_id) : undefined;
  if (!tune) throw new AppError("שיר לא מוכר");
  const id = crypto.randomUUID();
  const ext = mime === "audio/mp4" || mime === "audio/aac" ? "m4a" : mime.split("/")[1];
  const path = `${ownerId}/${id}.${ext}`;
  const up = await db().storage.from(BUCKET).upload(path, input.data, { contentType: mime, upsert: false });
  if (up.error) throw new Error(`storage: ${up.error.message}`);
  const row = {
    id,
    owner_id: ownerId,
    tune_id: tune.id,
    title: (typeof m.title === "string" && m.title.trim().slice(0, 120)) || tune.title,
    key: typeof m.key === "string" ? m.key.slice(0, 8) : null,
    tempo: int(m.tempo, 20, 400),
    feel: typeof m.feel === "string" ? m.feel.slice(0, 12) : null,
    seconds: num(m.seconds, 0, 3600, 0),
    offset_ms: int(m.offset_ms, -1000, 1000) ?? 0,
    band_level: 1,
    voice_level: 1,
    mime,
    path,
    size: input.data.length,
    stereo: m.stereo !== false,
  };
  try {
    return must(await db().from("jam_takes").insert(row).select(COLS).single()) as Take;
  } catch (e) {
    await db().storage.from(BUCKET).remove([path]);
    throw e;
  }
}

export async function takeFile(ownerId: string, id: string): Promise<{ data: ArrayBuffer; mime: string }> {
  const row = await getTake(ownerId, id);
  const { data, error } = await db().storage.from(BUCKET).download(row.path);
  if (error || !data) throw new AppError("ההקלטה לא נמצאה באחסון", 404);
  return { data: await data.arrayBuffer(), mime: row.mime };
}

export async function updateTake(ownerId: string, id: string, body: Record<string, unknown>): Promise<Take> {
  await getTake(ownerId, id);
  const patch: Record<string, unknown> = {};
  if (typeof body.title === "string" && body.title.trim()) patch.title = body.title.trim().slice(0, 120);
  if (body.offset_ms !== undefined) patch.offset_ms = int(body.offset_ms, -1000, 1000) ?? 0;
  if (body.band_level !== undefined) patch.band_level = num(body.band_level, 0, 2, 1);
  if (body.voice_level !== undefined) patch.voice_level = num(body.voice_level, 0, 3, 1);
  if (!Object.keys(patch).length) throw new AppError("אין מה לעדכן");
  return must(await db().from("jam_takes").update(patch).eq("id", id).eq("owner_id", ownerId).select(COLS).single()) as Take;
}

export async function deleteTake(ownerId: string, id: string): Promise<void> {
  const row = await getTake(ownerId, id);
  await db().storage.from(BUCKET).remove([row.path]);
  must(await db().from("jam_takes").delete().eq("id", id).eq("owner_id", ownerId));
}
