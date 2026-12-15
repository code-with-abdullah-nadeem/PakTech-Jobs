import { describe, it, expect } from "vitest";
import { createHmac } from "crypto";
import {
  htmlToText, isPakistanEligible, isTechRole, inferExperience, inferJobType,
  extractSkills, extractEmails, emailPriority, detectPkCity, normalizeJob, domainOf,
} from "@/lib/feeds/normalize";
import {
  decideLeadSend, nextContactAfter, clampDailyCap, parseLeadImport, onePerDomain,
  ABSOLUTE_DAILY_CAP, MAX_STEPS,
} from "@/lib/outreach/policy";
import { parseRobots, allowedByRobots, pickDomainEmails } from "@/lib/outreach/crawl";
import { verifySvix } from "@/lib/http/svix";

const now = new Date("2026-12-15T12:00:00Z");
const DAY = 86_400_000;

describe("htmlToText", () => {
  it("decodes Greenhouse's double-encoded HTML and keeps list structure", () => {
    const out = htmlToText("&lt;p&gt;Hello &amp;amp; welcome&lt;/p&gt;&lt;ul&gt;&lt;li&gt;React&lt;/li&gt;&lt;li&gt;Node&lt;/li&gt;&lt;/ul&gt;");
    expect(out).toContain("Hello & welcome");
    expect(out).toContain("• React");
    expect(out).toContain("• Node");
    expect(out).not.toMatch(/<|&lt;/);
  });
  it("drops scripts", () => {
    expect(htmlToText("<p>a</p><script>alert(1)</script>")).toBe("a");
  });
});

describe("Pakistan eligibility", () => {
  it("accepts Pakistani cities and the country name", () => {
    expect(isPakistanEligible({ location: "Hybrid - Lahore" })).toBe(true);
    expect(isPakistanEligible({ location: "Pakistan - Remote" })).toBe(true);
  });
  it("accepts worldwide / APAC remote", () => {
    expect(isPakistanEligible({ location: "Remote", locationHints: ["Worldwide"], remote: true })).toBe(true);
    expect(isPakistanEligible({ location: "Remote", locationHints: ["APAC"], remote: true })).toBe(true);
    expect(isPakistanEligible({ location: "Remote", remote: true })).toBe(true);
  });
  it("rejects remote roles restricted elsewhere and on-site abroad", () => {
    expect(isPakistanEligible({ location: "Remote", locationHints: ["USA"], remote: true })).toBe(false);
    expect(isPakistanEligible({ location: "Remote", locationHints: ["Europe, EMEA, Germany"], remote: true })).toBe(false);
    expect(isPakistanEligible({ location: "Mexico City - Hybrid" })).toBe(false);
  });
});

describe("classification", () => {
  it("keeps tech titles and drops sales/support", () => {
    expect(isTechRole("Senior Backend Engineer")).toBe(true);
    expect(isTechRole("React Developer")).toBe(true);
    expect(isTechRole("AI Video Editor (Generative AI)")).toBe(false);
    expect(isTechRole("AI UGC Ad Editor")).toBe(false);
    expect(isTechRole("Delivery Driver")).toBe(false);
    expect(isTechRole("Linux Driver Engineer")).toBe(true);
    expect(isTechRole("Inside Sales Contractor")).toBe(false);
    expect(isTechRole("Account Executive, Mid-Market")).toBe(false);
    expect(isTechRole("Community Opportunity Lead")).toBe(false);
  });
  it("infers seniority", () => {
    expect(inferExperience("Senior Software Engineer")).toBe("SENIOR");
    expect(inferExperience("Engineering Manager")).toBe("LEAD");
    expect(inferExperience("Software Engineering Intern")).toBe("JUNIOR");
    expect(inferExperience("Software Engineer II")).toBe("MID");
  });
  it("infers job type", () => {
    expect(inferJobType({ title: "Intern", location: "Lahore" })).toBe("INTERNSHIP");
    expect(inferJobType({ title: "Dev", employmentType: "Contractor", location: "" })).toBe("CONTRACT");
    expect(inferJobType({ title: "Dev", location: "Remote", remote: true })).toBe("REMOTE");
    expect(inferJobType({ title: "Dev", location: "Karachi" })).toBe("FULL_TIME");
  });
  it("extracts skills without confusing Java and JavaScript or React and React Native", () => {
    expect(extractSkills("We use JavaScript and React Native")).toEqual(["React Native", "JavaScript"]);
    expect(extractSkills("Java, Spring Boot, AWS")).toEqual(["Java", "Spring", "AWS"]);
  });
  it("detects cities", () => {
    expect(detectPkCity("Remote - Islamabad & Lahore")).toBe("Lahore");
    expect(detectPkCity("Berlin")).toBeNull();
  });
});

describe("emails", () => {
  it("extracts hiring addresses and drops platform/no-reply junk", () => {
    const text = "Send CV to HR@Acme.pk. Questions: noreply@acme.pk or apply via jobs@greenhouse.io, logo@2x.png";
    expect(extractEmails(text)).toEqual(["hr@acme.pk"]);
  });
  it("ranks hiring inboxes above named people above generic", () => {
    expect(emailPriority("careers@x.com")).toBeGreaterThan(emailPriority("sara@x.com"));
    expect(emailPriority("sara@x.com")).toBeGreaterThan(emailPriority("info@x.com"));
  });
  it("domainOf handles urls and emails", () => {
    expect(domainOf("https://www.arbisoft.com/careers")).toBe("arbisoft.com");
    expect(domainOf("hr@devsinc.com")).toBe("devsinc.com");
  });
});

describe("normalizeJob", () => {
  it("never dates a job in the future and gives it a bounded expiry", () => {
    const j = normalizeJob(
      { externalId: "1", title: "Senior React Developer", company: "Acme", description: "<p>React, TypeScript. Email hr@acme.pk</p>",
        location: "Lahore, Pakistan", applyUrl: "https://acme.pk/apply", postedAt: new Date(now.getTime() + DAY) },
      now
    );
    expect(j.postedAt).toEqual(now);
    expect(j.expiresAt.getTime()).toBe(now.getTime() + 30 * DAY);
    expect(j.city).toBe("Lahore");
    expect(j.experienceLevel).toBe("SENIOR");
    expect(j.skills).toContain("React");
    expect(j.category).toContain("frontend");
    expect(j.contactEmails).toEqual(["hr@acme.pk"]);
    expect(j.salaryMin).toBe(0);
  });
});

describe("outreach policy", () => {
  it("sends step 1 to a new lead immediately", () => {
    expect(decideLeadSend({ status: "NEW", step: 0, lastContactedAt: null }, now)).toEqual({ send: true, step: 1 });
  });
  it("waits the configured gap between steps", () => {
    const sent = new Date(now.getTime() - 3 * DAY);
    expect(decideLeadSend({ status: "ACTIVE", step: 1, lastContactedAt: sent }, now)).toEqual({ send: false, reason: "not_yet_due" });
    const older = new Date(now.getTime() - 4 * DAY);
    expect(decideLeadSend({ status: "ACTIVE", step: 1, lastContactedAt: older }, now)).toEqual({ send: true, step: 2 });
  });
  it("never emails terminal leads or past the last step", () => {
    for (const status of ["UNSUBSCRIBED", "BOUNCED", "COMPLAINED", "CONVERTED", "PAUSED"] as const) {
      expect(decideLeadSend({ status, step: 0, lastContactedAt: null }, now).send).toBe(false);
    }
    expect(decideLeadSend({ status: "ACTIVE", step: MAX_STEPS, lastContactedAt: null }, now)).toEqual({ send: false, reason: "exhausted" });
  });
  it("schedules follow-ups and stops after the last", () => {
    expect(nextContactAfter(1, now)!.getTime()).toBe(now.getTime() + 4 * DAY);
    expect(nextContactAfter(MAX_STEPS, now)).toBeNull();
  });
  it("clamps the daily cap", () => {
    expect(clampDailyCap(10_000)).toBe(ABSOLUTE_DAILY_CAP);
    expect(clampDailyCap("abc")).toBe(25);
    expect(clampDailyCap(0)).toBe(0);
  });
  it("parses an import paste", () => {
    const { rows, rejected } = parseLeadImport("email,company,name\nHR@Acme.pk, Acme, Sara\nnot-an-email\nhr@acme.pk");
    expect(rows).toEqual([{ email: "hr@acme.pk", companyName: "Acme", name: "Sara" }]);
    expect(rejected).toEqual(["not-an-email"]);
  });
  it("emails one address per company and skips companies already in conversation", () => {
    const leads = [
      { id: "a", domain: "acme.pk", priority: 1 },
      { id: "b", domain: "acme.pk", priority: 3 },
      { id: "c", domain: "beta.pk", priority: 2 },
      { id: "d", domain: null, priority: 2 },
    ];
    const picked = onePerDomain(leads, new Set(["beta.pk"])).map((l) => l.id).sort();
    expect(picked).toEqual(["b", "d"]);
  });
});

describe("crawler helpers", () => {
  it("honours robots.txt for * only", () => {
    const rules = parseRobots("User-agent: Googlebot\nDisallow: /careers\n\nUser-agent: *\nDisallow: /contact\n");
    expect(rules).toEqual(["/contact"]);
    expect(allowedByRobots("/contact-us", rules)).toBe(false);
    expect(allowedByRobots("/careers", rules)).toBe(true);
    expect(allowedByRobots("/", ["/"])).toBe(false);
  });
  it("keeps only same-domain addresses, best first", () => {
    expect(pickDomainEmails(["info@acme.pk", "careers@acme.pk", "x@gmail.com", "hr@jobs.acme.pk"], "acme.pk"))
      .toEqual(["careers@acme.pk", "hr@jobs.acme.pk"]);
  });
});

describe("svix verification", () => {
  it("accepts a correct signature and rejects a tampered body", () => {
    const secret = "whsec_" + Buffer.from("supersecretkey123").toString("base64");
    const sig = createHmac("sha256", Buffer.from("supersecretkey123")).update("msg_1.1700000000.{\"a\":1}").digest("base64");
    expect(verifySvix(secret, "msg_1", "1700000000", "{\"a\":1}", `v1,${sig}`)).toBe(true);
    expect(verifySvix(secret, "msg_1", "1700000000", "{\"a\":2}", `v1,${sig}`)).toBe(false);
  });
});
