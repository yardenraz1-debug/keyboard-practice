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
