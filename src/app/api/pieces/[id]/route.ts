// GET: a piece with its sections. PATCH { title?, composer?, notes?, status? }. DELETE.
import { connection } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { deletePiece, getPiece, updatePiece } from "@/lib/server/pieces";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Ctx) {
  await connection();
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ piece: await getPiece(user.id, (await params).id) });
  });
}

export async function PATCH(request: Request, { params }: Ctx) {
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ piece: await updatePiece(user.id, (await params).id, await readJson(request)) });
  });
}

export async function DELETE(_: Request, { params }: Ctx) {
  return handle(async () => {
    const { user } = await requireUser();
    await deletePiece(user.id, (await params).id);
    return Response.json({ ok: true });
  });
}
