// PATCH { fullName }: rename yourself, or anyone if you are the admin.
import { renameUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { fullName } = await readJson(request);
    if (typeof fullName !== "string") return Response.json({ error: "חסר שם" }, { status: 400 });
    return Response.json({ user: await renameUser((await params).id, fullName) });
  });
}
