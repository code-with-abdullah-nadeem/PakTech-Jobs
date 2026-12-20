import type { RawFeedJob } from "./normalize";

/**
 * One adapter per feed. Each fetches a public, documented endpoint and maps it
 * to RawFeedJob. Field names were checked against live responses (Dec 2026).
 *
 * Attribution: Remotive, Remote OK, Jobicy and Himalayas all require a credit
 * and a link back, and that Apply goes to their URL. `sourceUrl`/`applyUrl`
 * are therefore always the feed's own page, and the job page credits it.
 */

export type FeedKindName =
  | "GREENHOUSE" | "LEVER" | "ASHBY" | "REMOTIVE" | "REMOTEOK" | "JOBICY" | "HIMALAYAS";

export const FEED_LABELS: Record<FeedKindName, string> = {
  GREENHOUSE: "Greenhouse",
  LEVER: "Lever",
  ASHBY: "Ashby",
  REMOTIVE: "Remotive",
  REMOTEOK: "Remote OK",
  JOBICY: "Jobicy",
  HIMALAYAS: "Himalayas",
};

/** System account that owns every imported job. Not a real company. */
export const FEED_USER_EMAIL = "feeds@paktechjobs.com";

/**
 * Aggregators whose terms forbid passing their jobs on to Google Jobs etc.
 * Pages for these listings are noindex and carry no JobPosting schema.
 */
export const NO_REDISTRIBUTION: ReadonlySet<string> = new Set(["REMOTIVE", "REMOTEOK", "JOBICY", "HIMALAYAS"]);

/** ATS feeds need a board token; aggregators don't. */
export const NEEDS_IDENTIFIER: ReadonlySet<string> = new Set(["GREENHOUSE", "LEVER", "ASHBY"]);

const UA = "PakTechJobsBot/1.0 (+https://www.paktechjobs.com/about)";

async function getJson<T>(url: string, timeoutMs = 25000): Promise<T> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} from ${new URL(url).host}`);
  return (await res.json()) as T;
}

const date = (v: unknown): Date | null => {
  if (v === null || v === undefined || v === "") return null;
  const d = typeof v === "number" ? new Date(v < 1e12 ? v * 1000 : v) : new Date(String(v));
  return isNaN(d.getTime()) ? null : d;
};

// ─── ATS boards ──────────────────────────────────────────────────────────────

interface GreenhouseJob {
  id: number; title: string; absolute_url: string; content?: string;
  location?: { name?: string }; first_published?: string; updated_at?: string;
  company_name?: string; offices?: { name?: string }[];
  metadata?: { name: string; value: unknown }[];
}

async function greenhouse(token: string, label: string): Promise<RawFeedJob[]> {
  const data = await getJson<{ jobs: GreenhouseJob[] }>(
    `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs?content=true`
  );
  return data.jobs.map((j) => {
    const loc = j.location?.name ?? "";
    const employment = j.metadata?.find((m) => /employment type/i.test(m.name))?.value;
    return {
      externalId: `${token}:${j.id}`,
      title: j.title,
      company: j.company_name || label,
      description: j.content ?? "",
      location: loc,
      locationHints: (j.offices ?? []).map((o) => o.name ?? "").filter(Boolean),
      remote: /remote/i.test(loc),
      applyUrl: j.absolute_url,
      sourceUrl: j.absolute_url,
      postedAt: date(j.first_published ?? j.updated_at),
      employmentType: typeof employment === "string" ? employment : null,
    };
  });
}

interface LeverJob {
  id: string; text: string; hostedUrl: string; applyUrl?: string; description?: string;
  descriptionPlain?: string; additional?: string; lists?: { text: string; content: string }[];
  categories?: { location?: string; commitment?: string; allLocations?: string[] };
  country?: string; workplaceType?: string; createdAt?: number;
}

async function lever(token: string, label: string): Promise<RawFeedJob[]> {
  const data = await getJson<LeverJob[]>(
    `https://api.lever.co/v0/postings/${encodeURIComponent(token)}?mode=json`
  );
  return data.map((j) => ({
    externalId: `${token}:${j.id}`,
    title: j.text,
    company: label,
    description: [
      j.description ?? j.descriptionPlain ?? "",
      ...(j.lists ?? []).map((l) => `<h3>${l.text}</h3><ul>${l.content}</ul>`),
      j.additional ?? "",
    ].join("\n"),
    location: j.categories?.location ?? "",
    locationHints: [...(j.categories?.allLocations ?? []), j.country ?? ""].filter(Boolean),
    remote: j.workplaceType === "remote",
    applyUrl: j.applyUrl ?? j.hostedUrl,
    sourceUrl: j.hostedUrl,
    postedAt: date(j.createdAt),
    employmentType: j.categories?.commitment ?? null,
  }));
}

interface AshbyJob {
  id: string; title: string; location?: string; employmentType?: string; isRemote?: boolean;
  isListed?: boolean; jobUrl: string; applyUrl?: string; descriptionHtml?: string;
  publishedAt?: string; secondaryLocations?: { location?: string }[];
  address?: { postalAddress?: { addressCountry?: string; addressLocality?: string } };
}

async function ashby(token: string, label: string): Promise<RawFeedJob[]> {
  const data = await getJson<{ jobs: AshbyJob[] }>(
    `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(token)}`
  );
  return data.jobs
    .filter((j) => j.isListed !== false)
    .map((j) => ({
      externalId: `${token}:${j.id}`,
      title: j.title,
      company: label,
      description: j.descriptionHtml ?? "",
      location: j.location ?? "",
      locationHints: [
        ...(j.secondaryLocations ?? []).map((s) => s.location ?? ""),
        j.address?.postalAddress?.addressCountry ?? "",
        j.address?.postalAddress?.addressLocality ?? "",
      ].filter(Boolean),
      remote: j.isRemote === true,
      applyUrl: j.applyUrl ?? j.jobUrl,
      sourceUrl: j.jobUrl,
      postedAt: date(j.publishedAt),
      employmentType: j.employmentType ?? null,
    }));
}

// ─── Aggregators ─────────────────────────────────────────────────────────────

interface RemotiveJob {
  id: number; url: string; title: string; company_name: string; company_logo?: string;
  tags?: string[]; job_type?: string; publication_date?: string;
  candidate_required_location?: string; description?: string;
}

async function remotive(category: string): Promise<RawFeedJob[]> {
  const data = await getJson<{ jobs: RemotiveJob[] }>(
    `https://remotive.com/api/remote-jobs?category=${encodeURIComponent(category || "software-dev")}&limit=150`
  );
  return data.jobs.map((j) => ({
    externalId: String(j.id),
    title: j.title,
    company: j.company_name,
    companyLogoUrl: j.company_logo ?? null,
    description: j.description ?? "",
    location: "Remote",
    locationHints: [j.candidate_required_location ?? ""].filter(Boolean),
    remote: true,
    applyUrl: j.url,
    sourceUrl: j.url,
    postedAt: date(j.publication_date),
    tags: j.tags ?? [],
    employmentType: j.job_type ?? null,
  }));
}

interface RemoteOkJob {
  id?: string; slug?: string; position?: string; company?: string; company_logo?: string;
  logo?: string; tags?: string[]; description?: string; location?: string; url?: string;
  apply_url?: string; date?: string; legal?: string;
}

async function remoteok(tag: string): Promise<RawFeedJob[]> {
  const url = tag ? `https://remoteok.com/api?tag=${encodeURIComponent(tag)}` : "https://remoteok.com/api";
  const data = await getJson<RemoteOkJob[]>(url);
  // Element 0 is the legal notice, not a job.
  return data
    .filter((j) => j.id && j.position)
    .map((j) => ({
      externalId: String(j.id),
      title: j.position!,
      company: j.company ?? "",
      companyLogoUrl: j.company_logo || j.logo || null,
      description: j.description ?? "",
      location: "Remote",
      locationHints: [j.location ?? ""].filter(Boolean),
      remote: true,
      // Remote OK's terms: link back to their page.
      applyUrl: j.url ?? j.apply_url ?? "",
      sourceUrl: j.url ?? null,
      postedAt: date(j.date),
      tags: j.tags ?? [],
    }));
}

interface JobicyJob {
  id: number; url: string; jobTitle: string; companyName: string; companyLogo?: string;
  jobIndustry?: string[]; jobType?: string[]; jobGeo?: string; jobLevel?: string;
  jobDescription?: string; pubDate?: string; expiryDate?: string;
}

async function jobicy(industry: string): Promise<RawFeedJob[]> {
  const data = await getJson<{ jobs: JobicyJob[] }>(
    `https://jobicy.com/api/v2/remote-jobs?count=100&industry=${encodeURIComponent(industry || "dev")}`
  );
  return data.jobs.map((j) => ({
    externalId: String(j.id),
    title: j.jobTitle,
    company: j.companyName,
    companyLogoUrl: j.companyLogo ?? null,
    description: j.jobDescription ?? "",
    location: "Remote",
    locationHints: [j.jobGeo ?? ""].filter(Boolean),
    remote: true,
    applyUrl: j.url,
    sourceUrl: j.url,
    postedAt: date(j.pubDate),
    expiresAt: date(j.expiryDate),
    employmentType: (j.jobType ?? []).join(" "),
    seniority: j.jobLevel ?? null,
  }));
}

interface HimalayasJob {
  title: string; companyName: string; companyLogo?: string; employmentType?: string;
  seniority?: string[]; locationRestrictions?: string[]; categories?: string[];
  description?: string; pubDate?: number | string; expiryDate?: number | string;
  applicationLink: string; guid: string;
}

/** `identifier` is a country name for the search endpoint; default Pakistan. */
async function himalayas(country: string): Promise<RawFeedJob[]> {
  const out: RawFeedJob[] = [];
  // Search pages are 20 long; five pages keeps a run well under a minute.
  for (let page = 1; page <= 5; page++) {
    const data = await getJson<{ jobs: HimalayasJob[] }>(
      `https://himalayas.app/jobs/api/search?country=${encodeURIComponent(country || "Pakistan")}&page=${page}`
    );
    for (const j of data.jobs) {
      out.push({
        externalId: j.guid,
        title: j.title,
        company: j.companyName,
        companyLogoUrl: j.companyLogo || null,
        description: j.description ?? "",
        location: "Remote",
        // An unrestricted Himalayas job is open worldwide.
        locationHints: (j.locationRestrictions?.length ? j.locationRestrictions : ["Worldwide"]),
        remote: true,
        applyUrl: j.applicationLink,
        sourceUrl: j.guid,
        postedAt: date(j.pubDate),
        expiresAt: date(j.expiryDate),
        tags: j.categories ?? [],
        employmentType: j.employmentType ?? null,
        seniority: j.seniority?.[0] ?? null,
      });
    }
    if (data.jobs.length < 20) break;
  }
  return out;
}

export async function fetchFeed(kind: FeedKindName, identifier: string, label: string): Promise<RawFeedJob[]> {
  switch (kind) {
    case "GREENHOUSE": return greenhouse(identifier, label);
    case "LEVER": return lever(identifier, label);
    case "ASHBY": return ashby(identifier, label);
    case "REMOTIVE": return remotive(identifier);
    case "REMOTEOK": return remoteok(identifier);
    case "JOBICY": return jobicy(identifier);
    case "HIMALAYAS": return himalayas(identifier);
  }
}

/** Sensible starting set — all verified live. Admins can add more boards. */
export const DEFAULT_FEEDS: { kind: FeedKindName; identifier: string; label: string; requirePakistanEligible: boolean }[] = [
  { kind: "HIMALAYAS", identifier: "Pakistan", label: "Himalayas — open to Pakistan", requirePakistanEligible: false },
  { kind: "GREENHOUSE", identifier: "gomotive", label: "Motive", requirePakistanEligible: true },
  { kind: "GREENHOUSE", identifier: "careem", label: "Careem", requirePakistanEligible: true },
  { kind: "REMOTIVE", identifier: "software-dev", label: "Remotive — software dev", requirePakistanEligible: true },
  { kind: "JOBICY", identifier: "dev", label: "Jobicy — engineering", requirePakistanEligible: true },
  { kind: "REMOTEOK", identifier: "dev", label: "Remote OK — dev", requirePakistanEligible: true },
];
