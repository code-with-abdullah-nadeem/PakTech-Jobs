import Link from "next/link";
import JobSearchBar from "@/components/JobSearchBar";
import LiveJobCard, { JobList } from "@/components/LiveJobCard";
import { getListingJobs } from "@/lib/jobQueries";

interface CategoryJobsPageProps {
  title: string;
  description: string;
  apiParams: string;
  initialLocation?: string;
  seoText: string;
  seoHeading: string;
}

/**
 * Shared template for the SEO landing pages (React jobs, jobs in Lahore, …).
 * Rendered on the server so the listings are in the HTML that search and
 * AI crawlers fetch; each page sets `revalidate` to keep them fresh.
 */
export default async function CategoryJobsPage({ title, description, apiParams, initialLocation, seoText, seoHeading }: CategoryJobsPageProps) {
  const jobs = await getListingJobs(apiParams);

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
          <span className="font-semibold text-foreground">{jobs.length}</span> {jobs.length === 1 ? "job" : "jobs"}
        </h2>
        <Link href="/jobs" className="text-[14px] font-medium text-primary hover:underline">All jobs</Link>
      </div>

      {jobs.length === 0 ? (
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
