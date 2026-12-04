// Reading sheet-music photos with AI (Gemini, free tier): one page per request, so each stays well inside
// Vercel's time limit. The AI only reads what is printed (each measure's notes: written pitch, printed
// accidental, value); lib/score/omr turns that into MusicXML, applying the key signature and making bars
// add up. Pages already read are kept next to the photos as JSON until the last one is done.
import "server-only";
import { db, must } from "./db";
import { aiEnabled, GeminiError, generateJson } from "./gemini";
import { AppError } from "./http";
import { omrToMusicXml, type OmrPage } from "../score/omr";

const BUCKET = "scans";

const NOTE = {
  type: "object",
  properties: {
    s: { type: "integer", description: "staff: 1 = upper (treble), 2 = lower (bass)" },
    v: { type: "integer", description: "voice inside the staff: 1, or 2 when the staff has a second rhythm (stems down)" },
    p: { type: "string", description: "written pitch: letter and octave of the note head as it sits on the staff (C4 = middle C), e.g. E4, G2; R for a rest" },
    a: { type: "string", description: "accidental printed right before this note head: # b n x bb. Leave out when none is printed" },
    d: { type: "string", enum: ["w", "h", "q", "8", "16", "32"], description: "written value: w whole, h half, q quarter, 8 eighth, 16 sixteenth, 32" },
    dot: { type: "integer", description: "number of dots (0, 1 or 2)" },
    c: { type: "boolean", description: "true when this note is in the same chord as the note before it (same stem, same moment)" },
    t: { type: "string", enum: ["start", "stop", "both"], description: "tie: start (tied to the next note), stop (tied from the previous), both" },
    tri: { type: "boolean", description: "true for notes inside a triplet (marked 3)" },
  },
  required: ["p", "d"],
};

const SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "title printed at the top, if any" },
    composer: { type: "string", description: "composer printed at the top, if any" },
    staves: { type: "integer", description: "staves per system: 2 for piano (grand staff), 1 for a single line" },
    clefs: { type: "array", items: { type: "string", enum: ["treble", "bass"] }, description: "clef of each staff, top to bottom" },
    fifths: { type: "integer", description: "key signature: number of sharps (positive) or flats (negative), 0 for none" },
    mode: { type: "string", enum: ["major", "minor"] },
    beats: { type: "integer", description: "time signature, upper number (common time = 4)" },
    beatType: { type: "integer", description: "time signature, lower number" },
    tempo: { type: "integer", description: "metronome mark in quarter notes per minute, if printed" },
    measures: {
      type: "array",
      description: "every measure on the page in reading order",
      items: {
        type: "object",
        properties: {
          fifths: { type: "integer", description: "only when the key signature changes at this measure" },
          beats: { type: "integer", description: "only when the time signature changes at this measure" },
          beatType: { type: "integer" },
          notes: { type: "array", items: NOTE },
        },
        required: ["notes"],
      },
    },
  },
  required: ["staves", "fifths", "beats", "beatType", "measures"],
};

const SYSTEM = `You are an expert music copyist doing optical music recognition on a photo of printed sheet music.
Transcribe exactly what is printed, measure by measure, into the JSON format.

Reading order: the systems from top to bottom; in each system the measures from left to right. Measure 1 of the
page is the first measure of the first system. Include every measure on the page, also the last one.

Staves: piano music has two staves per system joined by a brace (staff 1 = upper, usually treble clef; staff 2
= lower, usually bass clef). A single-line melody has one staff (s = 1). In each measure list first all notes of
staff 1 in time order, then all notes of staff 2.

Each note:
- p = the WRITTEN pitch: the note head's letter and octave from its position on the staff and the clef (treble
  clef: bottom line E4, top line F5; bass clef: bottom line G2, top line A3; middle C = C4). Do NOT apply the key
  signature yourself.
- a = only an accidental sign printed directly before that note head (# sharp, b flat, n natural, x double
  sharp, bb double flat). Leave it out when there is no sign before the note.
- d = the written note value, dot = dots. Beams: one beam = eighths (8), two beams = sixteenths (16).
- chords: notes on one stem (or played together in one staff and voice) - the first note normally, each further
  note with c = true.
- rests: p = "R" with their value. A whole-measure rest is d = "w".
- two voices in one staff (stems up and stems down with different rhythms): v = 1 for stems up, v = 2 for
  stems down, each voice listed in its own time order.
- ties (t) and triplets (tri) as printed.
Skip grace notes, ornaments, dynamics, fingering, pedal marks, lyrics and chord symbols. Write repeated sections
once as printed.

Check before answering: in every measure, the values of each staff (and voice) add up to the time signature
(only a pickup measure at the very start may be shorter). If a staff has nothing in a measure, give it a
whole-measure rest. If something is hard to read, give your best reading; never leave a measure out.`;

function validPage(x: unknown): OmrPage {
  const p = (x ?? {}) as OmrPage;
  if (!Array.isArray(p.measures)) throw new AppError("ה-AI לא החזיר תווים מהעמוד");
  const notes = p.measures.reduce((n, m) => n + (Array.isArray(m?.notes) ? m.notes.filter((k) => k && !/^r/i.test(String(k.p))).length : 0), 0);
  if (!notes) throw new AppError("לא מצאתי תווים בתמונה. כדאי לצלם ישר מעל הדף, באור טוב, שהדף ימלא את התמונה.");
  return p;
}

// Free models to try in turn for reading music (each has its own free quota); GEMINI_SCAN_MODEL goes first.
const SCAN_MODELS = ["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.6-flash", "gemini-3.5-flash", "gemini-2.5-flash"];

/** A passing problem (the AI busy or out of quota for now): the phone may try the same page again. */
export class RetryLater extends Error {
  constructor(
    message: string,
    public detail: string,
  ) {
    super(message);
  }
}

/** Read one page photo into measures and notes. */
export async function readPageWithAi(image: Buffer, mimeType: string): Promise<OmrPage> {
  const own = process.env.GEMINI_SCAN_MODEL?.split(",").map((m) => m.trim()).filter(Boolean) ?? [];
  const prefer = [...own, ...SCAN_MODELS.filter((m) => !own.includes(m))];
  const page = await generateJson<OmrPage>({
    system: SYSTEM,
    parts: [{ inlineData: { mimeType, data: image.toString("base64") } }, { text: "Transcribe this page of sheet music." }],
    schema: SCHEMA,
    thinking: "MEDIUM",
    preferModels: prefer,
    maxOutputTokens: 65536,
    timeoutMs: 270_000,
    perCallMs: 150_000,
  });
  return validPage(page);
}

export const aiScanner = aiEnabled;

interface Row {
  id: string;
  owner_id: string;
  title: string | null;
  pages: number;
  status: string;
  page: number;
}

const marker = (row: Row) => `${row.owner_id}/${row.id}/ai.txt`;

/**
 * Read the next page of a scan with AI (the phone calls this once per page). A scan waiting for the
 * other scanner is taken over (only if that one hasn't started it). After the last page the MusicXML is
 * saved on the scan, and asking for the scan's status turns it into a score.
 */
export async function readNextPage(ownerId: string, id: string): Promise<void> {
  if (!aiEnabled()) throw new AppError("קריאת תווים עם AI לא מוגדרת (חסר GEMINI_API_KEY)");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError("הסריקה לא נמצאה", 404);
  let row = must(await db().from("scans").select("id, owner_id, title, pages, status, page, error").eq("id", id).eq("owner_id", ownerId).maybeSingle()) as (Row & { error: string | null }) | null;
  if (!row) throw new AppError("הסריקה לא נמצאה", 404);
  // GitHub never ran the homr job: the photos are still here, read them with AI instead.
  if (row.status === "error" && /^GitHub לא הפעיל/.test(row.error ?? "")) {
    must(await db().from("scans").update({ status: "queued", error: null, updated_at: new Date().toISOString() }).eq("id", id));
    row = { ...row, status: "queued", error: null };
  }
  if (row.status === "done" || row.status === "error") return;
  if (row.status === "uploading") {
    // The phone asks only after every page went up (a missing page shows when it is read).
    must(await db().from("scans").update({ status: "queued", updated_at: new Date().toISOString() }).eq("id", id));
    row = { ...row, status: "queued" };
  }
  if (row.status === "queued") {
    // Take it, unless the other scanner took it a moment ago.
    const taken = must(await db().from("scans").update({ status: "running", page: 0, updated_at: new Date().toISOString() }).eq("id", id).eq("status", "queued").select("id")) as { id: string }[];
    if (!taken.length) return;
    await db().storage.from(BUCKET).upload(marker(row), Buffer.from("ai"), { contentType: "text/plain", upsert: true });
    row = { ...row, status: "running", page: 0 };
  } else {
    // Running: only go on if it is ours (the other scanner writes no marker).
    const { data: mine } = await db().storage.from(BUCKET).download(marker(row));
    if (!mine) return;
  }

  const n = row.page + 1;
  if (n <= row.pages) {
    const { data: photo, error } = await db().storage.from(BUCKET).download(`${ownerId}/${id}/page${n}.jpg`);
    if (error || !photo) throw new AppError("העמוד לא נמצא באחסון");
    const bytes = Buffer.from(await photo.arrayBuffer());
    const png = bytes[0] === 0x89 && bytes[1] === 0x50;
    let page: OmrPage;
    try {
      page = await readPageWithAi(bytes, png ? "image/png" : "image/jpeg");
    } catch (e) {
      const message = e instanceof AppError || e instanceof GeminiError ? e.message : "קריאת העמוד נכשלה";
      const detail = e instanceof GeminiError ? e.detail : e instanceof Error ? e.message.slice(0, 300) : "";
      console.error(`scan ${id} page ${n}:`, message, detail);
      // Out of quota, busy or slow may pass: the scan waits (with what happened noted), the phone tries again.
      if (e instanceof GeminiError && (e.code === "quota" || e.code === "timeout" || e.code === "http")) {
        await db().from("scans").update({ error: `retry: ${message} || ${detail}`.slice(0, 1000), updated_at: new Date().toISOString() }).eq("id", id);
        throw new RetryLater(`עמוד ${n}: ${message}`, detail);
      }
      await db().from("scans").update({ status: "error", error: `עמוד ${n}: ${message} || ${detail}`.slice(0, 1000), updated_at: new Date().toISOString() }).eq("id", id);
      return;
    }
    const up = await db().storage.from(BUCKET).upload(`${ownerId}/${id}/page${n}.json`, Buffer.from(JSON.stringify(page)), { contentType: "application/json", upsert: true });
    if (up.error) throw new Error(`storage: ${up.error.message}`);
    must(await db().from("scans").update({ page: n, updated_at: new Date().toISOString() }).eq("id", id));
    if (n < row.pages) return;
  }

  // Every page read: one score from all of them.
  const pages: OmrPage[] = [];
  for (let k = 1; k <= row.pages; k++) {
    const { data } = await db().storage.from(BUCKET).download(`${ownerId}/${id}/page${k}.json`);
    if (!data) throw new AppError(`עמוד ${k} לא נקרא`);
    pages.push(JSON.parse(await data.text()) as OmrPage);
  }
  const { xml } = omrToMusicXml(pages, { title: row.title ?? undefined });
  must(await db().from("scans").update({ status: "done", result: xml, updated_at: new Date().toISOString() }).eq("id", id));
  const files = [marker(row), ...Array.from({ length: row.pages }, (_, i) => [`${ownerId}/${id}/page${i + 1}.jpg`, `${ownerId}/${id}/page${i + 1}.json`]).flat()];
  await db().storage.from(BUCKET).remove(files);
}
