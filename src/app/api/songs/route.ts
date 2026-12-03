// GET: my songs. POST { url } or { text, title?, artist? } or { images: dataURL[] }: a new song.
import { connection } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { createSong, listSongs } from "@/lib/server/songs";

export const maxDuration = 60; // reading photos with AI can take a while

export async function GET() {
  await connection();
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ songs: await listSongs(user.id) });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireUser();
    return Response.json({ song: await createSong(user.id, await readJson(request)) }, { status: 201 });
  });
}
