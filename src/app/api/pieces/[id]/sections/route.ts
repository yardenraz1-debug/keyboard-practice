// POST { names: string[] } or { name }: add sections at the end of the piece.
import { requireUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { addSections } from "@/lib/server/pieces";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { user } = await requireUser();
    const body = await readJson(request);
    return Response.json({ piece: await addSections(user.id, (await params).id, body.names ?? body.name) });
  });
}
