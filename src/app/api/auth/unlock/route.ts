import { unlock } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";

export async function POST(request: Request) {
  return handle(async () => {
    const { code } = await readJson(request);
    await unlock(typeof code === "string" ? code : ""); // empty is fine when no code is set
    return Response.json({ ok: true });
  });
}
