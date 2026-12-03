// PUT: one page photo (raw JPEG/PNG bytes in the body).
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { addPage } from "@/lib/server/scans";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string; n: string }> }) {
  return handle(async () => {
    const { user } = await requireUser();
    const { id, n } = await params;
    await addPage(user.id, id, Number(n), Buffer.from(await request.arrayBuffer()));
    return Response.json({ ok: true });
  });
}
