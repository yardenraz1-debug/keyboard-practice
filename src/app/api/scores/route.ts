// GET ?pieceId=: my score files (of one piece). POST: upload a file (raw bytes in the body,
// X-File-Name, optional X-Piece-Id). Without a piece, a new piece is made for it.
import { connection } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { listScores, MAX_SCORE, saveScore } from "@/lib/server/scores";

export async function GET(request: Request) {
  await connection();
  return handle(async () => {
    const { user } = await requireUser();
    const pieceId = new URL(request.url).searchParams.get("pieceId") ?? undefined;
    return Response.json({ scores: await listScores(user.id, pieceId) });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireUser();
    if (Number(request.headers.get("content-length") ?? 0) > MAX_SCORE) return Response.json({ error: "הקובץ גדול מדי (עד 4 MB)" }, { status: 413 });
    const data = Buffer.from(await request.arrayBuffer());
    const fileName = decodeURIComponent(request.headers.get("x-file-name") ?? "");
    const pieceId = request.headers.get("x-piece-id") || null;
    const source = request.headers.get("x-score-source") === "scan" ? "scan" : "upload";
    return Response.json({ score: await saveScore(user.id, { fileName, data, pieceId, source }) }, { status: 201 });
  });
}
