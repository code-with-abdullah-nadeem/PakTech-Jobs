/**
 * Pure rules for employer outreach. No DB, no network — unit-tested.
 *
 * Cold email is the one feature here that can damage the whole platform: if
 * Resend flags the account, password resets and application emails stop too.
 * So the defaults are conservative and every limit lives in one place.
 */

export type LeadStatusName =
  | "NEW" | "ACTIVE" | "CONVERTED" | "UNSUBSCRIBED" | "BOUNCED"
  | "COMPLAINED" | "INVALID" | "EXHAUSTED" | "PAUSED";

/** Days to wait after the previous email before the next step. Step 1 is immediate. */
export const SEQUENCE_GAPS_DAYS = [0, 4, 7] as const;
export const MAX_STEPS = SEQUENCE_GAPS_DAYS.length;

export const DEFAULT_DAILY_CAP = 25;
/** Hard ceiling regardless of what an admin types in — protects sender reputation. */
export const ABSOLUTE_DAILY_CAP = 150;

/** Statuses that must never be emailed again. */
export const TERMINAL: ReadonlySet<LeadStatusName> = new Set([
  "CONVERTED", "UNSUBSCRIBED", "BOUNCED", "COMPLAINED", "INVALID", "EXHAUSTED", "PAUSED",
]);

const DAY = 24 * 60 * 60 * 1000;

export interface LeadState {
  status: LeadStatusName;
  step: number;
  lastContactedAt: Date | null;
}

export type LeadDecision =
  | { send: true; step: number }
  | { send: false; reason: "terminal" | "exhausted" | "not_yet_due" };

export function decideLeadSend(lead: LeadState, now: Date): LeadDecision {
  if (TERMINAL.has(lead.status)) return { send: false, reason: "terminal" };
  const next = lead.step + 1;
  if (next > MAX_STEPS) return { send: false, reason: "exhausted" };
  if (lead.step > 0) {
    if (!lead.lastContactedAt) return { send: true, step: next };
    const due = lead.lastContactedAt.getTime() + SEQUENCE_GAPS_DAYS[next - 1] * DAY;
    if (now.getTime() < due) return { send: false, reason: "not_yet_due" };
  }
  return { send: true, step: next };
}

/** When the following step becomes due, or null once the sequence is done. */
export function nextContactAfter(step: number, sentAt: Date): Date | null {
  if (step >= MAX_STEPS) return null;
  return new Date(sentAt.getTime() + SEQUENCE_GAPS_DAYS[step] * DAY);
}

export function clampDailyCap(input: unknown): number {
  const n = typeof input === "number" ? input : Number(input);
  if (!Number.isFinite(n) || n < 0) return DEFAULT_DAILY_CAP;
  return Math.min(Math.floor(n), ABSOLUTE_DAILY_CAP);
}

const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}$/i;
export function isValidEmail(e: string): boolean {
  return EMAIL.test(e.trim()) && e.length <= 254;
}

export interface ImportRow {
  email: string;
  companyName: string | null;
  name: string | null;
}

/**
 * Parses an admin paste: one contact per line, "email, company, name" with the
 * last two optional. Header lines and junk are dropped; duplicates collapse.
 */
export function parseLeadImport(text: string): { rows: ImportRow[]; rejected: string[] } {
  const rows = new Map<string, ImportRow>();
  const rejected: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || /^email\b/i.test(trimmed)) continue;
    const [email, company, name] = trimmed.split(/[,;\t]/).map((s) => s.trim());
    const e = (email ?? "").toLowerCase();
    if (!isValidEmail(e)) { rejected.push(trimmed.slice(0, 120)); continue; }
    const prev = rows.get(e);
    rows.set(e, {
      email: e,
      companyName: company || prev?.companyName || null,
      name: name || prev?.name || null,
    });
  }
  return { rows: [...rows.values()], rejected };
}

/**
 * One conversation per company: when several addresses exist for a domain,
 * only the best one is emailed. Returns leads with the losers filtered out.
 */
export function onePerDomain<T extends { domain: string | null; priority: number }>(
  leads: T[],
  alreadyContactedDomains: ReadonlySet<string>
): T[] {
  const best = new Map<string, T>();
  const out: T[] = [];
  for (const l of leads) {
    if (!l.domain) { out.push(l); continue; }
    if (alreadyContactedDomains.has(l.domain)) continue;
    const cur = best.get(l.domain);
    if (!cur || l.priority > cur.priority) best.set(l.domain, l);
  }
  return [...out, ...best.values()];
}
