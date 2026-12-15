/**
 * Pure helpers that turn a raw listing from any feed into the shape a JobPost
 * needs. No network, no Prisma — every rule here is unit-tested.
 */

export type JobTypeValue = "FULL_TIME" | "REMOTE" | "CONTRACT" | "INTERNSHIP" | "PART_TIME";
export type ExperienceValue = "JUNIOR" | "MID" | "SENIOR" | "LEAD";

/** What every adapter produces. */
export interface RawFeedJob {
  externalId: string;
  title: string;
  company: string;
  companyLogoUrl?: string | null;
  /** HTML or plain text. */
  description: string;
  /** Free-text location as the feed gives it, e.g. "Hybrid - Lahore". */
  location: string;
  /** Extra hints: country codes, location restrictions, workplace type. */
  locationHints?: string[];
  remote?: boolean;
  applyUrl: string;
  sourceUrl?: string | null;
  postedAt?: Date | null;
  expiresAt?: Date | null;
  tags?: string[];
  employmentType?: string | null;
  seniority?: string | null;
}

export interface NormalizedJob {
  externalId: string;
  title: string;
  companyName: string;
  companyLogoUrl: string | null;
  description: string;
  location: string;
  city: string;
  skills: string[];
  category: string[];
  jobType: JobTypeValue;
  experienceLevel: ExperienceValue;
  salaryMin: number;
  salaryMax: number;
  applyUrl: string;
  sourceUrl: string | null;
  postedAt: Date;
  expiresAt: Date;
  /** Emails the employer published inside the ad — candidates for outreach. */
  contactEmails: string[];
}

// ─── Text ────────────────────────────────────────────────────────────────────

const ENTITIES: Record<string, string> = {
  "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'",
  "&nbsp;": " ", "&ndash;": "–", "&mdash;": "—", "&rsquo;": "’", "&lsquo;": "‘",
  "&ldquo;": "“", "&rdquo;": "”", "&hellip;": "…", "&bull;": "•",
};

export function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&[a-z]+;/gi, (m) => ENTITIES[m.toLowerCase()] ?? m);
}

/**
 * HTML → readable plain text that keeps paragraph and list structure, so the
 * job page (which renders description with whitespace-pre-line) stays legible.
 * Greenhouse double-encodes its HTML, hence the decode-first pass.
 */
export function htmlToText(input: string): string {
  if (!input) return "";
  let s = input.includes("&lt;") ? decodeEntities(input) : input;
  s = s
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<\/(p|div|h[1-6]|ul|ol|li|section|tr)>/gi, "\n")
    .replace(/<(p|div|h[1-6]|ul|ol|section|tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  s = decodeEntities(s)
    .replace(/ /g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n");
  return s.trim();
}

// ─── Location ────────────────────────────────────────────────────────────────

const PK_CITIES = [
  "Lahore", "Karachi", "Islamabad", "Rawalpindi", "Faisalabad", "Peshawar",
  "Multan", "Quetta", "Sialkot", "Hyderabad", "Gujranwala",
] as const;

/** First Pakistani city named in the text, else null. */
export function detectPkCity(text: string): string | null {
  const t = text.toLowerCase();
  for (const c of PK_CITIES) if (t.includes(c.toLowerCase())) return c;
  return null;
}

const OPEN_TO_ALL = /\b(worldwide|anywhere|global(ly)?|international|all countries|no restrictions?)\b/i;
const OPEN_REGION = /\b(apac|asia|south asia|gmt\s*\+\s*[3-6]|utc\s*\+\s*[3-6])\b/i;
const PK_NAME = /\b(pakistan|pk)\b/i;

/**
 * Can someone in Pakistan apply? True when the listing is in a Pakistani city,
 * names Pakistan, or is remote and open worldwide / to Asia. A remote role
 * restricted to "USA" or "Europe" is not.
 */
export function isPakistanEligible(job: Pick<RawFeedJob, "location" | "locationHints" | "remote">): boolean {
  const all = [job.location, ...(job.locationHints ?? [])].filter(Boolean).join(" | ");
  if (detectPkCity(all) || PK_NAME.test(all)) return true;
  if (!job.remote && !/remote/i.test(all)) return false;
  // Remote with no restriction at all counts as worldwide.
  const restrictions = (job.locationHints ?? []).filter((h) => h && !/^remote$/i.test(h.trim()));
  if (restrictions.length === 0 && /^\s*(remote)?\s*$/i.test(job.location)) return true;
  return OPEN_TO_ALL.test(all) || OPEN_REGION.test(all);
}

// ─── Relevance ───────────────────────────────────────────────────────────────

const TECH_TITLE = new RegExp(
  [
    "engineer", "developer", "programmer", "devops", "\\bsre\\b", "architect",
    "data (scientist|analyst|engineer)", "machine learning", "\\bml\\b", "\\bai\\b",
    "software", "frontend", "front-end", "backend", "back-end", "full.?stack",
    "\\bqa\\b", "quality assurance", "\\bsqa\\b", "test automation", "security",
    "cloud", "\\bios\\b", "android", "mobile", "flutter", "\\breact\\b", "\\bnode", "python",
    "\\bjava\\b", "golang", "\\.net", "php", "laravel", "wordpress", "shopify",
    "ui/ux", "ux designer", "product designer", "ui designer", "product manager",
    "technical", "it support", "sysadmin", "system administrator", "network",
    "database", "\\bdba\\b", "blockchain", "web3", "game developer", "\\bunity\\b",
    "salesforce", "\\berp\\b", "\\bsap\\b", "scrum master", "tech lead", "\\bcto\\b",
  ].join("|"),
  "i"
);

const NON_TECH_TITLE = /\b(inside sales|sales (executive|representative|associate|manager|contractor|development)|business development|account (executive|manager)|marketing (manager|specialist|executive)|telesales|customer (service|support) (representative|agent)|chat (specialist|agent)|(?<!device |kernel |linux )driver(?! (engineer|developer))|accountant|recruiter|cashier|nurse|teacher|(video|ad|content|copy|photo)\s+editor|ugc|video (producer|creator)|content (writer|creator))\b/i;

export function isTechRole(title: string): boolean {
  if (NON_TECH_TITLE.test(title)) return false;
  return TECH_TITLE.test(title);
}

// ─── Classification ──────────────────────────────────────────────────────────

/** Canonical skill label → patterns that indicate it. Order = display order. */
const SKILLS: [string, RegExp][] = [
  ["React", /\breact(\.js|js)?\b(?!\s*native)/i],
  ["React Native", /\breact[\s-]?native\b/i],
  ["Next.js", /\bnext\.?js\b/i],
  ["Vue", /\bvue(\.js|js)?\b/i],
  ["Angular", /\bangular\b/i],
  ["TypeScript", /\btypescript\b/i],
  ["JavaScript", /\bjavascript\b/i],
  ["Node.js", /\bnode(\.js|js)?\b/i],
  ["Python", /\bpython\b/i],
  ["Django", /\bdjango\b/i],
  ["FastAPI", /\bfastapi\b/i],
  ["Java", /\bjava\b(?!script)/i],
  ["Spring", /\bspring( boot)?\b/i],
  ["Go", /\b(golang|go lang)\b/i],
  ["C#", /c#|\.net\b|dotnet/i],
  ["PHP", /\bphp\b/i],
  ["Laravel", /\blaravel\b/i],
  ["Ruby", /\bruby\b|\brails\b/i],
  ["Kotlin", /\bkotlin\b/i],
  ["Swift", /\bswift\b/i],
  ["Flutter", /\bflutter\b/i],
  ["AWS", /\baws\b|amazon web services/i],
  ["GCP", /\bgcp\b|google cloud/i],
  ["Azure", /\bazure\b/i],
  ["Docker", /\bdocker\b/i],
  ["Kubernetes", /\bkubernetes\b|\bk8s\b/i],
  ["Terraform", /\bterraform\b/i],
  ["PostgreSQL", /\bpostgres(ql)?\b/i],
  ["MySQL", /\bmysql\b/i],
  ["MongoDB", /\bmongo(db)?\b/i],
  ["Redis", /\bredis\b/i],
  ["GraphQL", /\bgraphql\b/i],
  ["Machine Learning", /machine learning|\bml\b/i],
  ["LLMs", /\bllms?\b|large language model|genai|generative ai/i],
  ["Data Engineering", /data engineer|\betl\b|airflow|spark\b/i],
  ["Figma", /\bfigma\b/i],
  ["Selenium", /\bselenium\b|cypress|playwright/i],
];

export function extractSkills(text: string, tags: string[] = [], max = 8): string[] {
  const out: string[] = [];
  const hay = `${text} ${tags.join(" ")}`;
  for (const [label, re] of SKILLS) {
    if (re.test(hay)) out.push(label);
    if (out.length >= max) break;
  }
  return out;
}

const CATEGORY_RULES: [string, RegExp][] = [
  ["frontend", /front.?end|react\b|vue|angular|ui engineer/i],
  ["backend", /back.?end|node|django|laravel|spring|golang|api engineer|php|\.net/i],
  ["fullstack", /full.?stack|mern/i],
  ["mobile", /mobile|ios|android|flutter|react native/i],
  ["ai-ml", /\bai\b|machine learning|\bml\b|data scien|llm|computer vision|nlp/i],
  ["data", /data (engineer|analyst)|analytics|\bbi\b|etl/i],
  ["devops", /devops|\bsre\b|cloud|platform engineer|infrastructure|kubernetes/i],
  ["security", /security|cyber|pentest|soc analyst/i],
  ["qa", /\bqa\b|\bsqa\b|quality assurance|test(ing)? (engineer|automation)/i],
  ["design", /design(er)?|ui\/ux|\bux\b/i],
  ["product", /product manager|product owner|scrum/i],
];

export function categorize(title: string, skills: string[]): string[] {
  const hay = `${title} ${skills.join(" ")}`;
  const cats = CATEGORY_RULES.filter(([, re]) => re.test(hay)).map(([c]) => c);
  return cats.length > 0 ? cats.slice(0, 3) : ["engineering"];
}

export function inferExperience(title: string, seniority?: string | null): ExperienceValue {
  const t = `${title} ${seniority ?? ""}`.toLowerCase();
  if (/\b(lead|principal|staff|head of|director|manager|architect|vp\b|cto)\b/.test(t)) return "LEAD";
  if (/\b(senior|sr\.?)\b/.test(t)) return "SENIOR";
  if (/\b(junior|jr\.?|intern|internship|graduate|trainee|entry|associate)\b/.test(t)) return "JUNIOR";
  return "MID";
}

export function inferJobType(job: Pick<RawFeedJob, "title" | "employmentType" | "remote" | "location">): JobTypeValue {
  const t = `${job.title} ${job.employmentType ?? ""}`.toLowerCase();
  if (/intern/.test(t)) return "INTERNSHIP";
  if (/contract|freelance|contractor|temporary/.test(t)) return "CONTRACT";
  if (/part.?time/.test(t)) return "PART_TIME";
  if (job.remote || /^\s*remote\b/i.test(job.location)) return "REMOTE";
  return "FULL_TIME";
}

// ─── Emails ──────────────────────────────────────────────────────────────────

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}/gi;
const JUNK_EMAIL = /(noreply|no-reply|donotreply|example\.com|sentry|wixpress|\.png$|\.jpg$|\.svg$|\.webp$|privacy@|gdpr@|abuse@|legal@|security@|support@greenhouse|@greenhouse\.io|@lever\.co|@ashbyhq\.com|@remotive|@himalayas|@jobicy|@remoteok)/i;

/** Plausible hiring addresses present in a block of text, lowercased and de-duped. */
export function extractEmails(text: string): string[] {
  const found = new Set<string>();
  for (const m of decodeEntities(text).match(EMAIL_RE) ?? []) {
    const e = m.toLowerCase().replace(/\.+$/, "");
    if (!JUNK_EMAIL.test(e)) found.add(e);
  }
  return [...found];
}

const HIRING_PREFIX = /^(hr|careers?|jobs?|recruit(ment|ing|er)?|talent|people|hiring|resume|cv|apply|work)[._-]?/i;
const GENERIC_PREFIX = /^(info|contact|hello|hi|team|admin|office|business|sales|inquiry|inquiries|enquiry|enquiries|services|support|marketing|connect)[._-]?/i;

/** Higher is a better outreach target. Hiring inboxes beat generic ones. */
export function emailPriority(email: string): number {
  const local = email.split("@")[0];
  if (HIRING_PREFIX.test(local)) return 3;
  if (GENERIC_PREFIX.test(local)) return 1;
  return 2; // a named person
}

const FREE_MAIL = /@(gmail|yahoo|hotmail|outlook|live|icloud|aol|proton(mail)?|ymail)\./i;
export function isFreeMailbox(email: string): boolean {
  return FREE_MAIL.test(email);
}

export function domainOf(urlOrEmail: string): string | null {
  try {
    const host = urlOrEmail.includes("@") && !urlOrEmail.includes("/")
      ? urlOrEmail.split("@")[1]
      : new URL(urlOrEmail.startsWith("http") ? urlOrEmail : `https://${urlOrEmail}`).hostname;
    return host.toLowerCase().replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

// ─── Assemble ────────────────────────────────────────────────────────────────

const DAY = 24 * 60 * 60 * 1000;
/** Feeds rarely give an expiry; listings drop off after this unless re-seen. */
export const DEFAULT_LISTING_DAYS = 30;

export function normalizeJob(raw: RawFeedJob, now: Date): NormalizedJob {
  const text = htmlToText(raw.description);
  const hints = [raw.location, ...(raw.locationHints ?? [])].join(" ");
  const city = detectPkCity(hints) ?? (raw.remote || /remote/i.test(hints) ? "Remote" : "Pakistan");
  const skills = extractSkills(`${raw.title}\n${text}`, raw.tags ?? []);
  const postedAt = raw.postedAt && !isNaN(raw.postedAt.getTime()) && raw.postedAt <= now ? raw.postedAt : now;
  const fallbackExpiry = new Date(now.getTime() + DEFAULT_LISTING_DAYS * DAY);
  const expiresAt = raw.expiresAt && raw.expiresAt > now && raw.expiresAt < new Date(now.getTime() + 90 * DAY)
    ? raw.expiresAt
    : fallbackExpiry;

  return {
    externalId: raw.externalId,
    title: decodeEntities(raw.title).trim().slice(0, 200),
    companyName: decodeEntities(raw.company).trim().slice(0, 120) || "Undisclosed company",
    companyLogoUrl: raw.companyLogoUrl || null,
    description: text.slice(0, 20000),
    location: (raw.location || city).slice(0, 160),
    city,
    skills: skills.length > 0 ? skills : ["Software Engineering"],
    category: categorize(raw.title, skills),
    jobType: inferJobType(raw),
    experienceLevel: inferExperience(raw.title, raw.seniority),
    // Feeds almost never carry PKR ranges; 0/0 renders as "Not disclosed".
    salaryMin: 0,
    salaryMax: 0,
    applyUrl: raw.applyUrl,
    sourceUrl: raw.sourceUrl ?? null,
    postedAt,
    expiresAt,
    contactEmails: extractEmails(`${raw.description}`),
  };
}
