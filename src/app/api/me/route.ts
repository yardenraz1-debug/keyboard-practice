// Who is this phone? Used by every screen to decide: code / pick a name / the app.
import { connection } from "next/server";
import { codeSet, getSession } from "@/lib/server/auth";
import { dbConfigured } from "@/lib/server/db";
import { handle } from "@/lib/server/http";

export async function GET() {
  await connection(); // always answer per request, never a build-time copy
  return handle(async () => {
    // Optional services: AI (reading chord-sheet photos) and the sheet-music scanner (a Hugging Face Space).
    const services = { ai: !!process.env.GEMINI_API_KEY, scanner: process.env.OMR_URL?.trim().replace(/\/+$/, "") || null };
    if (!dbConfigured()) return Response.json({ configured: false, unlocked: false, user: null, ...services });
    const s = await getSession();
    return Response.json({ configured: true, codeSet: await codeSet(), unlocked: !!s, user: s?.user ?? null, ...services });
  });
}
