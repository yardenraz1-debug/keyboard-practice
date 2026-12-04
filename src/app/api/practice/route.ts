// GET: my practice sessions (last 120 days), my daily goal and what I can practice; ?sectionId= only that
// section's sessions. POST { seconds, startedAt?, sectionId? | pieceId? | songId?, title?, bpm?, note?, status? }.
import { connection } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { createSession, getGoal, listSessions, practiceItems } from "@/lib/server/practiceSessions";

export async function GET(request: Request) {
  await connection();
  return handle(async () => {
    const { user } = await requireUser();
    const sectionId = new URL(request.url).searchParams.get("sectionId");
    if (sectionId) return Response.json({ sessions: await listSessions(user.id, { sectionId }) });
    const [sessions, goal, items] = await Promise.all([listSessions(user.id), getGoal(user.id), practiceItems(user.id)]);
    return Response.json({ sessions, goal, items });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ session: await createSession(user.id, await readJson(request)) }, { status: 201 });
  });
}
