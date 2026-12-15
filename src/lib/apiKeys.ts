import { createHash, randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";

/**
 * API keys for the public MCP server. Format: "ptj_" + 43 url-safe characters
 * (32 random bytes). Only the SHA-256 is stored, so a database leak doesn't
 * leak usable keys.
 */

export const KEY_PREFIX = "ptj_";
export const MAX_ACTIVE_KEYS = 3;

export function generateApiKey(): { key: string; prefix: string; hash: string } {
  const key = KEY_PREFIX + randomBytes(32).toString("base64url");
  return { key, prefix: key.slice(0, 12), hash: hashApiKey(key) };
}

export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function looksLikeApiKey(v: string | null | undefined): v is string {
  return !!v && v.startsWith(KEY_PREFIX) && v.length >= 40 && v.length <= 80 && /^[A-Za-z0-9_-]+$/.test(v);
}

/** Pulls a key from "Authorization: Bearer", "X-API-Key" or "?key=". */
export function apiKeyFrom(req: Request): string | null {
  const auth = req.headers.get("authorization");
  const bearer = auth?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const candidates = [bearer, req.headers.get("x-api-key"), new URL(req.url).searchParams.get("key")];
  return candidates.find(looksLikeApiKey) ?? null;
}

/** The active key record for a raw key, or null. Marks it used (at most once a minute). */
export async function verifyApiKey(key: string, now: Date = new Date()): Promise<{ id: string; userId: string } | null> {
  const record = await prisma.apiKey.findUnique({
    where: { keyHash: hashApiKey(key) },
    select: { id: true, userId: true, revokedAt: true, lastUsedAt: true, user: { select: { suspended: true } } },
  });
  if (!record || record.revokedAt || record.user.suspended) return null;
  if (!record.lastUsedAt || now.getTime() - record.lastUsedAt.getTime() > 60_000) {
    await prisma.apiKey.update({ where: { id: record.id }, data: { lastUsedAt: now } }).catch(() => {});
  }
  return { id: record.id, userId: record.userId };
}
