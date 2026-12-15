import Link from "next/link";
import {
  companyOf,
  formatSalary,
  isNew,
  JOB_TYPE_LABEL,
  LEVEL_LABEL,
  monogramHue,
  sourceName,
  timeAgo,
} from "@/lib/jobDisplay";

export interface LiveJob {
  id: string;
  title: string;
  city: string;
  location: string;
  jobType: string;
  experienceLevel: string;
  salaryMin: number;
  salaryMax: number;
  skills: string[];
  createdAt: string;
  applyUrl?: string | null;
  isPremium?: boolean;
  isFeatured?: boolean;
  featuredUntil?: string | null;
  source?: string | null;
  companyName?: string | null;
  companyLogoUrl?: string | null;
  recruiter: {
    id: string;
    name: string;
    companyName: string | null;
    responseRate?: number;
    avgResponseTimeHours?: number | null;
    recruiterVerified?: boolean;
  };
}

export function promotedNow(job: Pick<LiveJob, "isFeatured" | "featuredUntil">): boolean {
  if (!job.isFeatured) return false;
  return !job.featuredUntil || new Date(job.featuredUntil).getTime() > Date.now();
}

export function CompanyMark({ name, logoUrl, size = 44 }: { name: string; logoUrl?: string | null; size?: number }) {
  const hue = monogramHue(name);
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-card text-[15px] font-semibold"
      style={{
        width: size,
        height: size,
        ...(logoUrl ? {} : { color: `hsl(${hue} 35% 32%)`, background: `hsl(${hue} 30% 95%)` }),
      }}
      aria-hidden="true"
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" className="h-full w-full object-contain p-1" loading="lazy" />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </span>
  );
}

/**
 * One listing as a dense, scannable row — the classifieds heritage of a job
 * board. Rows sit inside a single panel separated by rules; the whole row is
 * the link. Promoted rows get a saffron edge and label, nothing louder.
 */
export default function LiveJobCard({ job, now }: { job: LiveJob; now?: Date }) {
  const company = companyOf(job);
  const salary = formatSalary(job.salaryMin, job.salaryMax);
  const promoted = promotedNow(job);
  const fresh = isNew(job.createdAt, now);
  const place = job.jobType === "REMOTE" || job.city === "Remote" ? "Remote" : job.city;
  const via = sourceName(job.source);

  return (
    <article
      className={`group relative flex gap-4 px-4 py-4 transition-colors hover:bg-surface/60 sm:px-5 ${
        promoted ? "bg-accent-soft shadow-[inset_3px_0_0_var(--accent)]" : ""
      }`}
    >
      <CompanyMark name={company} logoUrl={job.companyLogoUrl} />

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-[16px] font-semibold leading-snug text-foreground">
            <Link href={`/jobs/${job.id}`} className="outline-none after:absolute after:inset-0 group-hover:text-primary">
              {job.title}
            </Link>
          </h3>
          <span className="tabular shrink-0 pt-0.5 text-[13px] text-muted">{timeAgo(job.createdAt, now)}</span>
        </div>

        <p className="mt-0.5 text-[14px] text-muted">
          <span className="font-medium text-foreground">{company}</span>
          {job.recruiter.recruiterVerified && !job.source && (
            <svg className="ml-1 inline h-3.5 w-3.5 -translate-y-px text-success" viewBox="0 0 16 16" fill="currentColor" aria-label="Verified employer" role="img"><path d="M8 0l2 1.6 2.5-.2.7 2.4 2.1 1.4-.9 2.4.9 2.4-2.1 1.4-.7 2.4-2.5-.2L8 16l-2-1.6-2.5.2-.7-2.4L.7 10.8l.9-2.4-.9-2.4 2.1-1.4.7-2.4 2.5.2zM6.9 10.9l4.6-4.6-1-1-3.6 3.6-1.6-1.6-1 1z"/></svg>
          )}
          {place === "Remote" ? ", remote" : ` in ${place}`}
          {job.jobType !== "REMOTE" && `, ${(JOB_TYPE_LABEL[job.jobType] ?? job.jobType).toLowerCase()}`}
          {`, ${(LEVEL_LABEL[job.experienceLevel] ?? job.experienceLevel).toLowerCase()}`}
        </p>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {promoted && (
            <span className="rounded bg-accent px-1.5 py-px text-[12px] font-semibold text-white">Promoted</span>
          )}
          {fresh && !promoted && (
            <span className="rounded border border-success/40 px-1.5 py-px text-[12px] font-medium text-success">New</span>
          )}
          {salary && <span className="tabular text-[13px] font-semibold text-foreground">{salary}</span>}
          <ul className="flex flex-wrap gap-1.5" aria-label="Skills">
            {job.skills.slice(0, 4).map((s) => (
              <li key={s} className="rounded bg-surface px-1.5 py-px text-[12px] text-muted">{s}</li>
            ))}
          </ul>
          {via && <span className="text-[12px] text-muted">via {via}</span>}
        </div>
      </div>
    </article>
  );
}

/** The panel that rows live in. */
export function JobList({ children, label }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="panel divide-y divide-rule overflow-hidden" role="list" aria-label={label}>
      {children}
    </div>
  );
}
