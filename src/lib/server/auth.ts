// Code login. The app code unlocks a phone; then the person picks their name.
// The phone keeps a random device token in an httpOnly cookie; the database stores only its hash.
// Changing the code doesn't sign out phones that are already in.
import "server-only";
import { cookies, headers } from "next/headers";
import { db, must } from "./db";
import {
  DEVICE_COOKIE,
  DEVICE_MAX_AGE,
  checkCode,
  hashCode,
  hashToken,
  newDeviceToken,
  normalizeName,
  validCode,
  validName,
} from "./codes";

export interface User {
  id: string;
  full_name: string;
  is_admin: boolean;
}

export interface Session {
  deviceId: string;
  user: User | null;
}

export class AuthError extends Error {
  constructor(
    message: string,
    public status: 401 | 403 | 429 | 400 | 409,
    public reason: "locked" | "no-user" | "forbidden" | "too-many" | "bad-input" | "exists",
  ) {
    super(message);
  }
}

const MAX_WRONG = 8; // wrong codes per address in 15 minutes

async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] || h.get("x-real-ip") || "unknown").trim();
}

async function storedCode(): Promise<string | null> {
  const row = must(await db().from("app_settings").select("value").eq("key", "app_code").maybeSingle());
  if (row?.value) return row.value as string;
  return process.env.APP_CODE?.trim() || null;
}

export async function codeSet(): Promise<boolean> {
  return (await storedCode()) !== null;
}

async function setCookie(token: string) {
  (await cookies()).set(DEVICE_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DEVICE_MAX_AGE,
  });
}

/** Check the app code; on success this phone gets a device token.
 *  With no code set (no APP_CODE and none saved in the app), every phone is let in and only picks a name. */
export async function unlock(code: string): Promise<Session> {
  if (!(await storedCode())) return newDevice();
  const ip = await clientIp();
  const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const { count } = await db()
    .from("unlock_attempts")
    .select("id", { count: "exact", head: true })
    .eq("ip", ip)
    .eq("ok", false)
    .gte("at", since);
  if ((count ?? 0) >= MAX_WRONG) throw new AuthError("יותר מדי ניסיונות. אפשר לנסות שוב בעוד רבע שעה.", 429, "too-many");

  const stored = (await storedCode())!;
  const ok = checkCode(code, stored);
  await db().from("unlock_attempts").insert({ ip, ok });
  // Keep the table small: forget attempts older than a day.
  await db().from("unlock_attempts").delete().lt("at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  if (!ok) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    throw new AuthError("הקוד לא נכון", 401, "locked");
  }
  return newDevice();
}

async function newDevice(): Promise<Session> {
  const token = newDeviceToken();
  const ua = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
  const device = must(
    await db().from("devices").insert({ token_hash: hashToken(token), user_agent: ua }).select("id").single(),
  ) as { id: string };
  await setCookie(token);
  return { deviceId: device.id, user: null };
}

/** The phone's session, or null when it hasn't entered the code. */
export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(DEVICE_COOKIE)?.value;
  if (!token) return null;
  const row = must(
    await db()
      .from("devices")
      .select("id, last_seen_at, users(id, full_name, is_admin)")
      .eq("token_hash", hashToken(token))
      .maybeSingle(),
  ) as { id: string; last_seen_at: string; users: User | User[] | null } | null;
  if (!row) return null;
  // Renew the cookie and "last seen" about once a day.
  if (Date.now() - new Date(row.last_seen_at).getTime() > 24 * 60 * 60 * 1000) {
    await db().from("devices").update({ last_seen_at: new Date().toISOString() }).eq("id", row.id);
    try {
      await setCookie(token);
    } catch {
      /* cookies are read-only in some contexts */
    }
  }
  const user = Array.isArray(row.users) ? (row.users[0] ?? null) : row.users;
  return { deviceId: row.id, user };
}

export async function requireDevice(): Promise<Session> {
  const s = await getSession();
  if (!s) throw new AuthError("צריך להזין את קוד הכניסה", 401, "locked");
  return s;
}

export async function requireUser(): Promise<{ deviceId: string; user: User }> {
  const s = await requireDevice();
  if (!s.user) throw new AuthError("צריך לבחור שם", 401, "no-user");
  return { deviceId: s.deviceId, user: s.user };
}

export async function listUsers(): Promise<User[]> {
  await requireDevice();
  return must(await db().from("users").select("id, full_name, is_admin").order("full_name")) as User[];
}

export async function chooseUser(userId: string): Promise<User> {
  const s = await requireDevice();
  const user = must(await db().from("users").select("id, full_name, is_admin").eq("id", userId).maybeSingle()) as User | null;
  if (!user) throw new AuthError("השם לא נמצא", 400, "bad-input");
  must(await db().from("devices").update({ user_id: user.id }).eq("id", s.deviceId));
  return user;
}

/** "I'm new": add a person and sign this phone in as them. The first person becomes admin. */
export async function createUser(fullName: string): Promise<User> {
  const s = await requireDevice();
  const name = normalizeName(fullName);
  if (!validName(name)) throw new AuthError("שם לא תקין", 400, "bad-input");
  const { count } = await db().from("users").select("id", { count: "exact", head: true });
  const res = await db()
    .from("users")
    .insert({ full_name: name, is_admin: (count ?? 0) === 0 })
    .select("id, full_name, is_admin")
    .single();
  if (res.error?.code === "23505") throw new AuthError("השם הזה כבר קיים ברשימה. אפשר לבחור אותו מהרשימה.", 409, "exists");
  const user = must(res) as User;
  must(await db().from("devices").update({ user_id: user.id }).eq("id", s.deviceId));
  return user;
}

/** "Switch user": the phone stays unlocked, the name is cleared. */
export async function switchUser(): Promise<void> {
  const s = await requireDevice();
  must(await db().from("devices").update({ user_id: null }).eq("id", s.deviceId));
}

/** Admin only. Phones that are already in stay in. */
export async function changeCode(newCode: string): Promise<void> {
  const { user } = await requireUser();
  if (!user.is_admin) throw new AuthError("רק מנהל/ת יכולים לשנות את הקוד", 403, "forbidden");
  if (!validCode(newCode)) throw new AuthError("הקוד צריך 4 עד 20 אותיות או ספרות", 400, "bad-input");
  must(
    await db()
      .from("app_settings")
      .upsert({ key: "app_code", value: hashCode(newCode), updated_at: new Date().toISOString() }),
  );
}

/** Change a name: your own, or anyone's if you are the admin. */
export async function renameUser(userId: string, fullName: string): Promise<User> {
  const { user } = await requireUser();
  if (user.id !== userId && !user.is_admin) throw new AuthError("אפשר לשנות רק את השם שלך", 403, "forbidden");
  const name = normalizeName(fullName);
  if (!validName(name)) throw new AuthError("שם לא תקין", 400, "bad-input");
  const res = await db().from("users").update({ full_name: name }).eq("id", userId).select("id, full_name, is_admin");
  if (res.error?.code === "23505") throw new AuthError("השם הזה כבר תפוס", 409, "exists");
  const rows = must(res) as User[];
  if (!rows.length) throw new AuthError("השם לא נמצא", 400, "bad-input");
  return rows[0];
}
