/**
 * Plan changes made by an admin: grant Pro or Enterprise, extend, or move an
 * employer back to Free. Pure logic, no database, so it is easy to test.
 */
import { downgradeFields } from "./subscriptionExpiry";

export type PlanTier = "FREE" | "PRO" | "ENTERPRISE";

export const PLAN_DURATIONS = [1, 3, 6, 12] as const;
export const DEFAULT_ENTERPRISE_SEATS = 3;
export const MAX_SEATS = 50;
export const MAX_DURATION_MONTHS = 60;

export interface PlanChangeInput {
  tier: PlanTier;
  /** Required for PRO and ENTERPRISE: 1–60. */
  durationMonths?: number;
  /** ENTERPRISE only: 1–50, default 3. */
  seats?: number;
  /** ENTERPRISE only. */
  accountManagerName?: string | null;
}

export interface CurrentPlan {
  tier: PlanTier;
  subscriptionExpiry: Date | null;
}

export interface PlanFields {
  tier: PlanTier;
  hasCvAccess: boolean;
  maxRecruiterSeats: number;
  subscriptionExpiry: Date | null;
  accountManagerName: string | null;
}

/** Returns an error message, or null if the change is valid. */
export function validatePlanChange(input: Partial<PlanChangeInput>): string | null {
  if (input.tier !== "FREE" && input.tier !== "PRO" && input.tier !== "ENTERPRISE") {
    return "Choose a plan: Free, Pro or Enterprise.";
  }
  if (input.tier === "FREE") return null;
  const months = input.durationMonths;
  if (typeof months !== "number" || !Number.isInteger(months) || months < 1 || months > MAX_DURATION_MONTHS) {
    return `Choose a duration of 1 to ${MAX_DURATION_MONTHS} months.`;
  }
  if (input.tier === "ENTERPRISE" && input.seats !== undefined) {
    if (typeof input.seats !== "number" || !Number.isInteger(input.seats) || input.seats < 1 || input.seats > MAX_SEATS) {
      return `Seats must be between 1 and ${MAX_SEATS}.`;
    }
  }
  if (input.accountManagerName != null && typeof input.accountManagerName !== "string") {
    return "Account manager must be a name.";
  }
  return null;
}

/** Adds calendar months, clamping to the month's last day (31 Jan + 1 → 28/29 Feb). */
export function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return d;
}

/**
 * The employer's plan fields after the change.
 * Renewing the same paid plan adds the months onto the time still left;
 * switching plans starts the new period today.
 */
export function computePlanChange(now: Date, current: CurrentPlan, input: PlanChangeInput): PlanFields {
  if (input.tier === "FREE") return downgradeFields();

  const stillRunning =
    current.tier === input.tier && current.subscriptionExpiry !== null && current.subscriptionExpiry > now;
  const start = stillRunning ? current.subscriptionExpiry! : now;
  const subscriptionExpiry = addMonths(start, input.durationMonths!);

  if (input.tier === "PRO") {
    return { tier: "PRO", hasCvAccess: false, maxRecruiterSeats: 1, subscriptionExpiry, accountManagerName: null };
  }
  const name = input.accountManagerName?.trim();
  return {
    tier: "ENTERPRISE",
    hasCvAccess: true,
    maxRecruiterSeats: input.seats ?? DEFAULT_ENTERPRISE_SEATS,
    subscriptionExpiry,
    accountManagerName: name ? name.slice(0, 80) : null,
  };
}

/** Maps a "Contact sales" enquiry kind to the plan it asks for. */
export function tierForEnquiry(kind: "PREMIUM" | "ENTERPRISE"): "PRO" | "ENTERPRISE" {
  return kind === "ENTERPRISE" ? "ENTERPRISE" : "PRO";
}

export const PLAN_LABEL: Record<PlanTier, string> = { FREE: "Free", PRO: "Pro", ENTERPRISE: "Enterprise" };
