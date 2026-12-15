import { randomBytes } from "crypto";
import { resolve4, resolveMx } from "dns/promises";
import { prisma } from "@/lib/prisma";
import { domainOf, emailPriority, isFreeMailbox } from "@/lib/feeds/normalize";
import { isValidEmail, type ImportRow } from "./policy";
import type { LeadSource } from "@prisma/client";

export const newToken = () => randomBytes(24).toString("hex");

const mxCache = new Map<string, boolean>();

/** True when the domain can receive mail. Bad domains are the main bounce source. */
export async function hasMx(domain: string): Promise<boolean> {
  if (mxCache.has(domain)) return mxCache.get(domain)!;
  let ok = false;
  try {
    const records = await resolveMx(domain);
    // A null MX (".") explicitly means "this domain accepts no mail".
    ok = records.some((r) => r.exchange && r.exchange !== ".");
  } catch {
    // No MX record: SMTP falls back to the A record (RFC 5321 §5.1).
    try {
      ok = (await resolve4(domain)).length > 0;
    } catch {
      ok = false;
    }
  }
  mxCache.set(domain, ok);
  return ok;
}

interface LeadInput {
  email: string;
  source: LeadSource;
  companyName?: string | null;
  name?: string | null;
  sourceUrl?: string | null;
  jobTitle?: string | null;
  jobPostId?: string | null;
}

/**
 * Inserts a lead unless the address is already known — as a lead or as a user.
 * Existing users are never treated as cold leads. Returns true when created.
 */
export async function upsertLead(input: LeadInput): Promise<boolean> {
  const email = input.email.trim().toLowerCase();
  if (!isValidEmail(email)) return false;

  const [user, lead] = await Promise.all([
    prisma.user.findFirst({
      where: { OR: [{ email }, { businessEmail: email }] },
      select: { id: true },
    }),
    prisma.employerLead.findUnique({ where: { email }, select: { id: true, jobTitle: true } }),
  ]);
  if (user) return false;

  if (lead) {
    // Keep the freshest job for personalisation; never touch status here.
    if (input.jobTitle && input.jobPostId) {
      await prisma.employerLead.update({
        where: { id: lead.id },
        data: { jobTitle: input.jobTitle, jobPostId: input.jobPostId },
      });
    }
    return false;
  }

  await prisma.employerLead.create({
    data: {
      email,
      name: input.name ?? null,
      companyName: input.companyName ?? null,
      domain: isFreeMailbox(email) ? null : domainOf(email),
      source: input.source,
      sourceUrl: input.sourceUrl ?? null,
      jobTitle: input.jobTitle ?? null,
      jobPostId: input.jobPostId ?? null,
      unsubscribeToken: newToken(),
      nextContactAt: new Date(),
    },
  });
  return true;
}

/** Hiring addresses an employer printed in their own job ad. */
export async function recordLeadsFromJob(opts: {
  emails: string[];
  companyName: string;
  jobTitle: string;
  jobPostId: string;
  sourceUrl: string | null;
}): Promise<number> {
  let n = 0;
  const ranked = [...opts.emails].sort((a, b) => emailPriority(b) - emailPriority(a)).slice(0, 2);
  for (const email of ranked) {
    if (await upsertLead({ ...opts, email, source: "JOB_DESCRIPTION" })) n++;
  }
  return n;
}

export async function queueCompanyDomain(domain: string, companyName?: string | null): Promise<void> {
  await prisma.companyTarget.upsert({
    where: { domain },
    update: companyName ? { companyName } : {},
    create: { domain, companyName: companyName ?? null },
  });
}

export async function importLeads(rows: ImportRow[]): Promise<{ created: number; skipped: number }> {
  let created = 0;
  for (const r of rows) {
    if (await upsertLead({ email: r.email, companyName: r.companyName, name: r.name, source: "ADMIN_IMPORT" })) created++;
  }
  return { created, skipped: rows.length - created };
}

/**
 * Marks any lead matching a newly-registered recruiter as converted, by exact
 * address or — for company domains — by domain, so a colleague signing up
 * also stops the sequence.
 */
export async function markLeadConverted(userId: string, emails: (string | null | undefined)[]): Promise<void> {
  const clean = emails.filter((e): e is string => !!e).map((e) => e.toLowerCase());
  if (clean.length === 0) return;
  const domains = clean.filter((e) => !isFreeMailbox(e)).map((e) => domainOf(e)).filter((d): d is string => !!d);
  await prisma.employerLead.updateMany({
    where: {
      status: { notIn: ["CONVERTED"] },
      OR: [{ email: { in: clean } }, ...(domains.length ? [{ domain: { in: domains } }] : [])],
    },
    data: { status: "CONVERTED", convertedUserId: userId, nextContactAt: null },
  });
}

/**
 * A curated list of well-known Pakistani software companies to seed contact
 * discovery. Only their public websites are read; nothing is guessed.
 */
export const STARTER_COMPANY_DOMAINS: { domain: string; companyName: string }[] = [
  { domain: "systemsltd.com", companyName: "Systems Limited" },
  { domain: "netsoltech.com", companyName: "NetSol Technologies" },
  { domain: "arbisoft.com", companyName: "Arbisoft" },
  { domain: "10pearls.com", companyName: "10Pearls" },
  { domain: "venturedive.com", companyName: "VentureDive" },
  { domain: "tkxel.com", companyName: "Tkxel" },
  { domain: "devsinc.com", companyName: "Devsinc" },
  { domain: "folio3.com", companyName: "Folio3" },
  { domain: "contour-software.com", companyName: "Contour Software" },
  { domain: "techlogix.com", companyName: "Techlogix" },
  { domain: "confiz.com", companyName: "Confiz" },
  { domain: "emumba.com", companyName: "eMumba" },
  { domain: "xgrid.co", companyName: "Xgrid" },
  { domain: "i2cinc.com", companyName: "i2c" },
  { domain: "afiniti.com", companyName: "Afiniti" },
  { domain: "cloudways.com", companyName: "Cloudways" },
  { domain: "codeninjaconsulting.com", companyName: "Code Ninja" },
  { domain: "mindstormstudios.com", companyName: "Mindstorm Studios" },
  { domain: "programmers.io", companyName: "Programmers Force" },
  { domain: "datumsquare.com", companyName: "Datum Square" },
];
