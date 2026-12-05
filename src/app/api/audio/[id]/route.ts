// GET: where the song is (checks MVSEP; a finished one becomes a score). DELETE: forget it.
import { requireUser } from "@/lib/server/auth";
import { audioScanStatus, deleteAudioScan } from "@/lib/server/audioScans";
import { handle } from "@/lib/server/http";

export const maxDuration = 60;

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ scan: await audioScanStatus(user.id, (await params).id) }, { headers: { "Cache-Control": "no-store" } });
  });
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { user } = await requireUser();
    await deleteAudioScan(user.id, (await params).id);
    return Response.json({ ok: true });
  });
}
