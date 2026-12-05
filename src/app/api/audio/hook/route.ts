// MVSEP calls this when a song is done (?id=...&k=<the song's secret>). Nothing in the call is trusted:
// the server asks MVSEP itself, and saves the score if the job really is done.
import { audioScanHook } from "@/lib/server/audioScans";

export const maxDuration = 60;

async function hook(request: Request) {
  const url = new URL(request.url);
  try {
    await audioScanHook(url.searchParams.get("id") ?? "", url.searchParams.get("k") ?? "");
  } catch (e) {
    console.error("audio hook:", e);
  }
  return Response.json({ ok: true });
}

export const POST = hook;
export const GET = hook;
