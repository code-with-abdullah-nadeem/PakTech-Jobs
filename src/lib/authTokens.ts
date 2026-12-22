import { createHmac, timingSafeEqual } from "crypto";

/**
 * Signed, storage-free tokens for email links.
 *
 * Email verification: HMAC over the user id and an expiry (24 hours). Password reset: HMAC over the user
 * id, an expiry and the current password hash, so a link stops working once
 * the password changes (single use) or after an hour.
 */

const RESET_TTL_MS = 60 * 60 * 1000;
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;

function secret(): string {
  const s = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
  if (!s) throw new Error("NEXTAUTH_SECRET is not set");
  return s;
}

const sign = (data: string) => createHmac("sha256", secret()).update(data).digest("base64url");

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function emailVerifyToken(userId: string, now: number = Date.now()): string {
  const expires = now + VERIFY_TTL_MS;
  return `${expires}.${sign(`verify:${userId}:${expires}`)}`;
}

/** "expired" means we did issue this link, so it's safe to offer a new one. */
export function checkEmailVerifyToken(userId: string, token: string, now: number = Date.now()): "valid" | "expired" | "invalid" {
  const [expires, sig, extra] = token.split(".");
  if (sig === undefined) {
    // Links sent before expiry was added.
    return same(sign(`verify:${userId}`), token) ? "expired" : "invalid";
  }
  if (extra !== undefined || !same(sign(`verify:${userId}:${expires}`), sig)) return "invalid";
  return Number(expires) > now ? "valid" : "expired";
}

export function passwordResetToken(userId: string, passwordHash: string | null, now: number = Date.now()): string {
  const expires = now + RESET_TTL_MS;
  const payload = `${userId}.${expires}`;
  return `${Buffer.from(payload).toString("base64url")}.${sign(`reset:${payload}:${passwordHash ?? ""}`)}`;
}

/** The user id a reset token is for, if well-formed and unexpired. Check the signature with checkPasswordResetToken. */
export function readPasswordResetToken(token: string, now: number = Date.now()): { userId: string; expires: number } | null {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const [userId, exp] = Buffer.from(body, "base64url").toString().split(".");
  const expires = Number(exp);
  if (!userId || !Number.isFinite(expires) || expires < now) return null;
  return { userId, expires };
}

export function checkPasswordResetToken(token: string, passwordHash: string | null, now: number = Date.now()): boolean {
  const parsed = readPasswordResetToken(token, now);
  if (!parsed) return false;
  const [, sig] = token.split(".");
  return same(sign(`reset:${parsed.userId}.${parsed.expires}:${passwordHash ?? ""}`), sig);
}

export { safeNextPath } from "./safeNextPath";
