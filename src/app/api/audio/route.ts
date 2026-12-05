// GET: her recent songs. POST { fileName, size, title?, pianoOnly?, beatsPerBar? }: a new song, with a
// link to upload the file to (then POST /api/audio/[id]/start).
import { requireUser } from "@/lib/server/auth";
import { createAudioScan, listAudioScans } from "@/lib/server/audioScans";
import { handle, readJson } from "@/lib/server/http";

export const maxDuration = 60;

export async function GET() {
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ scans: await listAudioScans(user.id) });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json(await createAudioScan(user.id, await readJson(request)), { status: 201 });
  });
}
