// POST { ids: string[] }: the piece's sections in their new order.
import { requireUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { reorderSections } from "@/lib/server/pieces";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { user } = await requireUser();
    const { ids } = await readJson(request);
    return Response.json({ piece: await reorderSections(user.id, (await params).id, ids) });
  });
}
