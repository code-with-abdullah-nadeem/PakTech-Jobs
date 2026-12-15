/**
 * Presentation helpers shared by every job surface (cards, rows, detail page,
 * emails). Pure and client-safe.
 */

const FEED_NAMES: Record<string, string> = {
  GREENHOUSE: "Greenhouse",
  LEVER: "Lever",
  ASHBY: "Ashby",
  REMOTIVE: "Remotive",
  REMOTEOK: "Remote OK",
  JOBICY: "Jobicy",
  HIMALAYAS: "Himalayas",
};

export interface CompanyBearing {
  companyName?: string | null;
  recruiter?: { name?: string | null; companyName?: string | null } | null;
}

/** Imported jobs carry their own employer name; native ones use the recruiter's. */
export function companyOf(job: CompanyBearing): string {
  return job.companyName || job.recruiter?.companyName || job.recruiter?.name || "Company";
}

export function sourceName(source: string | null | undefined): string | null {
  return source ? FEED_NAMES[source] ?? source : null;
}

const compact = (n: number) =>
  n >= 1000 ? `${Math.round(n / 1000)}k` : String(n);

/** "PKR 150k–250k" · "From PKR 150k" · null when not disclosed (imported jobs). */
export function formatSalary(min: number, max: number): string | null {
  if (!min && !max) return null;
  if (min && max && max > min) return `PKR ${compact(min)}–${compact(max)}`;
  return `From PKR ${compact(min || max)}`;
}

export function timeAgo(date: string | Date, now: Date = new Date()): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const mins = Math.max(0, Math.round((now.getTime() - d.getTime()) / 60000));
  if (mins < 60) return mins <= 1 ? "Just now" : `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.round(days / 7)}w ago`;
  return d.toLocaleDateString("en-PK", { day: "numeric", month: "short" });
}

export function isNew(date: string | Date, now: Date = new Date()): boolean {
  const d = typeof date === "string" ? new Date(date) : date;
  return now.getTime() - d.getTime() < 48 * 60 * 60 * 1000;
}

export const JOB_TYPE_LABEL: Record<string, string> = {
  FULL_TIME: "Full-time",
  REMOTE: "Remote",
  CONTRACT: "Contract",
  INTERNSHIP: "Internship",
  PART_TIME: "Part-time",
};

export const LEVEL_LABEL: Record<string, string> = {
  JUNIOR: "Junior",
  MID: "Mid-level",
  SENIOR: "Senior",
  LEAD: "Lead",
};

/** Deterministic, muted monogram colour per company so rows are scannable. */
export function monogramHue(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}
