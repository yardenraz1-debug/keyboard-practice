// POST { id }: open a piece from the free library. The first time, the file is fetched from its
// collection (only the addresses in the catalog, never one sent by the phone) and saved as her own
// piece; after that the saved copy opens.
import { requireUser } from "@/lib/server/auth";
import { db, must } from "@/lib/server/db";
import { AppError, handle, readJson } from "@/lib/server/http";
import { MAX_SCORE, saveScore } from "@/lib/server/scores";
import { libraryEntry } from "@/lib/library";

export const maxDuration = 30;

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireUser();
    const { id } = await readJson(request);
    const entry = typeof id === "string" ? libraryEntry(id) : undefined;
    if (!entry) throw new AppError("היצירה לא נמצאה בספרייה", 404);

    const existing = must(
      await db().from("scores").select("id, piece_id").eq("owner_id", user.id).eq("source_url", entry.url).limit(1),
    ) as { id: string; piece_id: string | null }[];
    if (existing.length) return Response.json({ score: existing[0], existing: true });

    let data: Buffer;
    try {
      const res = await fetch(entry.url, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(String(res.status));
      data = Buffer.from(await res.arrayBuffer());
    } catch {
      throw new AppError("לא הצלחתי להוריד את היצירה מהספרייה. אפשר לנסות שוב בעוד רגע.");
    }
    if (data.length > MAX_SCORE) throw new AppError("הקובץ גדול מדי");
    const title = entry.movement ? `${entry.title} - ${entry.movement}` : entry.title;
    const score = await saveScore(user.id, {
      fileName: entry.file,
      data,
      source: "library",
      sourceUrl: entry.url,
      title: title.slice(0, 120),
      composer: entry.composer ?? undefined,
    });
    return Response.json({ score, existing: false }, { status: 201 });
  });
}
