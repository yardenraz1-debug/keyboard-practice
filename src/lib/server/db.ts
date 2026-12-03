// Supabase client for the app's server only. The secret key lives in Vercel's environment
// variables (SUPABASE_URL, SUPABASE_SECRET_KEY) and never reaches the phone.
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

export class NotConfiguredError extends Error {
  constructor() {
    super("השרת עוד לא מחובר ל-Supabase (חסרים SUPABASE_URL או SUPABASE_SECRET_KEY ב-Vercel)");
  }
}

export function dbConfigured(): boolean {
  return !!(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
}

export function db(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new NotConfiguredError();
  // Forgive a trailing slash or a pasted "/rest/v1".
  const base = url.trim().replace(/\/(rest|auth)\/v1\/?$/, "").replace(/\/+$/, "");
  client = createClient(base, key.trim(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}

/** Throw on a Supabase error, return the data otherwise. */
export function must<T>(res: { data: T; error: { message: string; code?: string } | null }): T {
  if (res.error) {
    const e = new Error(res.error.message) as Error & { code?: string };
    e.code = res.error.code;
    throw e;
  }
  return res.data;
}
