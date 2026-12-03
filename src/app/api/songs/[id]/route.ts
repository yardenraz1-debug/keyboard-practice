// GET a song. PATCH { title?, artist?, content?, settings? }. DELETE.
import { connection } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { deleteSong, getSong, updateSong } from "@/lib/server/songs";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Ctx) {
  await connection();
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ song: await getSong(user.id, (await params).id) });
  });
}

export async function PATCH(request: Request, { params }: Ctx) {
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ song: await updateSong(user.id, (await params).id, await readJson(request)) });
  });
}

export async function DELETE(_: Request, { params }: Ctx) {
  return handle(async () => {
    const { user } = await requireUser();
    await deleteSong(user.id, (await params).id);
    return Response.json({ ok: true });
  });
}
