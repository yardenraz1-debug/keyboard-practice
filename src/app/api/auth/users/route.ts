// GET: the names (after the code). POST { fullName }: "I'm new".
import { createUser, listUsers } from "@/lib/server/auth";
import { connection } from "next/server";
import { handle, readJson } from "@/lib/server/http";

export async function GET() {
  await connection();
  return handle(async () => Response.json({ users: await listUsers() }));
}

export async function POST(request: Request) {
  return handle(async () => {
    const { fullName } = await readJson(request);
    if (typeof fullName !== "string") return Response.json({ error: "חסר שם" }, { status: 400 });
    return Response.json({ user: await createUser(fullName) });
  });
}
