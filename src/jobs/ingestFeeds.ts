import { prisma } from "@/lib/prisma";
import { invalidateCache } from "@/lib/cache";
import {
  DEFAULT_FEEDS,
  NEEDS_IDENTIFIER,
  fetchFeed,
  type FeedKindName,
} from "@/lib/feeds/adapters";
import {
  domainOf,
  isPakistanEligible,
  isTechRole,
  normalizeJob,
  type NormalizedJob,
} from "@/lib/feeds/normalize";
import { recordLeadsFromJob, queueCompanyDomain } from "@/lib/outreach/leads";

/**
 * Daily import of external listings into JobPost.
 *
 * Imported jobs are owned by a single system "feed" account; the employer's
 * name lives on `JobPost.companyName`. Apply always goes to the original
 * listing, so no applications are ever routed to the feed account.
 */

export { FEED_USER_EMAIL } from "@/lib/feeds/adapters";
import { FEED_USER_EMAIL } from "@/lib/feeds/adapters";
const MAX_PER_SOURCE = 150;

/** Domains that are ATS or aggregator hosts, not the employer's own site. */
const NOT_EMPLOYER_DOMAIN = /(greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|remotive\.com|remoteok\.com|jobicy\.com|himalayas\.app|linkedin\.com|indeed\.com|smartrecruiters\.com|bamboohr\.com|breezy\.hr|recruitee\.com|teamtailor\.com|myworkdayjobs\.com|google\.com|forms\.gle)$/i;

export async function ensureFeedUser(): Promise<string> {
  const user = await prisma.user.upsert({
    where: { email: FEED_USER_EMAIL },
    update: {},
    create: {
      email: FEED_USER_EMAIL,
      name: "PakTechJobs Feed",
      role: "RECRUITER",
      recruiterVerified: true,
      // Never nudge the system account with re-engagement mail.
      marketingEmailsEnabled: false,
      companyName: "PakTechJobs Feed",
    },
    select: { id: true },
  });
  return user.id;
}

export async function ensureDefaultFeeds(): Promise<void> {
  const count = await prisma.feedSource.count();
  if (count > 0) return;
  await prisma.feedSource.createMany({ data: DEFAULT_FEEDS, skipDuplicates: true });
}

export interface SourceResult {
  id: string;
  label: string;
  fetched: number;
  relevant: number;
  created: number;
  updated: number;
  closed: number;
  error?: string;
}

const dedupeKey = (title: string, company: string) =>
  `${title.trim().toLowerCase()}|${company.trim().toLowerCase()}`;

export async function runFeedIngest(opts: { sourceId?: string; now?: Date } = {}): Promise<{
  sources: SourceResult[];
  created: number;
  leads: number;
}> {
  const now = opts.now ?? new Date();
  await ensureDefaultFeeds();
  const feedUserId = await ensureFeedUser();

  const sources = await prisma.feedSource.findMany({
    where: opts.sourceId ? { id: opts.sourceId } : { isActive: true },
    orderBy: { createdAt: "asc" },
  });

  // Same role syndicated by two feeds should appear once. Native posts win.
  const live = await prisma.jobPost.findMany({
    where: { isActive: true, isClosed: false },
    select: { title: true, companyName: true, source: true, externalId: true, recruiter: { select: { companyName: true } } },
  });
  const seenKeys = new Map<string, string>();
  for (const j of live) {
    const company = j.companyName ?? j.recruiter.companyName ?? "";
    seenKeys.set(dedupeKey(j.title, company), `${j.source}|${j.externalId}`);
  }

  const results: SourceResult[] = [];
  let leadCount = 0;

  for (const src of sources) {
    const kind = src.kind as FeedKindName;
    const r: SourceResult = { id: src.id, label: src.label, fetched: 0, relevant: 0, created: 0, updated: 0, closed: 0 };

    try {
      if (NEEDS_IDENTIFIER.has(kind) && !src.identifier) throw new Error("Board token is required");
      const raw = await fetchFeed(kind, src.identifier, src.label);
      r.fetched = raw.length;

      const jobs: NormalizedJob[] = raw
        .filter((j) => j.title && j.applyUrl && isTechRole(j.title))
        .filter((j) => !src.requirePakistanEligible || isPakistanEligible(j))
        .slice(0, MAX_PER_SOURCE)
        .map((j) => normalizeJob(j, now));
      r.relevant = jobs.length;

      const seenIds: string[] = [];
      for (const job of jobs) {
        seenIds.push(job.externalId);
        const key = dedupeKey(job.title, job.companyName);
        const owner = seenKeys.get(key);
        if (owner && owner !== `${kind}|${job.externalId}`) continue;

        const existing = await prisma.jobPost.findUnique({
          where: { source_externalId: { source: kind, externalId: job.externalId } },
          select: { id: true, isClosed: true },
        });

        if (existing) {
          await prisma.jobPost.update({
            where: { id: existing.id },
            data: {
              lastSeenAt: now,
              // A closed listing stays closed — an admin may have pulled it.
              ...(existing.isClosed ? {} : { expiresAt: job.expiresAt, title: job.title, description: job.description }),
            },
          });
          r.updated++;
        } else {
          const created = await prisma.jobPost.create({
            data: {
              recruiterId: feedUserId,
              source: kind,
              externalId: job.externalId,
              title: job.title,
              description: job.description,
              skills: job.skills,
              location: job.location,
              city: job.city,
              salaryMin: job.salaryMin,
              salaryMax: job.salaryMax,
              experienceLevel: job.experienceLevel,
              jobType: job.jobType,
              category: job.category,
              applyUrl: job.applyUrl,
              sourceUrl: job.sourceUrl,
              companyName: job.companyName,
              companyLogoUrl: job.companyLogoUrl,
              expiresAt: job.expiresAt,
              lastSeenAt: now,
              createdAt: job.postedAt,
            },
            select: { id: true },
          });
          r.created++;
          seenKeys.set(key, `${kind}|${job.externalId}`);

          leadCount += await recordLeadsFromJob({
            emails: job.contactEmails,
            companyName: job.companyName,
            jobTitle: job.title,
            jobPostId: created.id,
            sourceUrl: job.sourceUrl ?? job.applyUrl,
          });
        }

        const employerDomain = domainOf(job.applyUrl);
        if (employerDomain && !NOT_EMPLOYER_DOMAIN.test(employerDomain)) {
          await queueCompanyDomain(employerDomain, job.companyName);
        }
      }

      // ATS boards are complete lists: a job that vanished was filled or pulled.
      // Aggregator responses are a window, so those rely on expiresAt instead.
      // Never close anything off an empty response — that is an API hiccup.
      if (NEEDS_IDENTIFIER.has(kind) && raw.length > 0) {
        const prefix = `${src.identifier}:`;
        const closed = await prisma.jobPost.updateMany({
          where: {
            source: kind,
            externalId: { startsWith: prefix, notIn: seenIds },
            isClosed: false,
          },
          data: { isClosed: true, isActive: false },
        });
        r.closed = closed.count;
      }

      await prisma.feedSource.update({
        where: { id: src.id },
        data: {
          lastRunAt: now, lastStatus: "ok", lastError: null,
          lastFetched: r.fetched, lastImported: r.created,
        },
      });
    } catch (error) {
      r.error = error instanceof Error ? error.message : String(error);
      console.error(`[ingest-feeds] ${src.label} failed:`, error);
      await prisma.feedSource.update({
        where: { id: src.id },
        data: { lastRunAt: now, lastStatus: "error", lastError: r.error.slice(0, 500) },
      });
    }

    results.push(r);
  }

  // The classifier improves over time; retire imported listings it now rejects
  // instead of leaving them up until they expire.
  const stale = live.filter((j) => j.source && j.externalId && !isTechRole(j.title));
  for (const j of stale) {
    await prisma.jobPost.updateMany({
      where: { source: j.source, externalId: j.externalId, isClosed: false },
      data: { isClosed: true, isActive: false },
    });
  }

  await invalidateCache("jobs:*");
  return { sources: results, created: results.reduce((a, b) => a + b.created, 0), leads: leadCount };
}
