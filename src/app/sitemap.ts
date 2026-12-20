import type { MetadataRoute } from "next";
import { salaryRoles } from "@/data/salaries";
import { tools } from "@/data/tools";
import { resources } from "@/data/resources";
import { courses } from "@/data/courses";
import { prisma } from "@/lib/prisma";
import { FEED_USER_EMAIL, NO_REDISTRIBUTION } from "@/lib/feeds/adapters";

const BASE = "https://www.paktechjobs.com";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // ── Core pages ──────────────────────────────────────────────────────────────
  const core: MetadataRoute.Sitemap = [
    { url: BASE,                                    changeFrequency: "daily",   priority: 1.0 },
    { url: `${BASE}/jobs`,                          changeFrequency: "hourly",  priority: 1.0 },
    { url: `${BASE}/salaries`,                      changeFrequency: "weekly",  priority: 0.9 },
    { url: `${BASE}/courses`,                       changeFrequency: "weekly",  priority: 0.9 },
    { url: `${BASE}/tools`,                         changeFrequency: "monthly", priority: 0.9 },
    { url: `${BASE}/resources`,                     changeFrequency: "weekly",  priority: 0.8 },
    { url: `${BASE}/pricing`,                       changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE}/developers`,                    changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE}/about`,                         changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE}/contact`,                       changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE}/privacy`,                       changeFrequency: "yearly",  priority: 0.3 },
    { url: `${BASE}/terms`,                         changeFrequency: "yearly",  priority: 0.3 },
  ];

  const categoryPages: MetadataRoute.Sitemap = [
    { url: `${BASE}/remote-jobs`,                   changeFrequency: "daily",   priority: 0.9 },
    { url: `${BASE}/frontend-jobs`,                 changeFrequency: "daily",   priority: 0.9 },
    { url: `${BASE}/backend-jobs`,                  changeFrequency: "daily",   priority: 0.9 },
    { url: `${BASE}/react-jobs-pakistan`,           changeFrequency: "daily",   priority: 0.9 },
    { url: `${BASE}/nodejs-jobs-pakistan`,          changeFrequency: "daily",   priority: 0.9 },
    { url: `${BASE}/mern-jobs-pakistan`,            changeFrequency: "daily",   priority: 0.9 },
    { url: `${BASE}/ai-jobs-pakistan`,              changeFrequency: "daily",   priority: 0.9 },
    { url: `${BASE}/devops-jobs-pakistan`,          changeFrequency: "daily",   priority: 0.8 },
    { url: `${BASE}/internships-pakistan`,          changeFrequency: "daily",   priority: 0.9 },
    { url: `${BASE}/fresh-graduate-it-jobs`,        changeFrequency: "daily",   priority: 0.9 },
    { url: `${BASE}/jobs-in-lahore`,                changeFrequency: "daily",   priority: 0.9 },
    { url: `${BASE}/jobs-in-karachi`,               changeFrequency: "daily",   priority: 0.9 },
    { url: `${BASE}/jobs-in-islamabad`,             changeFrequency: "daily",   priority: 0.9 },
    { url: `${BASE}/market/demand`,                 changeFrequency: "weekly",  priority: 0.7 },
    { url: `${BASE}/market/salaries`,               changeFrequency: "weekly",  priority: 0.7 },
  ];

  // ── Live job posts from DB ───────────────────────────────────────────────────
  let jobPages: MetadataRoute.Sitemap = [];
  try {
    const jobs = await prisma.jobPost.findMany({
      // Aggregator listings are noindex (their terms), so leave them out:
      // submitting noindex URLs shows up as errors in Search Console.
      where: { isActive: true, isClosed: false, OR: [{ source: null }, { source: { notIn: [...NO_REDISTRIBUTION] } }] },
      select: { id: true, updatedAt: true },
      orderBy: { createdAt: "desc" },
      take: 1000,
    });
    jobPages = jobs.map((job) => ({
      url: `${BASE}/jobs/${job.id}`,
      lastModified: job.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    }));
  } catch {
    // Non-fatal — sitemap still works without DB jobs
  }

  let companyPages: MetadataRoute.Sitemap = [];
  try {
    const companies = await prisma.user.findMany({
      where: { role: "RECRUITER", NOT: { email: FEED_USER_EMAIL }, jobPosts: { some: { isActive: true, isClosed: false } } },
      select: { id: true, updatedAt: true },
      take: 1000,
    });
    companyPages = companies.map((c) => ({
      url: `${BASE}/company/${c.id}`,
      lastModified: c.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    }));
  } catch {
    // Non-fatal, as above
  }

  const salaryPages: MetadataRoute.Sitemap = salaryRoles.map((role) => ({
    url: `${BASE}/salary/${role.slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.85,
  }));

  const toolPages: MetadataRoute.Sitemap = tools.map((tool) => ({
    url: `${BASE}/tools/${tool.slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.8,
  }));

  const resourcePages: MetadataRoute.Sitemap = resources.map((resource) => ({
    url: `${BASE}/resources/${resource.slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.75,
  }));

  const coursePages: MetadataRoute.Sitemap = courses.map((course) => ({
    url: `${BASE}/courses/${course.slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.8,
  }));

  return [
    ...core,
    ...categoryPages,
    ...jobPages,
    ...companyPages,
    ...salaryPages,
    ...toolPages,
    ...resourcePages,
    ...coursePages,
  ];
}
