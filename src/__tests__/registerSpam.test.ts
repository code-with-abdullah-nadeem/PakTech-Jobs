import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const rateLimit = vi.fn();
vi.mock("@/lib/rateLimit", () => ({ rateLimit: (...a: unknown[]) => rateLimit(...a) }));
vi.mock("@/lib/outreach/leads", () => ({ markLeadConverted: vi.fn() }));
vi.mock("@/lib/adminAlerts", () => ({
  notifyAdmins: vi.fn(), adminEmailShell: vi.fn(), adminTable: vi.fn(), adminRow: vi.fn(), adminCta: vi.fn(), escapeHtml: (s: string) => s,
}));
const findUnique = vi.fn();
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: (...a: unknown[]) => findUnique(...a), create: vi.fn() } } }));

import { POST } from "@/app/api/auth/register/route";

const req = (body: object) =>
  new NextRequest("http://localhost/api/auth/register", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const valid = () => ({ name: "Ayesha", email: "ayesha@example.com", password: "correct-horse", startedAt: Date.now() - 20_000 });

describe("POST /api/auth/register spam protection", () => {
  beforeEach(() => { rateLimit.mockReset(); findUnique.mockReset(); rateLimit.mockResolvedValue(null); });

  it("rejects a filled honeypot before touching the database", async () => {
    const res = await POST(req({ ...valid(), website: "https://spam.example" }));
    expect(res.status).toBe(400);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("returns the rate limiter's 429 response", async () => {
    rateLimit.mockResolvedValue(NextResponse.json({ error: "slow down" }, { status: 429 }));
    const res = await POST(req(valid()));
    expect(res.status).toBe(429);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("rejects a request with no form timestamp (posted straight to the API)", async () => {
    const { startedAt: _omit, ...noTs } = valid();
    void _omit;
    const res = await POST(req(noTs));
    expect(res.status).toBe(400);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("rejects a form submitted within three seconds", async () => {
    const res = await POST(req({ ...valid(), startedAt: Date.now() - 500 }));
    expect(res.status).toBe(400);
  });

  it("lets an empty honeypot through to the normal checks", async () => {
    findUnique.mockResolvedValue({ id: "existing" });
    const res = await POST(req({ ...valid(), website: "" }));
    expect(res.status).toBe(409);
  });
});
