import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rateLimit";
import { checkPasswordResetToken, readPasswordResetToken } from "@/lib/authTokens";

/** POST { token, password }: sets a new password from a reset link. */
export async function POST(req: NextRequest) {
  const limited = await rateLimit(req, { prefix: "reset-password", limit: 10, windowSeconds: 3600 });
  if (limited) return limited;

  const body = (await req.json().catch(() => ({}))) as { token?: unknown; password?: unknown };
  const token = typeof body.token === "string" ? body.token : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < 8) return NextResponse.json({ error: "Use at least 8 characters" }, { status: 400 });

  if (password.length > 128) return NextResponse.json({ error: "Use at most 128 characters" }, { status: 400 });

  const invalid = NextResponse.json({ error: "This reset link has expired or was already used. Ask for a new one." }, { status: 400 });
  const parsed = readPasswordResetToken(token);
  if (!parsed) return invalid;

  const user = await prisma.user.findUnique({ where: { id: parsed.userId }, select: { id: true, passwordHash: true, suspended: true } });
  if (!user || user.suspended || !checkPasswordResetToken(token, user.passwordHash)) return invalid;

  // Changing the hash also invalidates this link and any other outstanding ones.
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(password, 12) } });
  return NextResponse.json({ ok: true });
}
