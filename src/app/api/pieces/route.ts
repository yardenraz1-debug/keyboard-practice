// GET: my pieces with a short summary. POST { title, composer?, notes?, sections?: string[] }: new piece.
import { connection } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { createPiece, listPieces } from "@/lib/server/pieces";

export async function GET() {
  await connection();
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ pieces: await listPieces(user.id) });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ piece: await createPiece(user.id, await readJson(request)) });
  });
}
