import type { Metadata } from "next";
import Link from "next/link";
import JobSearchBar from "@/components/JobSearchBar";
import LiveJobCard, { JobList } from "@/components/LiveJobCard";
import NewsletterSignup from "@/components/NewsletterSignup";
import ResumeReviewCTA from "@/components/ResumeReviewCTA";
import SalarySubmitForm from "@/components/SalarySubmitForm";
import { getBoardStats, getLatestJobs } from "@/lib/jobQueries";
import { salaryRoles } from "@/data/salaries";
import { PROMOTION_PACKAGES, formatPkr } from "@/lib/promotionPricing";

// Server-rendered and refreshed every five minutes: the first thing anyone
// sees is real listings, not a loading skeleton.
export const revalidate = 300;

// Set per page, not in the root layout: a layout canonical is inherited by
// every child route that doesn't override it, pointing them all at "/".
export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const POPULAR = [
  { label: "React", href: "/jobs?q=React" },
  { label: "Python", href: "/jobs?q=Python" },
  { label: "DevOps", href: "/devops-jobs-pakistan" },
  { label: "AI and ML", href: "/ai-jobs-pakistan" },
  { label: "Internships", href: "/internships-pakistan" },
  { label: "Remote", href: "/remote-jobs" },
];

const fmt = (n: number) => n.toLocaleString("en-PK");

export default async function HomePage() {
  const [jobs, stats] = await Promise.all([getLatestJobs(12), getBoardStats()]);
  const now = new Date();
  const cheapest = PROMOTION_PACKAGES[0];

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      {/* ── Lead: the board itself ─────────────────────────────────────── */}
      <section className="pb-10 pt-10 sm:pt-16" aria-labelledby="lead">
        <h1 id="lead" className="max-w-3xl text-[34px] font-semibold leading-[1.08] tracking-[-0.025em] sm:text-[52px]">
          Tech jobs in Pakistan, checked every morning.
        </h1>
        <p className="tabular mt-4 max-w-2xl text-[17px] leading-relaxed text-muted">
          {stats.open > 0 ? (
            <>
              <span className="font-semibold text-foreground">{fmt(stats.open)} open roles</span> from {fmt(stats.companies)} companies
              {stats.today > 0 && <>, {fmt(stats.today)} added in the last day</>}. Software, data, DevOps, QA and design, in Pakistani cities and remote.
            </>
          ) : (
            <>Software, data, DevOps, QA and design roles in Pakistani cities and remote — free to search, free to apply.</>
          )}
        </p>
        <JobSearchBar className="mt-7 max-w-4xl" />
        <nav aria-label="Popular searches" className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[14px] text-muted">
          <span>Popular:</span>
          {POPULAR.map((p) => (
            <Link key={p.href} href={p.href} className="text-foreground underline decoration-border underline-offset-4 hover:decoration-primary">
              {p.label}
            </Link>
          ))}
        </nav>
      </section>

      {/* ── Listings + index ───────────────────────────────────────────── */}
      <div className="grid gap-8 pb-16 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section aria-labelledby="latest">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 id="latest" className="text-[22px] font-semibold tracking-[-0.01em]">Latest roles</h2>
            <Link href="/jobs" className="tabular text-[14px] font-medium text-primary hover:underline">
              {stats.open > 0 ? `All ${fmt(stats.open)} jobs` : "All jobs"}
            </Link>
          </div>
          {jobs.length > 0 ? (
            <JobList label="Latest roles">
              {jobs.map((j) => <LiveJobCard key={j.id} job={j} now={now} />)}
            </JobList>
          ) : (
            <div className="panel p-8">
              <p className="font-semibold">New roles are being imported.</p>
              <p className="mt-1 text-[15px] text-muted">Search all jobs, or set up an alert and we&apos;ll email you when matching roles arrive.</p>
              <Link href="/dashboard/job-alerts" className="btn btn-quiet mt-4">Create a job alert</Link>
            </div>
          )}
        </section>

        <aside className="space-y-8 lg:pt-11" aria-label="Browse">
          {stats.byCity.length > 0 && (
            <IndexList
              title="By city"
              items={[
                ...stats.byCity.map((c) => ({ label: c.city, count: c.count, href: `/jobs?city=${encodeURIComponent(c.city)}` })),
                { label: "Remote", count: stats.remote, href: "/remote-jobs" },
              ]}
            />
          )}
          {stats.bySkill.length > 0 && (
            <IndexList
              title="By skill"
              items={stats.bySkill.map((s) => ({ label: s.skill, count: s.count, href: `/jobs?q=${encodeURIComponent(s.skill)}` }))}
            />
          )}

          <div className="rounded-[10px] border border-border p-5">
            <h2 className="text-[16px] font-semibold">Hiring developers?</h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
              Post a role free. Applications arrive in one dashboard, and matching developers get it in their morning digest.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/register?role=recruiter" className="btn btn-primary h-9 px-3.5 text-[14px]">Post a job</Link>
              <Link href="/pricing" className="btn btn-quiet h-9 px-3.5 text-[14px]">Pricing</Link>
            </div>
          </div>
        </aside>
      </div>

      {/* ── For employers ──────────────────────────────────────────────── */}
      <section className="border-t border-border py-14" aria-labelledby="employers">
        <div className="grid gap-8 md:grid-cols-[1fr_1.2fr] md:items-start">
          <div>
            <h2 id="employers" className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">
              Reach Pakistan&apos;s developers where they look for work.
            </h2>
            <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted">
              Every listing shows how quickly the employer replies, so candidates trust the roles here — and apply.
            </p>
          </div>
          <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            <Fact term="Post a job" detail="Free. Live after a one-time employer check." />
            <Fact term="Promote a listing" detail={`From ${formatPkr(cheapest.pricePkr)} for ${cheapest.label}. Pinned above search results and in digests.`} />
            <Fact term="Applicant pipeline" detail="Shortlist, schedule interviews and message candidates in one place." />
            <Fact term="Teams and CV access" detail="Pro and Enterprise plans for agencies and larger hiring teams." />
          </dl>
        </div>
      </section>

      {/* ── Career data ────────────────────────────────────────────────── */}
      <section className="grid gap-6 border-t border-border py-14 lg:grid-cols-2" aria-label="Salaries and alerts">
        <div>
          <h2 className="text-[22px] font-semibold tracking-[-0.01em]">Salary guides</h2>
          <p className="mt-2 text-[15px] text-muted">What Pakistani tech roles pay in 2026, by city and seniority.</p>
          <ul className="mt-4 divide-y divide-rule border-y border-rule">
            {salaryRoles.slice(0, 6).map((r) => (
              <li key={r.slug}>
                <Link href={`/salary/${r.slug}`} className="flex items-center justify-between py-3 text-[15px] hover:text-primary">
                  {r.shortTitle} salary
                  <span className="text-muted" aria-hidden="true">›</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/salaries" className="mt-3 inline-block text-[14px] font-medium text-primary hover:underline">All salary guides</Link>
        </div>
        <NewsletterSignup />
      </section>

      <section className="grid gap-6 pb-20 lg:grid-cols-2" aria-label="Contribute">
        <SalarySubmitForm />
        <ResumeReviewCTA className="self-start" />
      </section>
    </div>
  );
}

function IndexList({ title, items }: { title: string; items: { label: string; count: number; href: string }[] }) {
  return (
    <nav aria-label={title}>
      <h2 className="mb-2 text-[14px] font-semibold text-muted">{title}</h2>
      <ul className="tabular text-[15px]">
        {items.map((i) => (
          <li key={i.label}>
            <Link href={i.href} className="flex items-center justify-between rounded-md px-2 py-1.5 -mx-2 hover:bg-surface">
              <span>{i.label}</span>
              <span className="text-[13px] text-muted">{i.count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Fact({ term, detail }: { term: string; detail: string }) {
  return (
    <div className="border-l-2 border-primary pl-4">
      <dt className="text-[16px] font-semibold">{term}</dt>
      <dd className="mt-1 text-[14px] leading-relaxed text-muted">{detail}</dd>
    </div>
  );
}
