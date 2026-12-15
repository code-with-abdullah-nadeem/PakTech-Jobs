import { NextRequest, NextResponse } from "next/server";
import { verifySvix } from "@/lib/http/svix";
import { prisma } from "@/lib/prisma";

/**
 * Resend delivery webhooks (Svix-signed). Bounces and spam complaints stop
 * outreach to that lead immediately, and a complaint from a user also turns
 * off their marketing mail — continuing to email complainers is how sending
 * domains get blocked.
 *
 * Configure in Resend → Webhooks with events email.bounced and
 * email.complained, and set RESEND_WEBHOOK_SECRET to the signing secret.
 */

export async function POST(req: NextRequest) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Not configured" }, { status: 503 });

  const body = await req.text();
  const id = req.headers.get("svix-id") ?? "";
  const ts = req.headers.get("svix-timestamp") ?? "";
  const sig = req.headers.get("svix-signature") ?? "";
  const fresh = Math.abs(Date.now() / 1000 - Number(ts)) < 5 * 60;
  if (!id || !fresh || !verifySvix(secret, id, ts, body, sig)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event: { type?: string; data?: { email_id?: string; to?: string[] } };
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const status =
    event.type === "email.bounced" ? "BOUNCED" : event.type === "email.complained" ? "COMPLAINED" : null;
  if (!status) return NextResponse.json({ ok: true, ignored: event.type });

  const recipients = (event.data?.to ?? []).map((e) => e.toLowerCase());
  const byId = event.data?.email_id
    ? await prisma.leadEmailLog.findFirst({ where: { resendId: event.data.email_id }, select: { leadId: true } })
    : null;

  await prisma.employerLead.updateMany({
    where: { OR: [...(byId ? [{ id: byId.leadId }] : []), { email: { in: recipients } }] },
    data: { status, nextContactAt: null },
  });

  if (status === "COMPLAINED" && recipients.length) {
    await prisma.user.updateMany({ where: { email: { in: recipients } }, data: { marketingEmailsEnabled: false } });
  }

  return NextResponse.json({ ok: true });
}
