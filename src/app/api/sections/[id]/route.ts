// PATCH { name?, status?, target_bpm?, current_bpm?, notes? }. DELETE. Both answer with the whole piece.
import { requireUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { deleteSection, updateSection } from "@/lib/server/pieces";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ piece: await updateSection(user.id, (await params).id, await readJson(request)) });
  });
}

export async function DELETE(_: Request, { params }: Ctx) {
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ piece: await deleteSection(user.id, (await params).id) });
  });
}
