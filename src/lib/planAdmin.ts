/**
 * Database side of admin plan changes: apply the change, close the
 * recruiter's open upgrade requests, and email them the result.
 */
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { escapeHtml } from "@/lib/adminAlerts";
import { computePlanChange, PLAN_LABEL, type PlanChangeInput } from "@/lib/planChange";

const SITE_URL = process.env.NEXTAUTH_URL?.replace(/\/$/, "") || "https://www.paktechjobs.com";

export const PLAN_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  companyName: true,
  tier: true,
  subscriptionExpiry: true,
  maxRecruiterSeats: true,
  accountManagerName: true,
  hasCvAccess: true,
} as const;

export class PlanChangeError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function planEmail(name: string, company: string, input: PlanChangeInput, expiry: Date | null, seats: number): string {
  const until = expiry ? expiry.toLocaleDateString("en-PK", { year: "numeric", month: "long", day: "numeric" }) : null;
  const body =
    input.tier === "FREE"
      ? `<p><strong>${escapeHtml(company)}</strong> is now on the Free plan. Your job posts and applicants are untouched.</p>`
      : `<p><strong>${escapeHtml(company)}</strong> is now on the <strong>${PLAN_LABEL[input.tier]}</strong> plan${until ? ` until <strong>${until}</strong>` : ""}.</p>
         <ul style="color:#4b5563;line-height:1.8;padding-left:20px">
           <li>Premium listing placement on your job posts</li>
           ${input.tier === "ENTERPRISE" ? `<li>Candidate database search</li><li>${seats} recruiter seat${seats === 1 ? "" : "s"}</li>` : ""}
         </ul>`;
  return `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#111827">
      <h2 style="color:#0e4d36;margin-top:0">Your plan has been updated</h2>
      <p>Hi ${escapeHtml(name)},</p>
      ${body}
      <a href="${SITE_URL}/recruiter/dashboard" style="display:inline-block;margin-top:16px;padding:12px 24px;background:#0e4d36;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:600">Go to dashboard</a>
      <p style="margin-top:28px;padding-top:16px;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px">PakTechJobs &middot; Pakistan's Tech Job Board</p>
    </div>`;
}

/** Applies a plan change to a recruiter. Throws PlanChangeError for a bad target. */
export async function applyPlanChange(adminId: string, userId: string, input: PlanChangeInput, now = new Date()) {
  const user = await prisma.user.findFirst({
    where: { id: userId, role: "RECRUITER" },
    select: { id: true, name: true, email: true, companyName: true, tier: true, subscriptionExpiry: true },
  });
  if (!user) throw new PlanChangeError("Recruiter not found.", 404);

  const fields = computePlanChange(now, user, input);
  const [updated, closed] = await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: fields, select: PLAN_USER_SELECT }),
    // The request is answered once the plan is set, whichever plan was asked for.
    prisma.planEnquiry.updateMany({
      where: { recruiterId: userId, status: "OPEN" },
      data: { status: "CLOSED", handledAt: now, handledById: adminId },
    }),
  ]);

  const emailed = await sendEmail({
    to: user.email,
    subject: input.tier === "FREE" ? "Your PakTechJobs plan has changed" : `Your PakTechJobs ${PLAN_LABEL[input.tier]} plan is active`,
    html: planEmail(user.name, user.companyName || user.name, input, fields.subscriptionExpiry, fields.maxRecruiterSeats),
  });

  return { user: updated, requestsClosed: closed.count, emailed };
}
