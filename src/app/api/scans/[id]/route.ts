// GET: where a scan is (queued / reading page n / done with its score / error).
import { connection } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { scanStatus } from "@/lib/server/scans";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ scan: await scanStatus(user.id, (await params).id) });
  });
}
