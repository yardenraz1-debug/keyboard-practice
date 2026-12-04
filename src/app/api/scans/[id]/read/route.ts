// POST: read the next page of a scan with AI (one page per call), then answer where the scan is.
// A passing problem (the AI busy or out of quota for now) answers 503 with reason "retry".
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { readNextPage, RetryLater } from "@/lib/server/scanAi";
import { scanStatus } from "@/lib/server/scans";

export const maxDuration = 300; // a dense page can take the AI a few minutes

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { user } = await requireUser();
    const id = (await params).id;
    try {
      await readNextPage(user.id, id);
    } catch (e) {
      if (e instanceof RetryLater) return Response.json({ error: e.message, reason: "retry" }, { status: 503 });
      throw e;
    }
    return Response.json({ scan: await scanStatus(user.id, id) });
  });
}
