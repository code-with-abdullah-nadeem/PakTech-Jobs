import { describe, it, expect } from "vitest";
import {
  cleanResumeText,
  detectResumeKind,
  extractResumeText,
  looksLikeText,
  MAX_RESUME_BYTES,
  ResumeExtractError,
} from "@/lib/resume/extractText";
import { makeDocx, makeImageOnlyPdf, makePdf, SAMPLE_RESUME_LINES } from "./helpers/resumeFixtures";

async function extractError(p: Promise<unknown>): Promise<ResumeExtractError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ResumeExtractError) return e;
    throw e;
  }
  throw new Error("expected extraction to fail");
}

describe("extractResumeText", () => {
  it("reads a compressed PDF (the kind the old browser regex turned into noise)", async () => {
    const { text, kind } = await extractResumeText(makePdf(SAMPLE_RESUME_LINES, { compress: true }), "cv.pdf", "application/pdf");
    expect(kind).toBe("pdf");
    expect(text).toContain("Senior Full Stack Developer");
    expect(text).toContain("PostgreSQL");
    expect(looksLikeText(text)).toBe(true);
  });

  it("reads an uncompressed PDF", async () => {
    const { text } = await extractResumeText(makePdf(SAMPLE_RESUME_LINES, { compress: false }), "cv.pdf");
    expect(text).toContain("Lahore, Pakistan");
  });

  it("reads a PDF by its bytes even with a wrong name", async () => {
    const { kind } = await extractResumeText(makePdf(SAMPLE_RESUME_LINES), "resume.bin", "application/octet-stream");
    expect(kind).toBe("pdf");
  });

  it("reports a PDF with no text layer as a likely scan", async () => {
    const err = await extractError(extractResumeText(makeImageOnlyPdf(), "scan.pdf"));
    expect(err.code).toBe("empty");
    expect(err.message).toMatch(/scanned/i);
  });

  it("reports a damaged PDF as unreadable", async () => {
    const broken = new Uint8Array(Buffer.from("%PDF-1.4\nthis is not really a pdf"));
    const err = await extractError(extractResumeText(broken, "broken.pdf"));
    expect(["unreadable", "empty"]).toContain(err.code);
  });

  it("reads a DOCX", async () => {
    const { text, kind } = await extractResumeText(await makeDocx(SAMPLE_RESUME_LINES), "cv.docx");
    expect(kind).toBe("docx");
    expect(text).toContain("Led a team of four engineers");
  });

  it("reads plain text", async () => {
    const bytes = new TextEncoder().encode(SAMPLE_RESUME_LINES.join("\n"));
    const { text, kind } = await extractResumeText(bytes, "cv.txt", "text/plain");
    expect(kind).toBe("txt");
    expect(text).toContain("TypeScript, React");
  });

  it("rejects legacy .doc with advice to resave", async () => {
    const doc = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0]);
    const err = await extractError(extractResumeText(doc, "cv.doc", "application/msword"));
    expect(err.code).toBe("unsupported");
    expect(err.message).toMatch(/\.docx or PDF/);
  });

  it("rejects other file types", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const err = await extractError(extractResumeText(png, "photo.png", "image/png"));
    expect(err.code).toBe("unsupported");
  });

  it("rejects files over 5 MB", async () => {
    const err = await extractError(extractResumeText(new Uint8Array(MAX_RESUME_BYTES + 1), "big.pdf"));
    expect(err.code).toBe("too_large");
  });

  it("rejects text files that are binary noise", async () => {
    const noise = new Uint8Array(Array.from({ length: 400 }, (_, i) => (i * 37) % 256));
    const err = await extractError(extractResumeText(noise, "cv.txt", "text/plain"));
    expect(err.code).toBe("empty");
  });
});

describe("detectResumeKind", () => {
  it("does not treat an arbitrary zip as a DOCX", () => {
    expect(detectResumeKind(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), "archive.zip", "application/zip")).toBeNull();
  });
});

describe("cleanResumeText / looksLikeText", () => {
  it("collapses whitespace and strips control characters", () => {
    expect(cleanResumeText("Name\u0000  Here\r\n\r\n\r\n\r\nSkills:\t\tGo")).toBe("Name Here\n\nSkills: Go");
  });

  it("caps length", () => {
    expect(cleanResumeText("a".repeat(50_000)).length).toBe(20_000);
  });

  it("flags noise like the old extractor produced", () => {
    expect(looksLikeText("�\u0014}bZ L���\u001a�\u001b�\u0006]\u0013C�\u001b-\u00117���\u0004�Y~�\u0010�K #� �<�b�".repeat(3))).toBe(false);
    expect(looksLikeText(SAMPLE_RESUME_LINES.join("\n"))).toBe(true);
  });
});
