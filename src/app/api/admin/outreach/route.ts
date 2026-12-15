import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminForbidden } from "@/lib/http/guards";
import { getOutreachSettings, saveOutreachSettings } from "@/lib/settings";
import { parseLeadImport } from "@/lib/outreach/policy";
import { importLeads, queueCompanyDomain, STARTER_COMPANY_DOMAINS } from "@/lib/outreach/leads";
import { domainOf } from "@/lib/feeds/normalize";
import { runOutreach } from "@/jobs/outreach";
import type { LeadStatus } from "@prisma/client";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

const STATUSES: LeadStatus[] = ["NEW", "ACTIVE", "CONVERTED", "UNSUBSCRIBED", "BOUNCED", "COMPLAINED", "INVALID", "EXHAUSTED", "PAUSED"];

/** GET ?status=&q= — settings, funnel stats, leads, and the crawl queue. */
export async function GET(req: NextRequest) {
  const denied = await adminForbidden();
  if (denied) return denied;

  const status = req.nextUrl.searchParams.get("status") as LeadStatus | null;
  const q = req.nextUrl.searchParams.get("q")?.trim();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  const [settings, byStatus, sent30, sentToday, leads, targets, targetCount] = await Promise.all([
    getOutreachSettings(),
    prisma.employerLead.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.leadEmailLog.count({ where: { sentAt: { gte: since } } }),
    prisma.leadEmailLog.count({ where: { sentAt: { gte: today } } }),
    prisma.employerLead.findMany({
      where: {
        ...(status && STATUSES.includes(status) ? { status } : {}),
        ...(q ? { OR: [{ email: { contains: q, mode: "insensitive" } }, { companyName: { contains: q, mode: "insensitive" } }] } : {}),
      },
      orderBy: { updatedAt: "desc" },
      take: 200,
    }),
    prisma.companyTarget.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.companyTarget.count(),
  ]);

  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<LeadStatus, number>;
  for (const r of byStatus) counts[r.status] = r._count._all;
  const contacted = counts.ACTIVE + counts.EXHAUSTED + counts.CONVERTED + counts.UNSUBSCRIBED + counts.BOUNCED + counts.COMPLAINED;

  return NextResponse.json({
    settings,
    configured: {
      from: !!process.env.OUTREACH_FROM,
      separateKey: !!process.env.OUTREACH_RESEND_API_KEY,
      webhook: !!process.env.RESEND_WEBHOOK_SECRET,
      postalAddress: !!process.env.OUTREACH_POSTAL_ADDRESS,
    },
    stats: {
      counts,
      sent30,
      sentToday,
      conversionRate: contacted ? Math.round((counts.CONVERTED / contacted) * 1000) / 10 : 0,
      bounceRate: contacted ? Math.round((counts.BOUNCED / contacted) * 1000) / 10 : 0,
    },
    leads,
    targets,
    targetCount,
  });
}

/**
 * POST actions:
 *   settings      { enabled?, dailyCap?, discoverEnabled? }
 *   import        { text }            — "email, company, name" per line
 *   addDomains    { text }            — company websites, one per line
 *   seedStarter                        — queue the curated Pakistani company list
 *   setStatus     { id, status }       — e.g. PAUSED after a reply, CONVERTED
 *   run                                — run discovery + a send batch now
 */
export async function POST(req: NextRequest) {
  const denied = await adminForbidden();
  if (denied) return denied;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  switch (body.action) {
    case "settings":
      return NextResponse.json(await saveOutreachSettings({
        enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
        dailyCap: body.dailyCap === undefined ? undefined : Number(body.dailyCap),
        discoverEnabled: typeof body.discoverEnabled === "boolean" ? body.discoverEnabled : undefined,
      }));

    case "import": {
      const { rows, rejected } = parseLeadImport(String(body.text ?? ""));
      const result = await importLeads(rows.slice(0, 2000));
      return NextResponse.json({ ...result, rejected });
    }

    case "addDomains": {
      const domains = String(body.text ?? "")
        .split(/[\s,]+/)
        .map((d) => domainOf(d.trim()))
        .filter((d): d is string => !!d && d.includes("."));
      for (const d of [...new Set(domains)].slice(0, 500)) await queueCompanyDomain(d);
      return NextResponse.json({ queued: new Set(domains).size });
    }

    case "seedStarter":
      for (const c of STARTER_COMPANY_DOMAINS) await queueCompanyDomain(c.domain, c.companyName);
      return NextResponse.json({ queued: STARTER_COMPANY_DOMAINS.length });

    case "setStatus": {
      const status = body.status as LeadStatus;
      if (typeof body.id !== "string" || !STATUSES.includes(status)) {
        return NextResponse.json({ error: "id and a valid status required" }, { status: 400 });
      }
      const lead = await prisma.employerLead.update({
        where: { id: body.id },
        data: { status, ...(status === "NEW" || status === "ACTIVE" ? { nextContactAt: new Date() } : { nextContactAt: null }) },
      });
      return NextResponse.json(lead);
    }

    case "run":
      return NextResponse.json(await runOutreach(new Date()));
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
