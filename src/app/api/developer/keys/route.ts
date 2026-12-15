import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateApiKey, MAX_ACTIVE_KEYS } from "@/lib/apiKeys";
import { rateLimitByUser } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const publicFields = { id: true, name: true, prefix: true, createdAt: true, lastUsedAt: true, revokedAt: true } as const;

/** GET: the signed-in user's keys (never the key itself). */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Sign in to manage API keys" }, { status: 401 });
  const keys = await prisma.apiKey.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    select: publicFields,
  });
  return NextResponse.json(keys);
}

/** POST { name }: creates a key and returns it once. */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Sign in to create an API key" }, { status: 401 });
  const limited = await rateLimitByUser(session.user.id, { prefix: "api-key-create", limit: 10, windowSeconds: 3600 });
  if (limited) return limited;

  const body = (await req.json().catch(() => ({}))) as { name?: unknown };
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 60) : "";
  if (!name) return NextResponse.json({ error: "Give the key a name, such as the app you'll use it in" }, { status: 400 });

  const active = await prisma.apiKey.count({ where: { userId: session.user.id, revokedAt: null } });
  if (active >= MAX_ACTIVE_KEYS) {
    return NextResponse.json({ error: `You can have ${MAX_ACTIVE_KEYS} active keys. Revoke one to create another.` }, { status: 409 });
  }

  const { key, prefix, hash } = generateApiKey();
  const record = await prisma.apiKey.create({
    data: { userId: session.user.id, name, prefix, keyHash: hash },
    select: publicFields,
  });
  return NextResponse.json({ ...record, key }, { status: 201 });
}

/** DELETE ?id=: revokes one of the user's keys. */
export async function DELETE(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Sign in to manage API keys" }, { status: 401 });
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  const { count } = await prisma.apiKey.updateMany({
    where: { id, userId: session.user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (count === 0) return NextResponse.json({ error: "No active key with that id" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
