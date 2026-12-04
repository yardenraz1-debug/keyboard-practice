// The recording's audio, for its owner. It never changes, so the phone may keep it.
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { takeFile } from "@/lib/server/jam";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { user } = await requireUser();
    const { data, mime } = await takeFile(user.id, (await params).id);
    return new Response(data, { headers: { "Content-Type": mime, "Cache-Control": "private, max-age=31536000, immutable" } });
  });
}
