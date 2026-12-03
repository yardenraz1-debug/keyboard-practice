// GET: a score's details. DELETE: remove the file.
import { connection } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { deleteScore, getScore } from "@/lib/server/scores";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Ctx) {
  await connection();
  return handle(async () => {
    const { user } = await requireUser();
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { path, ...score } = await getScore(user.id, (await params).id);
    return Response.json({ score });
  });
}

export async function DELETE(_: Request, { params }: Ctx) {
  return handle(async () => {
    const { user } = await requireUser();
    await deleteScore(user.id, (await params).id);
    return Response.json({ ok: true });
  });
}
