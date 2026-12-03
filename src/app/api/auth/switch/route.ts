// "Switch user": keeps the phone unlocked, back to the names list.
import { switchUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";

export async function POST() {
  return handle(async () => {
    await switchUser();
    return Response.json({ ok: true });
  });
}
