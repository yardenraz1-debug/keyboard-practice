// Who is this phone? Used by every screen to decide: code / pick a name / the app.
import { connection } from "next/server";
import { codeSet, getSession } from "@/lib/server/auth";
import { dbConfigured } from "@/lib/server/db";
import { aiEnabled } from "@/lib/server/gemini";
import { mvsepEnabled } from "@/lib/server/mvsep";
import { handle } from "@/lib/server/http";
import { homrBlockedAt, scanEngines, scannerConfigured, scannerLastSeen } from "@/lib/server/scans";

export async function GET() {
  await connection(); // always answer per request, never a build-time copy
  return handle(async () => {
    // Optional services: AI (reading chord-sheet photos) and the sheet-music scanner (GitHub Actions or a home computer).
    const services = { ai: aiEnabled(), audio: mvsepEnabled(), scanner: scannerConfigured(), scanEngines: scanEngines() };
    if (!dbConfigured()) return Response.json({ configured: false, unlocked: false, user: null, ...services });
    // All at once: each is a trip to the database.
    const [s, seen, blockedAt, hasCode] = await Promise.all([getSession(), scannerLastSeen().catch(() => null), homrBlockedAt().catch(() => null), codeSet()]);
    const homrBlocked = !!blockedAt;
    return Response.json({
      configured: true,
      codeSet: hasCode,
      unlocked: !!s,
      user: s?.user ?? null,
      ...services,
      scanEngines: { ...services.scanEngines, homrBlocked },
      // Home scanner: on now (seen in the last 3 minutes), off, or not used (null).
      scannerOnline: seen === null ? null : Date.now() - new Date(seen).getTime() < 3 * 60_000,
    });
  });
}
