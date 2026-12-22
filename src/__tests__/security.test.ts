import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), create: vi.fn() },
  application: { findFirst: vi.fn(), findUnique: vi.fn() },
  review: { create: vi.fn() },
  session: { value: null as unknown },
}));
vi.mock("@prisma/client", () => ({ Role: { APPLICANT: "APPLICANT", RECRUITER: "RECRUITER", ADMIN: "ADMIN" } }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/rateLimit", () => ({ rateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/outreach/leads", () => ({ markLeadConverted: vi.fn() }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/authTokens", () => ({ emailVerifyToken: () => "t" }));
vi.mock("@/lib/adminAlerts", () => ({
  notifyAdmins: vi.fn(), adminEmailShell: vi.fn(), adminTable: vi.fn(), adminRow: vi.fn(), adminCta: vi.fn(), escapeHtml: (s: string) => s,
}));
vi.mock("@/lib/auth", () => ({ auth: () => Promise.resolve(db.session.value) }));
vi.mock("@/lib/socketio", () => ({ emitToUser: vi.fn() }));
vi.mock("@/lib/cloudinary", () => ({ cloudinary: { url: () => "https://signed.example/cv" } }));

import { POST as register } from "@/app/api/auth/register/route";
import { POST as review } from "@/app/api/reviews/route";
import { GET as cvUrl } from "@/app/api/upload/cv-url/route";

const signup = (role: string) =>
  register(new NextRequest("http://localhost/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ name: "Test", email: "t@example.com", password: "correct-horse", role, startedAt: Date.now() - 20_000 }),
  }));
const cv = (publicId: string) => cvUrl(new NextRequest(`http://localhost/api/upload/cv-url?publicId=${encodeURIComponent(publicId)}`));

beforeEach(() => {
  vi.clearAllMocks();
  db.user.findUnique.mockResolvedValue(null);
  db.user.create.mockResolvedValue({ id: "u1", email: "t@example.com", name: "Test", role: "APPLICANT" });
});

describe("sign-up role", () => {
  it.each(["ADMIN", "admin", "SUPERUSER"])("refuses role %s", async (role) => {
    expect((await signup(role)).status).toBe(400);
    expect(db.user.create).not.toHaveBeenCalled();
  });
  it("still allows applicants", async () => {
    expect((await signup("APPLICANT")).status).toBe(201);
  });
});

describe("CV download access", () => {
  const theirs = "cvs/victim/victim_job1_1";
  it("applicant cannot open another applicant's CV", async () => {
    db.session.value = { user: { id: "attacker", role: "APPLICANT" } };
    expect((await cv(theirs)).status).toBe(403);
    expect((await cv("cvs/attacker/../victim/victim_job1_1")).status).toBe(403);
  });
  it("applicant can open their own", async () => {
    db.session.value = { user: { id: "victim", role: "APPLICANT" } };
    expect((await cv(theirs)).status).toBe(200);
  });
  it("recruiter needs an application to their own job", async () => {
    db.session.value = { user: { id: "r1", role: "RECRUITER" } };
    db.application.findFirst.mockResolvedValue(null);
    expect((await cv(theirs)).status).toBe(403);
    db.application.findFirst.mockResolvedValue({ id: "a1" });
    expect((await cv(theirs)).status).toBe(200);
  });
});

describe("reviews", () => {
  const post = (body: object) => review(new NextRequest("http://localhost/api/reviews", { method: "POST", body: JSON.stringify(body) }));
  beforeEach(() => {
    db.session.value = { user: { id: "a1", role: "APPLICANT" } };
    db.application.findUnique.mockResolvedValue({ applicantId: "a1", jobPost: { recruiterId: "r1" } });
  });
  it("needs an application", async () => {
    db.user.findUnique.mockResolvedValue({ role: "RECRUITER" });
    expect((await post({ receiverId: "r1", rating: 1 })).status).toBe(400);
  });
  it("cannot rate someone outside that application", async () => {
    db.user.findUnique.mockResolvedValue({ role: "RECRUITER" });
    expect((await post({ receiverId: "r2", rating: 1, applicationId: "x" })).status).toBe(403);
    expect(db.review.create).not.toHaveBeenCalled();
  });
});
