import "server-only";
import { AuthError } from "./auth";
import { NotConfiguredError } from "./db";

/** A problem the screen should show as is (bad input, not found). */
export class AppError extends Error {
  constructor(
    message: string,
    public status: 400 | 404 | 409 = 400,
  ) {
    super(message);
  }
}

/** Run a route body and turn known errors into JSON answers the screens understand. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message, reason: e.reason }, { status: e.status });
    if (e instanceof AppError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof NotConfiguredError) return Response.json({ error: e.message, reason: "not-configured" }, { status: 503 });
    console.error(e);
    // Setup problems the person can fix: say which, instead of a bare "server error".
    const err = e as { code?: string; message?: string };
    const msg = err.message ?? "";
    if (err.code === "PGRST205" || err.code === "42P01" || /Could not find the table|does not exist/i.test(msg))
      return Response.json({ error: "חסרה טבלה במסד הנתונים. צריך להריץ שוב את supabase/schema.sql ב-Supabase (SQL Editor).", reason: "schema" }, { status: 500 });
    if (err.code === "42703" || /column .* does not exist/i.test(msg))
      return Response.json({ error: "חסרה עמודה במסד הנתונים. צריך להריץ שוב את supabase/schema.sql ב-Supabase.", reason: "schema" }, { status: 500 });
    if (err.code === "42501" || /permission denied/i.test(msg))
      return Response.json({ error: "אין הרשאה לטבלה. צריך להריץ שוב את supabase/schema.sql (שורות ה-grant בסוף).", reason: "schema" }, { status: 500 });
    if (/^storage:|bucket not found|Bucket not found/i.test(msg))
      return Response.json({ error: "חסר מקום אחסון לקבצים (scores / takes). צריך להריץ שוב את supabase/schema.sql.", reason: "storage" }, { status: 500 });
    return Response.json({ error: "שגיאה בשרת" }, { status: 500 });
  }
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
