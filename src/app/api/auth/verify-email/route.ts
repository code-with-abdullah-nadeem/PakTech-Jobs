import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkEmailVerifyToken } from "@/lib/authTokens";
import { rateLimitByUser } from "@/lib/rateLimit";
import { sendVerificationEmail } from "@/lib/verificationEmail";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const token = searchParams.get("token");
  const userId = searchParams.get("userId");
  const login = (query: string) => NextResponse.redirect(new URL(`/login?${query}`, req.url));

  const status = token && userId ? checkEmailVerifyToken(userId, token) : "invalid";
  if (!userId || status === "invalid") return login("error=InvalidVerificationLink");

  try {
    if (status === "expired") {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, name: true, emailVerified: true },
      });
      if (!user) return login("error=InvalidVerificationLink");
      if (user.emailVerified) return login("verified=1");
      // A genuine but old link: send a fresh one to the account's own address.
      const limited = await rateLimitByUser(userId, { prefix: "verify-resend", limit: 3, windowSeconds: 3600 });
      const sent = !limited && (await sendVerificationEmail(user));
      return login(sent ? "error=VerificationLinkResent" : "error=VerificationLinkExpired");
    }

    await prisma.user.update({ where: { id: userId }, data: { emailVerified: new Date() } });
    return login("verified=1");
  } catch {
    return login("error=VerificationFailed");
  }
}
