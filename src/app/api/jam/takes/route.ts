// GET ?tune=: her recordings (of one tune). POST: save a recording (raw audio in the body, its details as
// JSON in the X-Take header).
import { connection } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { listTakes, MAX_TAKE, saveTake } from "@/lib/server/jam";

export async function GET(request: Request) {
  await connection();
  return handle(async () => {
    const { user } = await requireUser();
    const tune = new URL(request.url).searchParams.get("tune") ?? undefined;
    return Response.json({ takes: await listTakes(user.id, tune) });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireUser();
    if (Number(request.headers.get("content-length") ?? 0) > MAX_TAKE) return Response.json({ error: "ההקלטה ארוכה מדי לשמירה" }, { status: 413 });
    let meta: Record<string, unknown> = {};
    try {
      meta = JSON.parse(decodeURIComponent(request.headers.get("x-take") ?? "{}"));
    } catch {
      /* empty */
    }
    const data = Buffer.from(await request.arrayBuffer());
    const take = await saveTake(user.id, { data, mime: request.headers.get("content-type") ?? "", meta });
    return Response.json({ take }, { status: 201 });
  });
}
