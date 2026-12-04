// PATCH { title?, offset_ms?, band_level?, voice_level? }: a recording's name and mix. DELETE: remove it.
import { requireUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { deleteTake, updateTake } from "@/lib/server/jam";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ take: await updateTake(user.id, (await params).id, await readJson(request)) });
  });
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { user } = await requireUser();
    await deleteTake(user.id, (await params).id);
    return Response.json({ ok: true });
  });
}
