// Daily ping (Vercel Cron, see vercel.json) so the free Supabase project never pauses for inactivity.
import { connection } from "next/server";
import { db, dbConfigured } from "@/lib/server/db";

export async function GET(request: Request) {
  await connection();
  const secret = process.env.CRON_SECRET?.trim();
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!dbConfigured()) return Response.json({ ok: false, error: "not configured" }, { status: 503 });
  const { count, error } = await db().from("users").select("id", { count: "exact", head: true });
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, users: count, at: new Date().toISOString() });
}
