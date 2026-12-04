// PATCH { minutes }: my daily practice goal.
import { requireUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { setGoal } from "@/lib/server/practiceSessions";

export async function PATCH(request: Request) {
  return handle(async () => {
    const { user } = await requireUser();
    const body = (await readJson(request)) as { minutes?: unknown };
    return Response.json({ goal: await setGoal(user.id, body.minutes) });
  });
}
