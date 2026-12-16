import { describe, it, expect } from "vitest";
import { addMonths, computePlanChange, tierForEnquiry, validatePlanChange } from "@/lib/planChange";

const now = new Date(2026, 11, 16, 12); // 16 Dec 2026
const free = { tier: "FREE" as const, subscriptionExpiry: null };

describe("validatePlanChange", () => {
  it("accepts the common cases", () => {
    expect(validatePlanChange({ tier: "PRO", durationMonths: 3 })).toBeNull();
    expect(validatePlanChange({ tier: "ENTERPRISE", durationMonths: 12, seats: 5 })).toBeNull();
    expect(validatePlanChange({ tier: "FREE" })).toBeNull();
  });

  it("rejects bad plans, durations and seats", () => {
    expect(validatePlanChange({ tier: "GOLD" as never, durationMonths: 1 })).toMatch(/Choose a plan/);
    expect(validatePlanChange({ tier: "PRO" })).toMatch(/duration/);
    expect(validatePlanChange({ tier: "PRO", durationMonths: 0 })).toMatch(/duration/);
    expect(validatePlanChange({ tier: "PRO", durationMonths: 61 })).toMatch(/duration/);
    expect(validatePlanChange({ tier: "PRO", durationMonths: 1.5 })).toMatch(/duration/);
    expect(validatePlanChange({ tier: "ENTERPRISE", durationMonths: 1, seats: 0 })).toMatch(/Seats/);
    expect(validatePlanChange({ tier: "ENTERPRISE", durationMonths: 1, seats: 51 })).toMatch(/Seats/);
  });
});

describe("addMonths", () => {
  it("clamps to the end of shorter months", () => {
    expect(addMonths(new Date(2027, 0, 31), 1)).toEqual(new Date(2027, 1, 28));
    expect(addMonths(new Date(2028, 0, 31), 1)).toEqual(new Date(2028, 1, 29));
    expect(addMonths(new Date(2026, 11, 16), 3)).toEqual(new Date(2027, 2, 16));
  });
});

describe("computePlanChange", () => {
  it("grants Pro from today: premium listings only", () => {
    expect(computePlanChange(now, free, { tier: "PRO", durationMonths: 1 })).toEqual({
      tier: "PRO", hasCvAccess: false, maxRecruiterSeats: 1, accountManagerName: null,
      subscriptionExpiry: new Date(2027, 0, 16, 12),
    });
  });

  it("grants Enterprise with CV access, default 3 seats and a trimmed manager name", () => {
    const r = computePlanChange(now, free, { tier: "ENTERPRISE", durationMonths: 12, accountManagerName: "  Sara  " });
    expect(r).toMatchObject({ tier: "ENTERPRISE", hasCvAccess: true, maxRecruiterSeats: 3, accountManagerName: "Sara" });
    expect(r.subscriptionExpiry).toEqual(new Date(2027, 11, 16, 12));
  });

  it("adds a renewal onto the time left on the same plan", () => {
    const current = { tier: "PRO" as const, subscriptionExpiry: new Date(2027, 0, 10) };
    expect(computePlanChange(now, current, { tier: "PRO", durationMonths: 3 }).subscriptionExpiry).toEqual(new Date(2027, 3, 10));
  });

  it("starts today when the plan has already lapsed or is switching", () => {
    const lapsed = { tier: "PRO" as const, subscriptionExpiry: new Date(2026, 10, 1) };
    expect(computePlanChange(now, lapsed, { tier: "PRO", durationMonths: 1 }).subscriptionExpiry).toEqual(new Date(2027, 0, 16, 12));
    const pro = { tier: "PRO" as const, subscriptionExpiry: new Date(2027, 5, 1) };
    expect(computePlanChange(now, pro, { tier: "ENTERPRISE", durationMonths: 1 }).subscriptionExpiry).toEqual(new Date(2027, 0, 16, 12));
  });

  it("moves to Free and revokes every paid extra", () => {
    const ent = { tier: "ENTERPRISE" as const, subscriptionExpiry: new Date(2027, 5, 1) };
    expect(computePlanChange(now, ent, { tier: "FREE" })).toEqual({
      tier: "FREE", hasCvAccess: false, maxRecruiterSeats: 1, subscriptionExpiry: null, accountManagerName: null,
    });
  });
});

it("maps a Contact sales enquiry to the plan it asks for", () => {
  expect(tierForEnquiry("PREMIUM")).toBe("PRO");
  expect(tierForEnquiry("ENTERPRISE")).toBe("ENTERPRISE");
});
