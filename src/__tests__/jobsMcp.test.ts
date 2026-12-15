import { describe, it, expect, vi } from "vitest";
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
import { buildSearchWhere, clampPage, MAX_PAGE, shareableWhere } from "@/lib/mcp/jobsData";

describe("jobs MCP data rules", () => {
  it("never exposes listings from aggregators whose terms forbid redistribution", () => {
    const where = JSON.stringify(shareableWhere(new Date("2026-12-15")));
    for (const src of ["REMOTIVE", "REMOTEOK", "JOBICY", "HIMALAYAS"]) expect(where).toContain(src);
    expect(where).toContain('"notIn"');
    expect(where).toContain('"isClosed":false');
  });

  it("keeps the shareable filter when other filters are added", () => {
    const where = buildSearchWhere({ query: "react", city: "Lahore", remote: true });
    expect(JSON.stringify(where)).toContain('"notIn"');
  });

  it("clamps page size and offset", () => {
    expect(clampPage(undefined, undefined)).toEqual({ take: 20, skip: 0 });
    expect(clampPage(10_000, -5)).toEqual({ take: MAX_PAGE, skip: 0 });
    expect(clampPage(0, 3.7)).toEqual({ take: 1, skip: 3 });
  });
});
