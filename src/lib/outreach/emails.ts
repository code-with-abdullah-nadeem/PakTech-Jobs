/**
 * Outreach copy. Deliberately plain: short, text-first, one link, no images.
 * Heavy HTML templates read as marketing and land in Promotions or spam;
 * a cold email should look like one person writing to another.
 */

const SITE = (process.env.NEXTAUTH_URL?.replace(/\/$/, "") || "https://www.paktechjobs.com");
const SENDER = process.env.OUTREACH_SENDER_NAME?.trim() || "The PakTechJobs team";
const POSTAL = process.env.OUTREACH_POSTAL_ADDRESS?.trim() || "";

export interface OutreachContext {
  step: number;
  name: string | null;
  companyName: string | null;
  jobTitle: string | null;
  jobPostId: string | null;
  unsubscribeToken: string;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function outreachUnsubscribeUrl(token: string): string {
  return `${SITE}/api/outreach/unsubscribe?token=${encodeURIComponent(token)}`;
}

function claimUrl(ctx: OutreachContext): string {
  const params = new URLSearchParams({ role: "recruiter", utm_source: "outreach", utm_campaign: `step${ctx.step}` });
  if (ctx.companyName) params.set("company", ctx.companyName);
  return `${SITE}/register?${params.toString()}`;
}

export function outreachSubject(ctx: OutreachContext): string {
  const company = ctx.companyName ?? "your team";
  if (ctx.step === 1) {
    return ctx.jobTitle
      ? `Your ${ctx.jobTitle} opening on PakTechJobs`
      : `Hiring engineers in Pakistan, ${company}?`;
  }
  if (ctx.step === 2) return `Re: ${ctx.jobTitle ? `your ${ctx.jobTitle} opening` : "hiring on PakTechJobs"}`;
  return "Closing the loop";
}

function paragraphs(ctx: OutreachContext): string[] {
  const hi = ctx.name ? `Hi ${ctx.name.split(" ")[0]},` : "Hi there,";
  const company = ctx.companyName ?? "your company";
  const jobUrl = ctx.jobPostId ? `${SITE}/jobs/${ctx.jobPostId}` : `${SITE}/jobs`;

  if (ctx.step === 1) {
    return [
      hi,
      ctx.jobTitle
        ? `PakTechJobs is a job board only for Pakistan's tech talent. Your ${ctx.jobTitle} opening is already listed with us and in front of developers here: ${jobUrl}`
        : `PakTechJobs is a job board only for Pakistan's tech talent — developers, data, DevOps, QA and design, across Lahore, Karachi, Islamabad and remote.`,
      `If ${company} creates a free employer account you can post roles directly, receive applications in one dashboard, and message candidates — no per-post fees.`,
      `Claim your account: ${claimUrl(ctx)}`,
      `Happy to answer anything — just reply to this email.`,
      `— ${SENDER}`,
    ];
  }
  if (ctx.step === 2) {
    return [
      hi,
      `Following up in case my last note got buried. Posting on PakTechJobs is free, takes about two minutes, and your listing goes out in our daily job digests to developers whose skills match.`,
      `Post a role: ${claimUrl(ctx)}`,
      `— ${SENDER}`,
    ];
  }
  return [
    hi,
    `I won't keep emailing. If ${company} is hiring tech roles later this year, posting on PakTechJobs is free: ${claimUrl(ctx)}`,
    `— ${SENDER}`,
  ];
}

const linkify = (p: string) =>
  esc(p).replace(/(https?:\/\/[^\s]+)/g, (u) => `<a href="${u}" style="color:#1f4fd6">${u}</a>`);

export function outreachText(ctx: OutreachContext): string {
  return [
    ...paragraphs(ctx),
    "",
    "---",
    `Don't want these emails? Unsubscribe: ${outreachUnsubscribeUrl(ctx.unsubscribeToken)}`,
    ...(POSTAL ? [POSTAL] : []),
  ].join("\n\n");
}

export function outreachHtml(ctx: OutreachContext): string {
  const body = paragraphs(ctx).map((p) => `<p style="margin:0 0 14px">${linkify(p)}</p>`).join("");
  return `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#111;max-width:560px">${body}
<p style="margin-top:28px;font-size:12px;color:#777">You received this because ${esc(ctx.companyName ?? "your company")} publicly listed this address for hiring. <a href="${outreachUnsubscribeUrl(ctx.unsubscribeToken)}" style="color:#777">Unsubscribe</a>${POSTAL ? `<br>${esc(POSTAL)}` : ""}</p></div>`;
}
