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
const openCv = vi.hoisted(() => vi.fn());
vi.mock("@/lib/cvStorage", () => ({ openCv }));

import { POST as register } from "@/app/api/auth/register/route";
import { POST as review } from "@/app/api/reviews/route";
import { GET as getCv } from "@/app/api/upload/cv/route";

const signup = (role: string) =>
  register(new NextRequest("http://localhost/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ name: "Test", email: "t@example.com", password: "correct-horse", role, startedAt: Date.now() - 20_000 }),
  }));
const cv = () => getCv(new NextRequest("http://localhost/api/upload/cv?applicationId=a1"));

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
  const as = (id: string, role: string) => { db.session.value = { user: { id, role } }; };
  const application = (over = {}) => ({
    applicantId: "victim", cvPublicId: "cvs/victim/victim_job1_1", cvFileName: "my cv.pdf", jobPost: { recruiterId: "r1" }, ...over,
  });
  beforeEach(() => {
    db.application.findUnique.mockResolvedValue(application());
    openCv.mockImplementation(async () => new Response("%PDF-1.7", { status: 200, headers: { "x-storage": "cloudinary" } }));
  });
  it("needs a login", async () => {
    db.session.value = null;
    expect((await cv()).status).toBe(401);
    expect(openCv).not.toHaveBeenCalled();
  });
  it.each([["attacker", "APPLICANT"], ["r2", "RECRUITER"], ["r1", "APPLICANT"], ["victim", "RECRUITER"]])("refuses %s (%s)", async (id, role) => {
    as(id, role);
    expect((await cv()).status).toBe(404);
    expect(openCv).not.toHaveBeenCalled();
  });
  it.each([["victim", "APPLICANT"], ["r1", "RECRUITER"]])("sends the file to %s without exposing a storage link", async (id, role) => {
    as(id, role);
    const res = await cv();
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("%PDF-1.7");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(JSON.stringify([...res.headers])).not.toMatch(/cloudinary/i);
  });
  it("refuses a record that points at someone else's file", async () => {
    as("attacker", "APPLICANT");
    db.application.findUnique.mockResolvedValue(application({ applicantId: "attacker" }));
    expect((await cv()).status).toBe(404);
  });
  it("downloads anything that isn't a PDF", async () => {
    as("r1", "RECRUITER");
    db.application.findUnique.mockResolvedValue(application({ cvFileName: "x.html" }));
    const res = await cv();
    expect(res.headers.get("content-type")).toBe("application/octet-stream");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment/);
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
