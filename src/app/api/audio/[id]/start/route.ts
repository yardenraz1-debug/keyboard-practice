// POST { beats, accents, duration }: the file is uploaded; send the song to MVSEP.
import { requireUser } from "@/lib/server/auth";
import { startAudioScan } from "@/lib/server/audioScans";
import { handle, readJson } from "@/lib/server/http";

export const maxDuration = 150;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { user } = await requireUser();
    // The address the phone reached us at: MVSEP calls it back when the song is done.
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    const proto = request.headers.get("x-forwarded-proto") ?? "https";
    const origin = host ? `${proto.split(",")[0].trim()}://${host.split(",")[0].trim()}` : null;
    return Response.json({ scan: await startAudioScan(user.id, (await params).id, await readJson(request), origin) });
  });
}
