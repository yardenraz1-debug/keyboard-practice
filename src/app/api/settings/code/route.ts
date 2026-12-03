// Admin only: change the app code. Phones that are already in stay in.
import { changeCode } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";

export async function POST(request: Request) {
  return handle(async () => {
    const { code } = await readJson(request);
    if (typeof code !== "string") return Response.json({ error: "חסר קוד" }, { status: 400 });
    await changeCode(code);
    return Response.json({ ok: true });
  });
}
