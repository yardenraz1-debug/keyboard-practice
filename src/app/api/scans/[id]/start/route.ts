// POST: all pages are up; hand the scan to the scanner (GitHub Actions).
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { startScan } from "@/lib/server/scans";

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ scan: await startScan(user.id, (await params).id) });
  });
}
