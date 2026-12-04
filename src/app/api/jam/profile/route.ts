// GET: her vocal range and her settings per tune. PUT { vocal_low?, vocal_high?, tunes? }: update them.
import { connection } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { getProfile, saveProfile } from "@/lib/server/jam";

export async function GET() {
  await connection();
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ profile: await getProfile(user.id) });
  });
}

export async function PUT(request: Request) {
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ profile: await saveProfile(user.id, await readJson(request)) });
  });
}
