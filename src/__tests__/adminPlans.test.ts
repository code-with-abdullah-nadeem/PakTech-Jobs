import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn(async () => true) }));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    user: { findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn() },
    planEnquiry: { findMany: vi.fn(), updateMany: vi.fn() },
    $transaction: vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  return { prisma };
});

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { GET, POST } from "@/app/api/admin/plans/route";
import { GET as SEARCH } from "@/app/api/admin/plans/recruiters/route";
import { POST as CLOSE } from "@/app/api/admin/plans/requests/[id]/close/route";

const asAdmin = () => vi.mocked(auth).mockResolvedValue({ user: { id: "admin1", role: "ADMIN" } } as never);
const post = (body: unknown) =>
  POST(new Request("http://localhost/api/admin/plans", { method: "POST", body: JSON.stringify(body) }));

const recruiter = {
  id: "r1", name: "Ali", email: "ali@acme.pk", companyName: "Acme", tier: "FREE", subscriptionExpiry: null,
};

describe("/api/admin/plans", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    asAdmin();
    vi.mocked(prisma.user.findFirst).mockResolvedValue(recruiter as never);
    vi.mocked(prisma.user.update).mockImplementation((async (args: { data: object }) => ({ ...recruiter, ...args.data })) as never);
    vi.mocked(prisma.planEnquiry.updateMany).mockResolvedValue({ count: 1 } as never);
  });

  it("is admin only", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "r1", role: "RECRUITER" } } as never);
    expect((await GET()).status).toBe(403);
    expect((await post({ userId: "r1", tier: "PRO", durationMonths: 1 })).status).toBe(403);
    vi.mocked(auth).mockResolvedValue(null as never);
    expect((await GET()).status).toBe(401);
  });

  it("lists open requests and paid employers", async () => {
    vi.mocked(prisma.planEnquiry.findMany).mockResolvedValue([{ id: "e1" }] as never);
    vi.mocked(prisma.user.findMany).mockResolvedValue([{ id: "p1" }] as never);
    const body = await (await GET()).json();
    expect(body).toEqual({ requests: [{ id: "e1" }], paid: [{ id: "p1" }] });
    expect(vi.mocked(prisma.planEnquiry.findMany).mock.calls[0][0]).toMatchObject({ where: { status: "OPEN" } });
  });

  it("makes a recruiter Pro, closes their open requests and emails them", async () => {
    const res = await post({ userId: "r1", tier: "PRO", durationMonths: 3 });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.user).toMatchObject({ tier: "PRO", hasCvAccess: false, maxRecruiterSeats: 1 });
    expect(body.requestsClosed).toBe(1);
    expect(prisma.planEnquiry.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { recruiterId: "r1", status: "OPEN" }, data: expect.objectContaining({ status: "CLOSED", handledById: "admin1" }) }),
    );
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "ali@acme.pk", subject: expect.stringMatching(/Pro plan is active/) }));
  });

  it("makes a recruiter Enterprise with seats and a manager", async () => {
    const body = await (await post({ userId: "r1", tier: "ENTERPRISE", durationMonths: 12, seats: 5, accountManagerName: "Sara" })).json();
    expect(body.user).toMatchObject({ tier: "ENTERPRISE", hasCvAccess: true, maxRecruiterSeats: 5, accountManagerName: "Sara" });
  });

  it("rejects bad input and unknown recruiters", async () => {
    expect((await post({ tier: "PRO", durationMonths: 1 })).status).toBe(400);
    expect((await post({ userId: "r1", tier: "PRO" })).status).toBe(400);
    vi.mocked(prisma.user.findFirst).mockResolvedValue(null);
    expect((await post({ userId: "nope", tier: "PRO", durationMonths: 1 })).status).toBe(404);
  });
});

describe("recruiter search", () => {
  beforeEach(() => { vi.clearAllMocks(); asAdmin(); });

  it("searches by email, name or company", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([recruiter] as never);
    const res = await SEARCH(new NextRequest("http://localhost/api/admin/plans/recruiters?q=acme"));
    expect(await res.json()).toHaveLength(1);
    const where = vi.mocked(prisma.user.findMany).mock.calls[0][0]!.where as { role: string; OR: unknown[] };
    expect(where.role).toBe("RECRUITER");
    expect(where.OR).toHaveLength(3);
  });

  it("needs at least 2 characters", async () => {
    const res = await SEARCH(new NextRequest("http://localhost/api/admin/plans/recruiters?q=a"));
    expect(await res.json()).toEqual([]);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });
});

describe("closing a request", () => {
  beforeEach(() => { vi.clearAllMocks(); asAdmin(); });

  it("closes an open request", async () => {
    vi.mocked(prisma.planEnquiry.updateMany).mockResolvedValue({ count: 1 } as never);
    const res = await CLOSE(new Request("http://localhost", { method: "POST" }), { params: Promise.resolve({ id: "e1" }) });
    expect(res.status).toBe(200);
  });

  it("404s when already closed", async () => {
    vi.mocked(prisma.planEnquiry.updateMany).mockResolvedValue({ count: 0 } as never);
    const res = await CLOSE(new Request("http://localhost", { method: "POST" }), { params: Promise.resolve({ id: "e1" }) });
    expect(res.status).toBe(404);
  });
});
