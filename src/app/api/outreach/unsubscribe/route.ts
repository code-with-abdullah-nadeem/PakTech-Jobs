import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * Outreach opt-out. GET is the link in the email body; POST is RFC 8058
 * one-click unsubscribe, which Gmail and Yahoo require of bulk senders.
 */
async function unsubscribe(token: string | null): Promise<boolean> {
  if (!token || token.length < 16) return false;
  const lead = await prisma.employerLead.findUnique({ where: { unsubscribeToken: token }, select: { id: true } });
  if (!lead) return false;
  await prisma.employerLead.update({
    where: { id: lead.id },
    data: { status: "UNSUBSCRIBED", nextContactAt: null },
  });
  return true;
}

export async function GET(req: NextRequest) {
  const ok = await unsubscribe(req.nextUrl.searchParams.get("token"));
  const url = new URL("/unsubscribe", req.nextUrl.origin);
  url.searchParams.set("outreach", ok ? "done" : "invalid");
  return NextResponse.redirect(url);
}

export async function POST(req: NextRequest) {
  const ok = await unsubscribe(req.nextUrl.searchParams.get("token"));
  return NextResponse.json({ ok }, { status: ok ? 200 : 404 });
}
