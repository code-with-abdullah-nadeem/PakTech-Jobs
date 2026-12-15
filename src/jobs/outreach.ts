import { Resend } from "resend";
import { prisma } from "@/lib/prisma";
import { sendEmailDetailed } from "@/lib/email";
import { getOutreachSettings } from "@/lib/settings";
import { emailPriority, isFreeMailbox } from "@/lib/feeds/normalize";
import { discoverDomainEmails } from "@/lib/outreach/crawl";
import { hasMx, upsertLead } from "@/lib/outreach/leads";
import { decideLeadSend, nextContactAfter, onePerDomain, MAX_STEPS } from "@/lib/outreach/policy";
import { outreachHtml, outreachSubject, outreachText, outreachUnsubscribeUrl } from "@/lib/outreach/emails";

/**
 * Daily employer outreach: discover published hiring addresses, then work
 * through the 3-step sequence within the daily cap.
 */

const SEND_INTERVAL_MS = 700;
const CRAWL_PER_RUN = 15;
const RECRAWL_AFTER_DAYS = 60;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function outreachClient(): Resend | undefined {
  const key = process.env.OUTREACH_RESEND_API_KEY?.trim();
  return key ? new Resend(key) : undefined;
}

export async function discoverLeads(limit = CRAWL_PER_RUN): Promise<{ crawled: number; found: number }> {
  const cutoff = new Date(Date.now() - RECRAWL_AFTER_DAYS * 24 * 60 * 60 * 1000);
  const targets = await prisma.companyTarget.findMany({
    where: { OR: [{ lastCrawledAt: null }, { lastCrawledAt: { lt: cutoff } }] },
    orderBy: [{ lastCrawledAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
    take: limit,
  });

  let found = 0;
  for (const t of targets) {
    try {
      const emails = await discoverDomainEmails(t.domain);
      let created = 0;
      for (const email of emails) {
        if (await upsertLead({ email, companyName: t.companyName, source: "COMPANY_WEBSITE", sourceUrl: `https://${t.domain}` })) created++;
      }
      found += created;
      await prisma.companyTarget.update({
        where: { id: t.id },
        data: { lastCrawledAt: new Date(), emailsFound: { increment: created }, lastError: emails.length ? null : "No published address found" },
      });
    } catch (e) {
      await prisma.companyTarget.update({
        where: { id: t.id },
        data: { lastCrawledAt: new Date(), lastError: (e instanceof Error ? e.message : String(e)).slice(0, 300) },
      });
    }
  }
  return { crawled: targets.length, found };
}

export interface OutreachResult {
  enabled: boolean;
  discovered: { crawled: number; found: number };
  sent: number;
  failed: number;
  invalid: number;
  converted: number;
  cap: number;
}

export async function runOutreach(now: Date = new Date(), opts: { force?: boolean } = {}): Promise<OutreachResult> {
  const settings = await getOutreachSettings();
  const discovered = settings.discoverEnabled ? await discoverLeads() : { crawled: 0, found: 0 };
  const result: OutreachResult = { enabled: settings.enabled, discovered, sent: 0, failed: 0, invalid: 0, converted: 0, cap: settings.dailyCap };

  if (!settings.enabled && !opts.force) return result;

  const from = process.env.OUTREACH_FROM?.trim() || process.env.EMAIL_FROM || "noreply@paktechjobs.com";
  const replyTo = process.env.OUTREACH_REPLY_TO?.trim() || process.env.ADMIN_ALERT_EMAIL?.trim() || undefined;
  const client = outreachClient();

  const startOfDay = new Date(now);
  startOfDay.setUTCHours(0, 0, 0, 0);
  const sentToday = await prisma.leadEmailLog.count({ where: { sentAt: { gte: startOfDay } } });
  let budget = Math.max(0, settings.dailyCap - sentToday);
  if (budget === 0) return result;

  // Follow-ups first (they convert best), then new leads oldest-first.
  const due = await prisma.employerLead.findMany({
    where: {
      status: { in: ["NEW", "ACTIVE"] },
      step: { lt: MAX_STEPS },
      OR: [{ nextContactAt: null }, { nextContactAt: { lte: now } }],
    },
    orderBy: [{ step: "desc" }, { createdAt: "asc" }],
    take: budget * 4,
  });

  const contactedDomains = new Set(
    (await prisma.employerLead.findMany({
      where: { step: { gt: 0 }, domain: { not: null } },
      select: { domain: true },
      distinct: ["domain"],
    })).map((l) => l.domain!)
  );

  const followUps = due.filter((l) => l.step > 0);
  const fresh = onePerDomain(
    due.filter((l) => l.step === 0).map((l) => ({ ...l, priority: emailPriority(l.email) })),
    contactedDomains
  );

  for (const lead of [...followUps, ...fresh]) {
    if (budget <= 0) break;

    const decision = decideLeadSend({ status: lead.status, step: lead.step, lastContactedAt: lead.lastContactedAt }, now);
    if (!decision.send) continue;

    // Someone from this address or company may have signed up since.
    const user = await prisma.user.findFirst({
      where: { OR: [{ email: lead.email }, { businessEmail: lead.email }] },
      select: { id: true },
    });
    if (user) {
      await prisma.employerLead.update({ where: { id: lead.id }, data: { status: "CONVERTED", convertedUserId: user.id, nextContactAt: null } });
      result.converted++;
      continue;
    }

    if (decision.step === 1) {
      const domain = lead.email.split("@")[1];
      if (!isFreeMailbox(lead.email) && !(await hasMx(domain))) {
        await prisma.employerLead.update({ where: { id: lead.id }, data: { status: "INVALID", nextContactAt: null, notes: "Domain has no mail server" } });
        result.invalid++;
        continue;
      }
    }

    const ctx = {
      step: decision.step,
      name: lead.name,
      companyName: lead.companyName,
      jobTitle: lead.jobTitle,
      jobPostId: lead.jobPostId,
      unsubscribeToken: lead.unsubscribeToken,
    };
    const subject = outreachSubject(ctx);
    const unsub = outreachUnsubscribeUrl(lead.unsubscribeToken);

    const send = await sendEmailDetailed(
      {
        from,
        to: lead.email,
        replyTo,
        subject,
        html: outreachHtml(ctx),
        text: outreachText(ctx),
        headers: {
          "List-Unsubscribe": `<${unsub}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      },
      client
    );

    if (!send.ok) {
      result.failed++;
      continue;
    }

    await prisma.$transaction([
      prisma.leadEmailLog.create({ data: { leadId: lead.id, step: decision.step, subject, resendId: send.id } }),
      prisma.employerLead.update({
        where: { id: lead.id },
        data: {
          status: decision.step >= MAX_STEPS ? "EXHAUSTED" : "ACTIVE",
          step: decision.step,
          lastContactedAt: now,
          nextContactAt: nextContactAfter(decision.step, now),
        },
      }),
    ]);
    if (lead.domain) contactedDomains.add(lead.domain);
    result.sent++;
    budget--;
    await sleep(SEND_INTERVAL_MS);
  }

  return result;
}
