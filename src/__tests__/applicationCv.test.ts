import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: { application: { update: vi.fn() } } }));
vi.mock("@/lib/cloudinary", () => ({ cloudinary: { url: vi.fn(() => "https://cdn.example/x") } }));

import { cvCharsPerCandidate, cvExcerpt, getCvTexts, type CvDeps, type CvSource } from "@/lib/resume/applicationCv";
import { extractResumeText } from "@/lib/resume/extractText";
import { makeDocx, makePdf, SAMPLE_RESUME_LINES } from "./helpers/resumeFixtures";

const app = (id: string, over: Partial<CvSource> = {}): CvSource => ({
  id, cvPublicId: `cvs/u/${id}`, cvFileName: `${id}.pdf`, cvText: null, cvTextAt: null, ...over,
});

function deps(files: Record<string, Uint8Array | number>): CvDeps & { saved: Record<string, string> } {
  const saved: Record<string, string> = {};
  return {
    saved,
    signedUrl: (publicId) => `https://cdn.example/${publicId}`,
    fetch: vi.fn(async (url: string | URL | Request) => {
      const id = String(url).split("/").pop()!;
      const f = files[id];
      if (typeof f === "number") return new Response("no", { status: f });
      return new Response(f as BodyInit, { status: 200 });
    }) as unknown as typeof fetch,
    save: vi.fn(async (id: string, text: string) => { saved[id] = text; }),
    extract: extractResumeText,
  };
}

describe("getCvTexts", () => {
  it("reads PDF and DOCX CVs and saves their text", async () => {
    const d = deps({ a: makePdf(SAMPLE_RESUME_LINES), b: await makeDocx(SAMPLE_RESUME_LINES) });
    const out = await getCvTexts([app("a"), app("b", { cvFileName: "b.docx" })], d);
    expect(out.get("a")).toContain("Senior Full Stack Developer");
    expect(out.get("b")).toContain("PostgreSQL");
    expect(d.saved.a).toContain("Lahore");
    expect(d.saved.b).toContain("Lahore");
  });

  it("uses saved text without downloading again", async () => {
    const d = deps({});
    const out = await getCvTexts([app("a", { cvText: "Saved CV text about Go and Kubernetes", cvTextAt: new Date() })], d);
    expect(out.get("a")).toMatch(/Kubernetes/);
    expect(d.fetch).not.toHaveBeenCalled();
    expect(d.save).not.toHaveBeenCalled();
  });

  it("remembers unreadable CVs as empty so they aren't retried, and keeps going", async () => {
    const legacyDoc = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]);
    const d = deps({ gone: 404, old: legacyDoc, good: makePdf(SAMPLE_RESUME_LINES) });
    const out = await getCvTexts([app("gone"), app("old", { cvFileName: "old.doc" }), app("good")], d);
    expect(out.has("gone")).toBe(false);
    expect(out.has("old")).toBe(false);
    expect(out.get("good")).toContain("Prisma");
    expect(d.saved).toMatchObject({ gone: "", old: "" });
  });

  it("skips applications with no CV and ones already found unreadable", async () => {
    const d = deps({});
    const out = await getCvTexts([app("none", { cvPublicId: null }), app("tried", { cvText: "", cvTextAt: new Date() })], d);
    expect(out.size).toBe(0);
    expect(d.fetch).not.toHaveBeenCalled();
  });

  it("still returns text when saving fails", async () => {
    const d = deps({ a: makePdf(SAMPLE_RESUME_LINES) });
    d.save = vi.fn(async () => { throw new Error("db down"); });
    expect((await getCvTexts([app("a")], d)).get("a")).toContain("TypeScript");
  });
});

describe("prompt sizing", () => {
  it("shares the CV budget across candidates within bounds", () => {
    expect(cvCharsPerCandidate(1)).toBe(2500);
    expect(cvCharsPerCandidate(10)).toBe(1600);
    expect(cvCharsPerCandidate(40)).toBe(400);
    expect(cvCharsPerCandidate(100)).toBe(300);
  });

  it("cuts excerpts at a word boundary", () => {
    const e = cvExcerpt("alpha beta gamma delta epsilon", 17);
    expect(e).toBe("alpha beta gamma …");
    expect(cvExcerpt("short  text\n here", 100)).toBe("short text here");
  });
});
