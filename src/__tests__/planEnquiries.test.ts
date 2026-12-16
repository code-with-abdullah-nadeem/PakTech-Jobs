import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/adminAlerts", async (orig) => ({
  ...(await orig<typeof import("@/lib/adminAlerts")>()),
  notifyAdmins: vi.fn(async () => ({})),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    planEnquiry: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
    user: { findUnique: vi.fn() },
  },
}));

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notifyAdmins } from "@/lib/adminAlerts";
import { GET, POST } from "@/app/api/plan-enquiries/route";
import { tierForEnquiry } from "@/lib/planChange";

const asRecruiter = () => vi.mocked(auth).mockResolvedValue({ user: { id: "r1", role: "RECRUITER" } } as never);
const post = (body: unknown) =>
  POST(new NextRequest("http://localhost/api/plan-enquiries", { method: "POST", body: JSON.stringify(body) }));

describe("recruiter plan requests from the dashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    asRecruiter();
    vi.mocked(prisma.planEnquiry.findFirst).mockResolvedValue(null);
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ name: "Ali", email: "ali@acme.pk", companyName: "Acme", tier: "FREE" } as never);
    vi.mocked(prisma.planEnquiry.create).mockImplementation((async (a: { data: { kind: string } }) => ({
      id: "e1", kind: a.data.kind, status: "OPEN", createdAt: new Date(),
    })) as never);
  });

  it("sends an Enterprise request with a note and alerts the admin with a link to Plans", async () => {
    const res = await post({ kind: "ENTERPRISE", message: "  We need 5 seats  " });
    expect(res.status).toBe(201);
    expect(prisma.planEnquiry.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: { recruiterId: "r1", kind: "ENTERPRISE", message: "We need 5 seats" } }),
    );
    const alert = vi.mocked(notifyAdmins).mock.calls[0][0] as { emailHtml: string };
    expect(alert.emailHtml).toContain("/admin?tab=plans");
    expect(tierForEnquiry("ENTERPRISE")).toBe("ENTERPRISE");
  });

  it("sends a Pro request (kind PREMIUM)", async () => {
    expect((await post({ kind: "PREMIUM" })).status).toBe(201);
    expect(tierForEnquiry("PREMIUM")).toBe("PRO");
  });

  it("doesn't duplicate an open request", async () => {
    vi.mocked(prisma.planEnquiry.findFirst).mockResolvedValue({ id: "e0" } as never);
    expect((await post({ kind: "ENTERPRISE" })).status).toBe(409);
    expect(prisma.planEnquiry.create).not.toHaveBeenCalled();
  });

  it("rejects unknown plans and non-recruiters", async () => {
    expect((await post({ kind: "GOLD" })).status).toBe(400);
    vi.mocked(auth).mockResolvedValue({ user: { id: "s1", role: "APPLICANT" } } as never);
    expect((await post({ kind: "ENTERPRISE" })).status).toBe(403);
  });

  it("lists only the recruiter's own requests, so the dashboard can show what's pending", async () => {
    vi.mocked(prisma.planEnquiry.findMany).mockResolvedValue([] as never);
    await GET(new NextRequest("http://localhost/api/plan-enquiries"));
    expect(vi.mocked(prisma.planEnquiry.findMany).mock.calls[0][0]).toMatchObject({ where: { recruiterId: "r1" } });
  });
});
