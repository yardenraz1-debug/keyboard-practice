// Songs -> piano sheet. The phone finds the song's beats, uploads the file straight to storage (the
// private "audio" bucket: songs are bigger than a Vercel request allows), and MVSEP downloads it from a
// signed link, pulls out the piano and writes its notes (Transkun). When MVSEP is done it calls our
// webhook (or the phone's polling notices), and the notes + beats become a MusicXML score in her pieces.
import "server-only";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { Midi } from "@tonejs/midi";
import { db, must } from "./db";
import { AppError } from "./http";
import { createTranscription, deleteJob, getJob, mvsepEnabled, MvsepError, type MvsepJob } from "./mvsep";
import { saveScore } from "./scores";
import { notesToSheet } from "../score/transcribe";

const BUCKET = "audio";
export const MAX_SONG = 40 * 1024 * 1024;
const TYPES: Record<string, string> = { mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", mp4: "audio/mp4", wav: "audio/wav", flac: "audio/flac", ogg: "audio/ogg", opus: "audio/ogg" };

type Status = "uploading" | "queued" | "saving" | "done" | "error";
interface Row {
  id: string;
  owner_id: string;
  title: string | null;
  file_name: string | null;
  status: Status;
  options: { pianoOnly?: boolean; beatsPerBar?: number; ext?: string };
  beats: { times?: number[]; accents?: number[]; duration?: number } | null;
  hash: string | null;
  secret: string;
  progress: { state?: string; order?: number; queue?: number; bpm?: number; measures?: number; notes?: number } | null;
  error: string | null;
  score_id: string | null;
  checked_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AudioScanView {
  id: string;
  title: string | null;
  status: Status;
  error: string | null;
  progress: Row["progress"];
  scoreId: string | null;
  createdAt: string;
}

function view(r: Row): AudioScanView {
  return { id: r.id, title: r.title, status: r.status, error: r.status === "error" && r.error ? r.error.split(" || ")[0] : null, progress: r.progress, scoreId: r.score_id, createdAt: r.created_at };
}

const path = (r: Pick<Row, "owner_id" | "id" | "options">) => `${r.owner_id}/${r.id}/song.${r.options.ext ?? "mp3"}`;

async function own(ownerId: string, id: string): Promise<Row> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError("השיר לא נמצא", 404);
  const row = must(await db().from("audio_scans").select("*").eq("id", id).eq("owner_id", ownerId).maybeSingle()) as Row | null;
  if (!row) throw new AppError("השיר לא נמצא", 404);
  return row;
}

async function update(id: string, patch: Partial<Row>, onlyIf?: Status): Promise<Row | null> {
  let q = db().from("audio_scans").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
  if (onlyIf) q = q.eq("status", onlyIf);
  const rows = must(await q.select("*")) as Row[];
  return rows[0] ?? null;
}

/** A new song: the row, and a link the phone uploads the file to. */
export async function createAudioScan(ownerId: string, input: Record<string, unknown>): Promise<{ scan: AudioScanView; upload: { url: string; contentType: string } }> {
  if (!mvsepEnabled()) throw new AppError("תווים משיר עוד לא מוגדרים: חסר MVSEP_API_TOKEN ב-Vercel");
  const fileName = typeof input.fileName === "string" ? input.fileName.slice(0, 200) : "";
  const ext = (fileName.match(/\.([a-z0-9]+)$/i)?.[1] ?? "").toLowerCase();
  if (!TYPES[ext]) throw new AppError("צריך קובץ שמע: MP3, M4A, WAV, FLAC או OGG");
  const size = typeof input.size === "number" ? input.size : 0;
  if (size > MAX_SONG) throw new AppError("הקובץ גדול מדי (עד 40MB)");
  const busy = must(
    await db().from("audio_scans").select("id").eq("owner_id", ownerId).in("status", ["queued", "saving"]).gte("created_at", new Date(Date.now() - 6 * 3600_000).toISOString()).limit(1),
  ) as { id: string }[];
  if (busy.length) throw new AppError("שיר אחר עוד בעבודה. אפשר להתחיל את הבא כשהוא יסתיים.", 409);
  const title =
    (typeof input.title === "string" ? input.title : "").replace(/\s+/g, " ").trim().slice(0, 120) ||
    fileName.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim().slice(0, 120) ||
    "שיר";
  const options = { pianoOnly: input.pianoOnly === true, beatsPerBar: input.beatsPerBar === 3 ? 3 : 4, ext };
  const row = must(
    await db().from("audio_scans").insert({ owner_id: ownerId, title, file_name: fileName, options, secret: randomBytes(16).toString("hex") }).select("*").single(),
  ) as Row;
  const signed = await db().storage.from(BUCKET).createSignedUploadUrl(path(row), { upsert: true });
  if (signed.error || !signed.data) throw new Error(`storage: ${signed.error?.message ?? "no upload url"}`);
  return { scan: view(row), upload: { url: signed.data.signedUrl, contentType: TYPES[ext] } };
}

const numbers = (x: unknown, max: number) => (Array.isArray(x) ? x.slice(0, max).map(Number).filter((n) => Number.isFinite(n)) : []);

/** The file is up: hand the song to MVSEP, with the beats the phone found. */
export async function startAudioScan(ownerId: string, id: string, input: Record<string, unknown>, origin: string | null): Promise<AudioScanView> {
  const row = await own(ownerId, id);
  if (row.status !== "uploading") return view(row);
  const times = numbers(input.beats, 6000).map((t) => Math.round(t * 1000) / 1000);
  const ok = times.every((t, i) => t >= 0 && (i === 0 || t > times[i - 1]));
  const beats = {
    times: ok ? times : [],
    accents: ok ? numbers(input.accents, 6000).slice(0, times.length).map((a) => Math.max(0, Math.min(1, a))) : [],
    duration: typeof input.duration === "number" && input.duration > 0 ? Math.round(input.duration) : undefined,
  };
  const link = await db().storage.from(BUCKET).createSignedUrl(path(row), 24 * 3600);
  if (link.error || !link.data) throw new AppError("הקובץ לא הועלה עד הסוף. אפשר לנסות שוב.");
  // MVSEP can call us back when it's done, if this server is reachable from the internet.
  const webhookUrl = origin && /^https:\/\//.test(origin) && !/localhost|127\.0\.0\.1/.test(origin) ? `${origin}/api/audio/hook?id=${row.id}&k=${row.secret}` : undefined;
  try {
    const hash = await createTranscription({ url: link.data.signedUrl, pianoOnly: !!row.options.pianoOnly, webhookUrl });
    const next = await update(row.id, { status: "queued", hash, beats, checked_at: new Date().toISOString(), progress: { state: "waiting" } }, "uploading");
    return view(next ?? (await own(ownerId, id)));
  } catch (e) {
    const message = e instanceof MvsepError ? e.message : "לא הצלחתי לשלוח את השיר ל-MVSEP";
    await update(row.id, { status: "error", error: `${message} || ${e instanceof MvsepError ? e.detail : (e as Error).message}` });
    await db().storage.from(BUCKET).remove([path(row)]);
    throw new AppError(message);
  }
}

/** Ask MVSEP where the job is; a finished job becomes a score. */
async function check(row: Row): Promise<Row> {
  if (!row.hash) return row;
  let job: MvsepJob;
  try {
    job = await getJob(row.hash);
  } catch (e) {
    if (e instanceof MvsepError && e.kind === "bad-token") return (await update(row.id, { status: "error", error: e.message }, "queued")) ?? row;
    return row; // a passing network problem: the next check tries again
  }
  if (job.status === "done") return finish(row, job);
  if (job.status === "failed" || job.status === "not_found") {
    const error = job.status === "failed" ? `MVSEP לא הצליח לעבד את השיר${job.message ? `: ${job.message}` : ""}` : "MVSEP לא מצא את העבודה (אולי נמחקה). אפשר לנסות שוב.";
    await db().storage.from(BUCKET).remove([path(row)]);
    return (await update(row.id, { status: "error", error }, "queued")) ?? row;
  }
  return (await update(row.id, { checked_at: new Date().toISOString(), progress: { state: job.status, order: job.order, queue: job.queue } }, "queued")) ?? row;
}

async function finish(row: Row, job: MvsepJob): Promise<Row> {
  // Only one caller (the webhook or the phone) writes the score.
  const mine = await update(row.id, { status: "saving", progress: { state: "saving" } }, "queued");
  if (!mine) return (await db().from("audio_scans").select("*").eq("id", row.id).single()).data as Row;
  try {
    const file = job.files.find((f) => /\.midi?($|\?)/i.test(f.url) || /midi|transkun/i.test(f.type ?? "")) ?? job.files[0];
    if (!file) throw new AppError("MVSEP סיים בלי קובץ תווים");
    const res = await fetch(file.url, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new AppError(`לא הצלחתי להוריד את התווים מ-MVSEP (${res.status})`);
    const midi = new Midi(new Uint8Array(await res.arrayBuffer()));
    const notes = midi.tracks.flatMap((t) => t.notes.map((n) => ({ midi: n.midi, time: n.time, duration: n.duration, velocity: n.velocity })));
    let sheet;
    try {
      sheet = notesToSheet(notes, { title: row.title ?? undefined, beatsPerBar: row.options.beatsPerBar, beats: row.beats?.times, accents: row.beats?.accents });
    } catch (e) {
      if ((e as Error).message === "few-notes") throw new AppError(row.options.pianoOnly ? "לא נשמעו תווי פסנתר בהקלטה." : "לא נמצא פסנתר בשיר הזה (אולי יש בו גיטרה או סינתיסייזר במקום).");
      throw e;
    }
    const name = `${(row.title ?? "שיר").replace(/[\\/:*?"<>|]/g, " ")}.musicxml`;
    const score = await saveScore(row.owner_id, { fileName: name, data: Buffer.from(sheet.xml, "utf8"), source: "audio", title: row.title ?? undefined });
    const done = await update(row.id, { status: "done", score_id: score.id, error: null, progress: { state: "done", bpm: sheet.bpm, measures: sheet.measures, notes: sheet.notes } });
    await db().storage.from(BUCKET).remove([path(row)]);
    if (row.hash) await deleteJob(row.hash);
    return done ?? mine;
  } catch (e) {
    console.error("audio scan finish:", e);
    const message = e instanceof AppError ? e.message : "לא הצלחתי לכתוב את התווים מהשיר";
    await db().storage.from(BUCKET).remove([path(row)]);
    return (await update(row.id, { status: "error", error: `${message} || ${(e as Error).message}` })) ?? mine;
  }
}

/** Where a song is. Checks MVSEP at most every few seconds. */
export async function audioScanStatus(ownerId: string, id: string): Promise<AudioScanView> {
  return view(await refresh(await own(ownerId, id)));
}

async function refresh(row: Row): Promise<Row> {
  const age = (t: string | null) => (t ? Date.now() - new Date(t).getTime() : Infinity);
  // A save that died halfway (the server was stopped): let it run again.
  if (row.status === "saving" && age(row.updated_at) > 3 * 60_000) row = (await update(row.id, { status: "queued" }, "saving")) ?? row;
  if (row.status === "queued") {
    if (age(row.created_at) > 8 * 3600_000) {
      row = (await update(row.id, { status: "error", error: "MVSEP לא סיים בזמן (יותר מ-8 שעות). אפשר לנסות שוב." }, "queued")) ?? row;
    } else if (age(row.checked_at) > 4000) {
      row = await check(row);
    }
  }
  if (row.status === "uploading" && age(row.created_at) > 3600_000) row = (await update(row.id, { status: "error", error: "ההעלאה לא הסתיימה" }, "uploading")) ?? row;
  return row;
}

/** MVSEP says a job is done: check with MVSEP itself (the call proves nothing) and save it. */
export async function audioScanHook(id: string, key: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f]{32}$/.test(key)) return;
  const row = (await db().from("audio_scans").select("*").eq("id", id).maybeSingle()).data as Row | null;
  if (!row || !timingSafeEqual(Buffer.from(row.secret), Buffer.from(key))) return;
  if (row.status === "queued") await check(row);
}

/** Her recent songs (the last week), newest first. */
export async function listAudioScans(ownerId: string): Promise<AudioScanView[]> {
  const rows = must(
    await db().from("audio_scans").select("*").eq("owner_id", ownerId).gte("created_at", new Date(Date.now() - 7 * 86400_000).toISOString()).order("created_at", { ascending: false }).limit(10),
  ) as Row[];
  // A song still at MVSEP: ask about it now (if MVSEP's call back was missed, it's saved here).
  for (let i = 0; i < rows.length; i++) if (rows[i].status === "queued" || rows[i].status === "saving") rows[i] = await refresh(rows[i]);
  return rows.map(view);
}

/** Forget a song (and its file); a score it made stays. */
export async function deleteAudioScan(ownerId: string, id: string): Promise<void> {
  const row = await own(ownerId, id);
  await db().storage.from(BUCKET).remove([path(row)]);
  if (row.hash && row.status !== "queued") await deleteJob(row.hash);
  must(await db().from("audio_scans").delete().eq("id", id).eq("owner_id", ownerId));
}
