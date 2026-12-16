import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { makeDocx, makeImageOnlyPdf, makePdf, SAMPLE_RESUME_LINES } from "./helpers/resumeFixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/rateLimit", () => ({
  rateLimit: vi.fn(async () => null),
  rateLimitByUser: vi.fn(async () => null),
  RATE_LIMITS: { resumeExtract: { prefix: "resumex", limit: 30, windowSeconds: 3600 } },
}));

import { auth } from "@/lib/auth";
import { rateLimit, rateLimitByUser } from "@/lib/rateLimit";
import { POST } from "@/app/api/resume/extract/route";

function upload(bytes: Uint8Array | null, name = "cv.pdf", type = "application/pdf") {
  const form = new FormData();
  if (bytes) form.append("file", new File([bytes as BlobPart], name, { type }));
  return new NextRequest("http://localhost/api/resume/extract", { method: "POST", body: form });
}

describe("POST /api/resume/extract", () => {
  beforeEach(() => {
    vi.mocked(auth).mockResolvedValue(null as never);
    vi.mocked(rateLimit).mockResolvedValue(null);
    vi.mocked(rateLimitByUser).mockResolvedValue(null);
  });

  it("returns the text of an uploaded PDF", async () => {
    const res = await POST(upload(makePdf(SAMPLE_RESUME_LINES)));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.kind).toBe("pdf");
    expect(body.text).toContain("Senior Full Stack Developer");
  });

  it("returns the text of an uploaded DOCX", async () => {
    const res = await POST(
      upload(await makeDocx(SAMPLE_RESUME_LINES), "cv.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).text).toContain("PostgreSQL");
  });

  it("rate-limits signed-in users by account and visitors by IP", async () => {
    await POST(upload(makePdf(SAMPLE_RESUME_LINES)));
    expect(rateLimit).toHaveBeenCalled();
    vi.mocked(auth).mockResolvedValue({ user: { id: "u1" } } as never);
    await POST(upload(makePdf(SAMPLE_RESUME_LINES)));
    expect(rateLimitByUser).toHaveBeenCalledWith("u1", expect.anything());
  });

  it("stops when rate-limited", async () => {
    vi.mocked(rateLimit).mockResolvedValue(new Response("slow down", { status: 429 }) as never);
    expect((await POST(upload(makePdf(SAMPLE_RESUME_LINES)))).status).toBe(429);
  });

  it("explains a scanned PDF with 422", async () => {
    const res = await POST(upload(makeImageOnlyPdf()));
    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("empty");
  });

  it("refuses unsupported types with 415", async () => {
    const res = await POST(upload(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), "a.png", "image/png"));
    expect(res.status).toBe(415);
  });

  it("asks for a file when none is sent", async () => {
    expect((await POST(upload(null))).status).toBe(400);
  });
});
