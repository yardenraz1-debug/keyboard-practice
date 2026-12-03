import { unlock } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";

export async function POST(request: Request) {
  return handle(async () => {
    const { code } = await readJson(request);
    if (typeof code !== "string" || !code.trim()) return Response.json({ error: "חסר קוד" }, { status: 400 });
    await unlock(code);
    return Response.json({ ok: true });
  });
}
