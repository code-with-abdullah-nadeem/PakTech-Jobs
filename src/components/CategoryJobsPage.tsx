"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import JobSearchBar from "@/components/JobSearchBar";
import LiveJobCard, { JobList, type LiveJob } from "@/components/LiveJobCard";

interface CategoryJobsPageProps {
  title: string;
  description: string;
  apiParams: string;
  initialLocation?: string;
  seoText: string;
  seoHeading: string;
}

/** Shared template for the SEO landing pages (React jobs, jobs in Lahore, …). */
export default function CategoryJobsPage({ title, description, apiParams, initialLocation, seoText, seoHeading }: CategoryJobsPageProps) {
  const [jobs, setJobs] = useState<LiveJob[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/jobs?${apiParams}`)
      .then((r) => r.json())
      .then((data) => setJobs(Array.isArray(data) ? data : []))
      .catch(() => setJobs([]))
      .finally(() => setLoading(false));
  }, [apiParams]);

  // Category titles carry a "— 2026" suffix for search; the page reads better without it.
  const heading = title.replace(/\s+[—-]\s+20\d\d$/, "");

  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6">
      <header className="max-w-3xl">
        <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em] sm:text-[38px]">{heading}</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-muted">{description}</p>
      </header>
      <JobSearchBar className="mt-6 max-w-4xl" initialLocation={initialLocation} />

      <div className="mb-3 mt-10 flex items-baseline justify-between" aria-live="polite">
        <h2 className="tabular text-[15px] text-muted">
          {loading ? "Loading…" : <><span className="font-semibold text-foreground">{jobs.length}</span> {jobs.length === 1 ? "job" : "jobs"}</>}
        </h2>
        <Link href="/jobs" className="text-[14px] font-medium text-primary hover:underline">All jobs</Link>
      </div>

      {loading ? (
        <JobList label="Loading">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="flex gap-4 px-5 py-4">
              <div className="h-11 w-11 animate-pulse rounded-lg bg-surface" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-1/2 animate-pulse rounded bg-surface" />
                <div className="h-3 w-1/3 animate-pulse rounded bg-surface" />
              </div>
            </div>
          ))}
        </JobList>
      ) : jobs.length === 0 ? (
        <div className="panel p-8">
          <p className="font-semibold">Nothing open here right now.</p>
          <p className="mt-1 text-[15px] text-muted">New roles are added every morning. Set an alert and we&apos;ll email you the first one.</p>
          <div className="mt-4 flex gap-2">
            <Link href="/dashboard/job-alerts" className="btn btn-primary">Create alert</Link>
            <Link href="/jobs" className="btn btn-quiet">Browse all jobs</Link>
          </div>
        </div>
      ) : (
        <JobList label={heading}>
          {jobs.map((job) => <LiveJobCard key={job.id} job={job} />)}
        </JobList>
      )}

      <section className="mt-14 max-w-3xl border-t border-border pt-8">
        <h2 className="text-[18px] font-semibold">{seoHeading}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">{seoText}</p>
      </section>
    </div>
  );
}
