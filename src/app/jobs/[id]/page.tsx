import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import JobActions from "./JobActions";
import LiveJobCard, { CompanyMark, JobList, type LiveJob } from "@/components/LiveJobCard";
import { companyOf, formatSalary, JOB_TYPE_LABEL, LEVEL_LABEL, sourceName, timeAgo } from "@/lib/jobDisplay";
import { NO_REDISTRIBUTION } from "@/lib/feeds/adapters";
import { domainOf } from "@/lib/feeds/normalize";

export const revalidate = 600;

const SITE = "https://www.paktechjobs.com";

const getJob = cache(async (id: string) => {
  try {
    return await prisma.jobPost.findUnique({
      where: { id },
      include: {
        recruiter: {
          select: { id: true, name: true, companyName: true, companyWebsite: true, responseRate: true, avgResponseTimeHours: true, recruiterVerified: true },
        },
      },
    });
  } catch {
    return null;
  }
});

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const job = await getJob((await params).id);
  if (!job) return { title: "Job not found", robots: { index: false } };
  const company = companyOf(job);
  const place = job.jobType === "REMOTE" || job.city === "Remote" ? "Remote" : job.city;
  const open = job.isActive && !job.isClosed;
  // Aggregator terms forbid passing their listings on to search engines.
  const indexable = open && !(job.source && NO_REDISTRIBUTION.has(job.source));
  return {
    title: `${job.title} at ${company} (${place})`,
    description: `${job.title} at ${company}, ${place}. ${JOB_TYPE_LABEL[job.jobType] ?? ""}, ${LEVEL_LABEL[job.experienceLevel]?.toLowerCase() ?? ""}. ${job.skills.slice(0, 5).join(", ")}.`,
    alternates: { canonical: `/jobs/${job.id}` },
    robots: indexable ? undefined : { index: false, follow: true },
  };
}

function jobPostingSchema(job: NonNullable<Awaited<ReturnType<typeof getJob>>>) {
  const company = companyOf(job);
  const remote = job.jobType === "REMOTE" || job.city === "Remote";
  const employmentType = { FULL_TIME: "FULL_TIME", REMOTE: "FULL_TIME", CONTRACT: "CONTRACTOR", INTERNSHIP: "INTERN", PART_TIME: "PART_TIME" }[job.jobType];
  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: job.description.replace(/\n/g, "<br>"),
    datePosted: job.createdAt.toISOString(),
    ...(job.expiresAt ? { validThrough: job.expiresAt.toISOString() } : {}),
    employmentType,
    hiringOrganization: {
      "@type": "Organization",
      name: company,
      ...(job.recruiter.companyWebsite ? { sameAs: job.recruiter.companyWebsite } : {}),
      ...(job.companyLogoUrl ? { logo: job.companyLogoUrl } : {}),
    },
    ...(remote
      ? { jobLocationType: "TELECOMMUTE", applicantLocationRequirements: { "@type": "Country", name: "Pakistan" } }
      : { jobLocation: { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: job.city, addressCountry: "PK" } } }),
    ...(job.salaryMin > 0
      ? {
          baseSalary: {
            "@type": "MonetaryAmount",
            currency: "PKR",
            value: { "@type": "QuantitativeValue", minValue: job.salaryMin, maxValue: Math.max(job.salaryMax, job.salaryMin), unitText: "MONTH" },
          },
        }
      : {}),
    directApply: !job.applyUrl,
    identifier: { "@type": "PropertyValue", name: "PakTechJobs", value: job.id },
    url: `${SITE}/jobs/${job.id}`,
  };
}

async function related(job: NonNullable<Awaited<ReturnType<typeof getJob>>>): Promise<LiveJob[]> {
  try {
    const rows = await prisma.jobPost.findMany({
      where: { isActive: true, isClosed: false, id: { not: job.id }, skills: { hasSome: job.skills.slice(0, 3) } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true, title: true, skills: true, city: true, location: true, salaryMin: true, salaryMax: true,
        experienceLevel: true, jobType: true, createdAt: true, applyUrl: true, isPremium: true, isFeatured: true,
        featuredUntil: true, source: true, companyName: true, companyLogoUrl: true,
        recruiter: { select: { id: true, name: true, companyName: true, recruiterVerified: true } },
      },
    });
    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), featuredUntil: r.featuredUntil?.toISOString() ?? null }));
  } catch {
    return [];
  }
}

export default async function JobDetailPage({ params }: Params) {
  const job = await getJob((await params).id);
  if (!job) notFound();

  const company = companyOf(job);
  const salary = formatSalary(job.salaryMin, job.salaryMax);
  const place = job.jobType === "REMOTE" || job.city === "Remote" ? "Remote" : job.city;
  const open = job.isActive && !job.isClosed;
  const via = sourceName(job.source);
  const showSchema = open && !(job.source && NO_REDISTRIBUTION.has(job.source));
  const externalLabel = job.applyUrl
    ? via && NO_REDISTRIBUTION.has(job.source!) ? via : domainOf(job.applyUrl)?.replace(/^(jobs|careers|boards|job-boards|apply)\./, "") ?? null
    : null;
  const more = await related(job);
  const rate = Math.round(job.recruiter.responseRate);

  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6">
      {showSchema && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jobPostingSchema(job)).replace(/</g, "\\u003c") }} />
      )}

      <nav aria-label="Breadcrumb" className="mb-6 text-[14px] text-muted">
        <Link href="/jobs" className="hover:text-foreground">Jobs</Link>
        <span className="mx-2" aria-hidden="true">/</span>
        <Link href={place === "Remote" ? "/remote-jobs" : `/jobs?city=${encodeURIComponent(job.city)}`} className="hover:text-foreground">{place}</Link>
      </nav>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article>
          <header className="flex gap-4">
            <CompanyMark name={company} logoUrl={job.companyLogoUrl} size={56} />
            <div className="min-w-0">
              <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em] sm:text-[34px]">{job.title}</h1>
              <p className="mt-1.5 text-[16px] text-muted">
                <span className="font-medium text-foreground">{company}</span>
                {place === "Remote" ? ", remote" : ` in ${place}`}
              </p>
            </div>
          </header>

          <dl className="tabular mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-border bg-border sm:grid-cols-4">
            <Stat term="Salary" value={salary ?? "Not disclosed"} />
            <Stat term="Type" value={JOB_TYPE_LABEL[job.jobType] ?? job.jobType} />
            <Stat term="Level" value={LEVEL_LABEL[job.experienceLevel] ?? job.experienceLevel} />
            <Stat term="Posted" value={timeAgo(job.createdAt)} />
          </dl>

          <ul className="mt-5 flex flex-wrap gap-1.5" aria-label="Skills">
            {job.skills.map((s) => (
              <li key={s}>
                <Link href={`/jobs?q=${encodeURIComponent(s)}`} className="rounded bg-surface px-2 py-1 text-[13px] text-foreground hover:bg-primary-light">{s}</Link>
              </li>
            ))}
          </ul>

          <section className="mt-8 border-t border-border pt-8" aria-labelledby="about-role">
            <h2 id="about-role" className="text-[18px] font-semibold">About the role</h2>
            <div className="mt-3 max-w-[68ch] whitespace-pre-line text-[16px] leading-[1.7] text-foreground/90">
              {job.description}
            </div>
          </section>

          {via && (
            <p className="mt-8 max-w-[68ch] rounded-lg bg-surface px-4 py-3 text-[14px] text-muted">
              Listing sourced from {job.sourceUrl ? <a href={job.sourceUrl} target="_blank" rel="noopener" className="text-foreground underline">{via}</a> : via}.
              Applications go to the original posting. Work at {company}?{" "}
              <Link href={`/register?role=recruiter&company=${encodeURIComponent(company)}`} className="font-medium text-primary hover:underline">
                Manage your listings on PakTechJobs
              </Link>
              .
            </p>
          )}
        </article>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <div className="panel p-5">
            <JobActions
              jobId={job.id}
              title={job.title}
              open={open}
              requiredFields={job.requiredFields}
              externalUrl={job.applyUrl}
              externalLabel={externalLabel}
            />
          </div>

          {!job.source && (
            <div className="panel p-5">
              <h2 className="text-[15px] font-semibold">{company}</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">
                {job.recruiter.recruiterVerified ? "Verified employer. " : ""}
                Replies to <span className="font-medium text-foreground">{rate}%</span> of applicants
                {job.recruiter.avgResponseTimeHours != null && <>, usually within {Math.max(1, Math.round(job.recruiter.avgResponseTimeHours))} hours</>}.
              </p>
              <Link href={`/company/${job.recruiter.id}`} className="mt-3 inline-block text-[14px] font-medium text-primary hover:underline">Company profile</Link>
            </div>
          )}

          {job.skills[0] && job.skills[0] !== "Software Engineering" && (
            <div className="text-[14px]">
              <Link href={`/market/salaries?role=${encodeURIComponent(job.skills[0])}`} className="block py-1 text-muted hover:text-foreground">{job.skills[0]} salaries in Pakistan</Link>
              <Link href={`/market/demand?skill=${encodeURIComponent(job.skills[0])}`} className="block py-1 text-muted hover:text-foreground">Demand for {job.skills[0]}</Link>
            </div>
          )}
        </aside>
      </div>

      {more.length > 0 && (
        <section className="mt-14" aria-labelledby="similar">
          <h2 id="similar" className="mb-3 text-[20px] font-semibold">Similar roles</h2>
          <JobList label="Similar roles">
            {more.map((j) => <LiveJobCard key={j.id} job={j} />)}
          </JobList>
        </section>
      )}
    </div>
  );
}

function Stat({ term, value }: { term: string; value: string }) {
  return (
    <div className="bg-card px-4 py-3">
      <dt className="text-[13px] text-muted">{term}</dt>
      <dd className="mt-0.5 text-[15px] font-semibold">{value}</dd>
    </div>
  );
}
