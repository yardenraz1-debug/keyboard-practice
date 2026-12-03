// POST { pages, title? }: a new scan (then upload each page and start it).
import { requireUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { createScan } from "@/lib/server/scans";

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ scan: await createScan(user.id, await readJson(request)) }, { status: 201 });
  });
}
