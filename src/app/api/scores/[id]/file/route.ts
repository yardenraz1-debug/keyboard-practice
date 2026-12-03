// The score file itself, for its owner. Files never change, so the phone may keep it.
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { scoreFile } from "@/lib/server/scores";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { user } = await requireUser();
    const { data } = await scoreFile(user.id, (await params).id);
    return new Response(data, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "private, max-age=31536000, immutable" } });
  });
}
