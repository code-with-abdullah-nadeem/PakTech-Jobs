import { prisma } from "@/lib/prisma";
import { sortJobsByPromotion } from "@/lib/promotedListings";
import type { LiveJob } from "@/components/LiveJobCard";
import { buildJobWhere } from "@/lib/jobWhere";

/**
 * Server-side reads for public pages. Every function degrades to an empty
 * result instead of throwing, so a build or a page render never fails just
 * because the database is briefly unreachable.
 */

const LIST_SELECT = {
  id: true,
  title: true,
  skills: true,
  city: true,
  location: true,
  salaryMin: true,
  salaryMax: true,
  experienceLevel: true,
  jobType: true,
  createdAt: true,
  applyUrl: true,
  isPremium: true,
  isFeatured: true,
  featuredUntil: true,
  source: true,
  companyName: true,
  companyLogoUrl: true,
  recruiter: {
    select: { id: true, name: true, companyName: true, responseRate: true, avgResponseTimeHours: true, recruiterVerified: true },
  },
} as const;

const LIVE = { isActive: true, isClosed: false } as const;

function serialize<T extends { createdAt: Date; featuredUntil: Date | null }>(rows: T[]) {
  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
    featuredUntil: r.featuredUntil ? r.featuredUntil.toISOString() : null,
  }));
}

export async function getLatestJobs(limit = 12): Promise<LiveJob[]> {
  try {
    const rows = await prisma.jobPost.findMany({
      where: LIVE,
      orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
      take: limit * 2,
      select: LIST_SELECT,
    });
    return serialize(sortJobsByPromotion(rows, new Date()).slice(0, limit)) as LiveJob[];
  } catch (e) {
    console.error("[jobQueries] getLatestJobs:", e);
    return [];
  }
}

/**
 * Listing for a server-rendered page, filtered exactly like GET /api/jobs
 * (e.g. "city=Lahore" or "q=React"). Rendering it on the server means
 * crawlers that don't run JavaScript, or can't fetch /api/, still see jobs.
 */
export async function getListingJobs(params: string, limit = 100): Promise<LiveJob[]> {
  try {
    const rows = await prisma.jobPost.findMany({
      where: buildJobWhere(new URLSearchParams(params)),
      orderBy: [{ isFeatured: "desc" }, { isPremium: "desc" }, { createdAt: "desc" }],
      take: limit,
      select: LIST_SELECT,
    });
    return serialize(sortJobsByPromotion(rows, new Date())) as LiveJob[];
  } catch (e) {
    console.error("[jobQueries] getListingJobs:", e);
    return [];
  }
}

export interface BoardStats {
  open: number;
  today: number;
  week: number;
  companies: number;
  remote: number;
  byCity: { city: string; count: number }[];
  bySkill: { skill: string; count: number }[];
}

const EMPTY: BoardStats = { open: 0, today: 0, week: 0, companies: 0, remote: 0, byCity: [], bySkill: [] };

export async function getBoardStats(): Promise<BoardStats> {
  try {
    const now = Date.now();
    const [open, today, week, remote, cities, jobs] = await Promise.all([
      prisma.jobPost.count({ where: LIVE }),
      prisma.jobPost.count({ where: { ...LIVE, createdAt: { gte: new Date(now - 86_400_000) } } }),
      prisma.jobPost.count({ where: { ...LIVE, createdAt: { gte: new Date(now - 7 * 86_400_000) } } }),
      prisma.jobPost.count({ where: { ...LIVE, OR: [{ jobType: "REMOTE" }, { city: "Remote" }] } }),
      prisma.jobPost.groupBy({ by: ["city"], where: LIVE, _count: { _all: true } }),
      prisma.jobPost.findMany({
        where: LIVE,
        select: { skills: true, companyName: true, recruiterId: true },
      }),
    ]);

    const skillCounts = new Map<string, number>();
    const companies = new Set<string>();
    for (const j of jobs) {
      companies.add(j.companyName?.toLowerCase() ?? j.recruiterId);
      for (const s of j.skills) skillCounts.set(s, (skillCounts.get(s) ?? 0) + 1);
    }
    skillCounts.delete("Software Engineering");

    return {
      open,
      today,
      week,
      remote,
      companies: companies.size,
      byCity: cities
        .filter((c) => c.city && c.city !== "Remote")
        .map((c) => ({ city: c.city, count: c._count._all }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
      bySkill: [...skillCounts.entries()]
        .map(([skill, count]) => ({ skill, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 14),
    };
  } catch (e) {
    console.error("[jobQueries] getBoardStats:", e);
    return EMPTY;
  }
}
