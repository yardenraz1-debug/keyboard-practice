// DELETE: remove a practice session.
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { deleteSession } from "@/lib/server/practiceSessions";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(_: Request, { params }: Ctx) {
  return handle(async () => {
    const { user } = await requireUser();
    await deleteSession(user.id, (await params).id);
    return Response.json({ ok: true });
  });
}
