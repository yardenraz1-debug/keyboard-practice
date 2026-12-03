// Pure helpers for login (no database), so they can be unit-tested.
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const DEVICE_COOKIE = "kp_device";
/** Chrome keeps cookies at most 400 days; the cookie is renewed on use. */
export const DEVICE_MAX_AGE = 400 * 24 * 60 * 60;

export function normalizeCode(code: string): string {
  return code.normalize("NFKC").trim().replace(/\s+/g, "");
}

export function validCode(code: string): boolean {
  return /^[\p{L}\p{N}]{4,20}$/u.test(normalizeCode(code));
}

/** "scrypt$<salt>$<hash>" */
export function hashCode(code: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(normalizeCode(code), salt, 32).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function checkCode(code: string, stored: string): boolean {
  const c = normalizeCode(code);
  if (stored.startsWith("scrypt$")) {
    const [, salt, hash] = stored.split("$");
    const got = scryptSync(c, salt, 32);
    const want = Buffer.from(hash, "hex");
    return got.length === want.length && timingSafeEqual(got, want);
  }
  // Plain code from the FAMILY_CODE environment variable.
  const a = Buffer.from(c);
  const b = Buffer.from(normalizeCode(stored));
  return a.length === b.length && timingSafeEqual(a, b);
}

export function newDeviceToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function normalizeName(name: string): string {
  return name.normalize("NFKC").replace(/\s+/g, " ").trim();
}

export function validName(name: string): boolean {
  const n = normalizeName(name);
  return n.length >= 2 && n.length <= 60 && /\p{L}/u.test(n);
}
