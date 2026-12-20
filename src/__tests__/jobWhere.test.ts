import { describe, it, expect } from "vitest";
import { buildJobWhere } from "@/lib/jobWhere";

const where = (qs: string) => buildJobWhere(new URLSearchParams(qs));

describe("buildJobWhere", () => {
  it("always limits to live jobs", () => {
    expect(where("")).toEqual({ isActive: true, isClosed: false });
  });

  it("matches a keyword across title, company, description and skills", () => {
    expect(where("q=React").OR).toHaveLength(4);
  });

  it("filters city case-insensitively", () => {
    expect(where("city=Lahore").city).toEqual({ contains: "Lahore", mode: "insensitive" });
  });

  it("accepts valid enums and ignores invalid ones", () => {
    expect(where("jobType=INTERNSHIP").jobType).toBe("INTERNSHIP");
    expect(where("experienceLevel=JUNIOR").experienceLevel).toBe("JUNIOR");
    expect(where("jobType=NOPE").jobType).toBeUndefined();
  });

  it("builds a salary-range overlap", () => {
    const w = where("salaryMin=100000&salaryMax=300000");
    expect(w.salaryMax).toEqual({ gte: 100000 });
    expect(w.salaryMin).toEqual({ lte: 300000 });
  });

  it("matches any of several comma-separated categories", () => {
    expect(where("category=ai-ml").category).toEqual({ has: "ai-ml" });
    expect(where("category=ai-ml,AI").category).toEqual({ hasSome: ["ai-ml", "AI"] });
  });

  it("separates direct and imported listings", () => {
    expect(where("source=direct").source).toBeNull();
    expect(where("source=imported").source).toEqual({ not: null });
  });
});
