// GET: the public key to subscribe with. POST { sub, tz, remind, nudge, enabled }: turn this phone's daily
// reminders on (or off).
import { requireUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { publicKey, saveReminders } from "@/lib/server/reminders";

export async function GET() {
  return handle(async () => {
    await requireUser();
    return Response.json({ publicKey: await publicKey() });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json(await saveReminders(user.id, await readJson(request)));
  });
}
