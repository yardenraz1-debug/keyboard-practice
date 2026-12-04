// POST: read the next page of a scan with AI (one page per call), then answer where the scan is.
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { readNextPage } from "@/lib/server/scanAi";
import { scanStatus } from "@/lib/server/scans";

export const maxDuration = 300; // a dense page can take the AI a few minutes

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { user } = await requireUser();
    const id = (await params).id;
    await readNextPage(user.id, id);
    return Response.json({ scan: await scanStatus(user.id, id) });
  });
}
