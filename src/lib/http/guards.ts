import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";

/** Same contract as the existing cron routes: Bearer CRON_SECRET or x-cron-secret. */
export function cronUnauthorized(req: NextRequest): NextResponse | null {
  const secret = process.env.CRON_SECRET;
  const ok =
    !!secret &&
    (req.headers.get("authorization") === `Bearer ${secret}` || req.headers.get("x-cron-secret") === secret);
  return ok ? null : NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export async function adminForbidden(): Promise<NextResponse | null> {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return null;
}
