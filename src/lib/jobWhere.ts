import { JobType, ExperienceLevel, Prisma } from "@prisma/client";

/**
 * Builds the public job-listing filter from query parameters.
 * Shared by GET /api/jobs and the server-rendered listing pages so both
 * return the same jobs for the same parameters.
 */
export function buildJobWhere(searchParams: URLSearchParams): Prisma.JobPostWhereInput {
  const q = searchParams.get("q")?.trim() || undefined;
  const category = searchParams.get("category") || undefined;
  const city = searchParams.get("city") || undefined;
  const jobTypeParam = searchParams.get("jobType") || undefined;
  const experienceLevelParam = searchParams.get("experienceLevel") || undefined;
  const salaryMinParam = searchParams.get("salaryMin");
  const salaryMaxParam = searchParams.get("salaryMax");
  const responseRateParam = searchParams.get("responseRate");
  const sourceParam = searchParams.get("source");

  const jobType =
    jobTypeParam && Object.values(JobType).includes(jobTypeParam as JobType)
      ? (jobTypeParam as JobType)
      : undefined;

  const experienceLevel =
    experienceLevelParam &&
    Object.values(ExperienceLevel).includes(experienceLevelParam as ExperienceLevel)
      ? (experienceLevelParam as ExperienceLevel)
      : undefined;

  const salaryMin = salaryMinParam ? parseInt(salaryMinParam, 10) : undefined;
  const salaryMax = salaryMaxParam ? parseInt(salaryMaxParam, 10) : undefined;
  const responseRate = responseRateParam ? parseFloat(responseRateParam) : undefined;

  const where: Prisma.JobPostWhereInput = {
    isActive: true,
    isClosed: false,
  };

  // Keyword search across title, company, description, and skills (case-insensitive)
  if (q) {
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { companyName: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { skills: { has: q } },
    ];
  }

  // "direct" = posted on PakTechJobs by a recruiter; "imported" = from feeds.
  if (sourceParam === "direct") where.source = null;
  else if (sourceParam === "imported") where.source = { not: null };

  // Comma-separated categories match any of them: imported and auto-tagged
  // jobs use slugs ("ai-ml"), recruiters can type their own tags ("AI").
  if (category) {
    const cats = category.split(",").map((c) => c.trim()).filter(Boolean);
    if (cats.length === 1) where.category = { has: cats[0] };
    else if (cats.length > 1) where.category = { hasSome: cats };
  }
  if (city) where.city = { contains: city, mode: "insensitive" };
  if (jobType) where.jobType = jobType;
  if (experienceLevel) where.experienceLevel = experienceLevel;

  // Salary range overlap: job's range overlaps with the requested range
  if (salaryMin !== undefined) where.salaryMax = { gte: salaryMin };
  if (salaryMax !== undefined) {
    where.salaryMin = { ...(where.salaryMin as Prisma.IntFilter | undefined), lte: salaryMax };
  }

  if (responseRate !== undefined) where.recruiter = { responseRate: { gte: responseRate } };

  return where;
}
