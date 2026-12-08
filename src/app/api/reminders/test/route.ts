// POST { endpoint }: one test notification to this phone.
import { requireUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { testReminder } from "@/lib/server/reminders";

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireUser();
    const body = await readJson(request);
    await testReminder(user.id, body.endpoint);
    return Response.json({ ok: true });
  });
}
