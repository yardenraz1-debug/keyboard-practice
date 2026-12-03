import { chooseUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";

export async function POST(request: Request) {
  return handle(async () => {
    const { userId } = await readJson(request);
    if (typeof userId !== "string") return Response.json({ error: "חסר שם" }, { status: 400 });
    return Response.json({ user: await chooseUser(userId) });
  });
}
