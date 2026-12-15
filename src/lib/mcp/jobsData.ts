import type { ExperienceLevel, JobType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { NO_REDISTRIBUTION } from "@/lib/feeds/adapters";
import { companyOf } from "@/lib/jobDisplay";

/**
 * Data access for the public MCP server. Read-only, and limited to listings we
 * may pass on: jobs posted here and jobs from company careers boards. Jobs from
 * aggregators (Remotive, Remote OK, Jobicy, Himalayas) are excluded because
 * their terms forbid redistribution.
 */

export const SITE_URL = "https://www.paktechjobs.com";
export const MAX_PAGE = 50;

export const JOB_TYPES = ["FULL_TIME", "PART_TIME", "CONTRACT", "INTERNSHIP", "REMOTE"] as const;
export const LEVELS = ["JUNIOR", "MID", "SENIOR", "LEAD"] as const;

export interface SearchInput {
  query?: string;
  city?: string;
  skill?: string;
  remote?: boolean;
  jobType?: (typeof JOB_TYPES)[number];
  level?: (typeof LEVELS)[number];
  postedWithinDays?: number;
  limit?: number;
  offset?: number;
}

/** Listings the MCP server may expose. */
export function shareableWhere(now: Date = new Date()): Prisma.JobPostWhereInput {
  return {
    isActive: true,
    isClosed: false,
    OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    AND: [{ OR: [{ source: null }, { source: { notIn: [...NO_REDISTRIBUTION] as never } }] }],
  };
}

export function buildSearchWhere(input: SearchInput, now: Date = new Date()): Prisma.JobPostWhereInput {
  const and: Prisma.JobPostWhereInput[] = [shareableWhere(now)];
  const q = input.query?.trim();
  if (q) {
    and.push({
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { companyName: { contains: q, mode: "insensitive" } },
        { recruiter: { companyName: { contains: q, mode: "insensitive" } } },
        { skills: { has: q } },
      ],
    });
  }
  if (input.city?.trim()) and.push({ city: { equals: input.city.trim(), mode: "insensitive" } });
  if (input.skill?.trim()) and.push({ skills: { has: input.skill.trim() } });
  if (input.remote) and.push({ OR: [{ jobType: "REMOTE" }, { city: { equals: "Remote", mode: "insensitive" } }] });
  if (input.jobType) and.push({ jobType: input.jobType as JobType });
  if (input.level) and.push({ experienceLevel: input.level as ExperienceLevel });
  if (input.postedWithinDays && input.postedWithinDays > 0) {
    and.push({ createdAt: { gte: new Date(now.getTime() - input.postedWithinDays * 86_400_000) } });
  }
  return { AND: and };
}

export function clampPage(limit?: number, offset?: number): { take: number; skip: number } {
  const take = Math.min(MAX_PAGE, Math.max(1, Math.floor(limit ?? 20)));
  const skip = Math.max(0, Math.floor(offset ?? 0));
  return { take, skip };
}

const summarySelect = {
  id: true, title: true, city: true, location: true, jobType: true, experienceLevel: true,
  salaryMin: true, salaryMax: true, skills: true, createdAt: true, expiresAt: true,
  source: true, companyName: true, isFeatured: true, featuredUntil: true,
  recruiter: { select: { name: true, companyName: true, recruiterVerified: true } },
} satisfies Prisma.JobPostSelect;

type SummaryRow = Prisma.JobPostGetPayload<{ select: typeof summarySelect }>;

export function toSummary(j: SummaryRow, now: Date = new Date()) {
  return {
    id: j.id,
    title: j.title,
    company: companyOf(j),
    city: j.city,
    location: j.location,
    jobType: j.jobType,
    level: j.experienceLevel,
    salaryPkrPerMonth: j.salaryMin > 0 ? { min: j.salaryMin, max: Math.max(j.salaryMin, j.salaryMax) } : null,
    skills: j.skills,
    postedAt: j.createdAt.toISOString(),
    expiresAt: j.expiresAt?.toISOString() ?? null,
    promoted: !!(j.isFeatured && (!j.featuredUntil || j.featuredUntil > now)),
    verifiedEmployer: !j.source && !!j.recruiter.recruiterVerified,
    postedOn: j.source ? "company careers board" : "PakTechJobs",
    url: `${SITE_URL}/jobs/${j.id}`,
  };
}

export async function searchJobs(input: SearchInput, now: Date = new Date()) {
  const where = buildSearchWhere(input, now);
  const { take, skip } = clampPage(input.limit, input.offset);
  const [total, rows] = await Promise.all([
    prisma.jobPost.count({ where }),
    prisma.jobPost.findMany({
      where,
      orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
      take,
      skip,
      select: summarySelect,
    }),
  ]);
  return {
    total,
    offset: skip,
    nextOffset: skip + rows.length < total ? skip + rows.length : null,
    jobs: rows.map((r) => toSummary(r, now)),
  };
}

export async function getJob(id: string, now: Date = new Date()) {
  const job = await prisma.jobPost.findFirst({
    where: { AND: [{ id }, shareableWhere(now)] },
    select: { ...summarySelect, description: true, applyUrl: true },
  });
  if (!job) return null;
  return {
    ...toSummary(job, now),
    description: job.description,
    // Applications for jobs posted here go through the job page; imported
    // listings link to the employer's own form.
    applyUrl: job.applyUrl ?? `${SITE_URL}/jobs/${job.id}`,
  };
}

export async function boardStats(now: Date = new Date()) {
  const where = shareableWhere(now);
  const [open, byCity, skills] = await Promise.all([
    prisma.jobPost.count({ where }),
    prisma.jobPost.groupBy({ by: ["city"], where, _count: { _all: true }, orderBy: { _count: { city: "desc" } }, take: 15 }),
    prisma.jobPost.findMany({ where, select: { skills: true } }),
  ]);
  const skillCounts = new Map<string, number>();
  for (const s of skills) for (const k of s.skills) skillCounts.set(k, (skillCounts.get(k) ?? 0) + 1);
  return {
    openJobs: open,
    byCity: byCity.map((c) => ({ city: c.city, jobs: c._count._all })),
    topSkills: [...skillCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([skill, jobs]) => ({ skill, jobs })),
  };
}
