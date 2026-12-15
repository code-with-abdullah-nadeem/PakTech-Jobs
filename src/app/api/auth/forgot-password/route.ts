import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rateLimit";
import { passwordResetToken } from "@/lib/authTokens";
import { sendEmail } from "@/lib/email";

const SENT = { message: "If that email has an account, a reset link is on its way. It works for one hour." };

/** POST { email }: emails a reset link. Same reply whether or not the account exists. */
export async function POST(req: NextRequest) {
  const limited = await rateLimit(req, { prefix: "forgot-password", limit: 5, windowSeconds: 3600, message: "Too many reset requests. Try again in an hour." });
  if (limited) return limited;

  const body = (await req.json().catch(() => ({}))) as { email?: unknown };
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email.includes("@") || email.length > 254) {
    return NextResponse.json({ error: "Enter the email you signed up with" }, { status: 400 });
  }

  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, suspended: false },
    select: { id: true, name: true, email: true, passwordHash: true },
  });
  if (user?.passwordHash) {
    const base = process.env.NEXTAUTH_URL ?? "https://www.paktechjobs.com";
    const link = `${base}/reset-password?token=${encodeURIComponent(passwordResetToken(user.id, user.passwordHash))}`;
    await sendEmail({
      to: user.email,
      subject: "Reset your PakTechJobs password",
      html: `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.6;color:#15181c;max-width:520px">
        <p>Someone asked to reset the password for this PakTechJobs account.</p>
        <p><a href="${link}" style="display:inline-block;background:#0e4d36;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Choose a new password</a></p>
        <p style="color:#5c6672;font-size:13px">The link works once, for one hour. If you didn't ask for this, ignore this email; your password stays the same.</p>
      </div>`,
    }).catch((e) => console.error("[forgot-password] email failed:", e));
  }
  return NextResponse.json(SENT);
}
