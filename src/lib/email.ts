import { escapeHtml } from "@/lib/escapeHtml";
import { Resend } from "resend";

// Created on first send, not at import: the constructor throws without a key,
// which would take down every route that merely imports this module.
let defaultClient: Resend | null = null;
const resendClient = () => (defaultClient ??= new Resend(process.env.EMAIL_SERVER_PASSWORD));
const FROM = process.env.EMAIL_FROM || "noreply@paktechjobs.com";

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
}

/**
 * Sends an email. Never throws — a failed send is logged and reported via the
 * return value so callers can decide whether to record it.
 *
 * Returns true only when Resend accepted the message. The re-engagement system
 * relies on this: an EmailLog row is written only for a genuine send, so the
 * admin dashboard never overstates what actually went out.
 */
export async function sendEmail(payload: EmailPayload): Promise<boolean> {
  return (await sendEmailDetailed(payload)).ok;
}

export interface DetailedEmailPayload extends EmailPayload {
  from?: string;
  replyTo?: string;
  text?: string;
  headers?: Record<string, string>;
}

/**
 * Like sendEmail, but returns Resend's message id (used to match bounce and
 * complaint webhooks back to the send) and accepts sender overrides.
 *
 * Outreach passes `client` so cold mail can run on its own Resend key/domain;
 * a reputation problem there then cannot take down transactional mail.
 */
export async function sendEmailDetailed(
  payload: DetailedEmailPayload,
  client?: Resend
): Promise<{ ok: boolean; id: string | null; error?: string }> {
  try {
    const { data, error } = await (client ?? resendClient()).emails.send({
      from: payload.from ?? FROM,
      to: payload.to,
      subject: payload.subject,
      html: payload.html,
      ...(payload.text ? { text: payload.text } : {}),
      ...(payload.replyTo ? { replyTo: payload.replyTo } : {}),
      ...(payload.headers ? { headers: payload.headers } : {}),
    });
    if (error) {
      console.error("[email] send rejected:", error);
      return { ok: false, id: null, error: error.message };
    }
    return { ok: true, id: data?.id ?? null };
  } catch (error) {
    console.error("[email] send error:", error);
    return { ok: false, id: null, error: error instanceof Error ? error.message : String(error) };
  }
}

// ── Email templates ──────────────────────────────────────────────────────────

export function stageChangeEmail(opts: {
  applicantName: string;
  jobTitle: string;
  company: string;
  newStage: string;
  applicationId: string;
}): string {
  const stageLabels: Record<string, string> = {
    SEEN: "Your application has been viewed",
    SHORTLISTED: "You've been shortlisted! 🎉",
    INTERVIEW: "You've been invited to interview! 🎯",
    OFFER: "You've received an offer! 🏆",
    REJECTED: "Application update",
  };
  const headline = stageLabels[opts.newStage] || "Application status updated";
  return `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px">
      <h2 style="color:#0a66c2">${headline}</h2>
      <p>Hi ${escapeHtml(opts.applicantName)},</p>
      <p>Your application for <strong>${escapeHtml(opts.jobTitle)}</strong> at <strong>${escapeHtml(opts.company)}</strong> has been updated.</p>
      <p>New status: <strong>${opts.newStage}</strong></p>
      <a href="${process.env.NEXTAUTH_URL}/dashboard" style="display:inline-block;margin-top:16px;padding:12px 24px;background:#0a66c2;color:white;border-radius:8px;text-decoration:none">View Application</a>
      <p style="margin-top:24px;color:#6b7280;font-size:12px">PakTechJobs · Pakistan's #1 Tech Job Board</p>
    </div>
  `;
}

export function interviewInviteEmail(opts: {
  applicantName: string;
  jobTitle: string;
  company: string;
  slots: string[];
}): string {
  const slotList = opts.slots.map(s => `<li>${new Date(s).toLocaleString()}</li>`).join("");
  return `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px">
      <h2 style="color:#0a66c2">Interview Invitation 🎯</h2>
      <p>Hi ${escapeHtml(opts.applicantName)},</p>
      <p>You've been invited to interview for <strong>${escapeHtml(opts.jobTitle)}</strong> at <strong>${escapeHtml(opts.company)}</strong>.</p>
      <p>Please select one of the following time slots:</p>
      <ul>${slotList}</ul>
      <a href="${process.env.NEXTAUTH_URL}/dashboard/interviews" style="display:inline-block;margin-top:16px;padding:12px 24px;background:#0a66c2;color:white;border-radius:8px;text-decoration:none">Select Time Slot</a>
      <p style="margin-top:24px;color:#6b7280;font-size:12px">PakTechJobs · Pakistan's #1 Tech Job Board</p>
    </div>
  `;
}

export function offerEmail(opts: {
  applicantName: string;
  jobTitle: string;
  company: string;
}): string {
  return `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px">
      <h2 style="color:#f59e0b">Congratulations! You have an offer 🏆</h2>
      <p>Hi ${escapeHtml(opts.applicantName)},</p>
      <p><strong>${escapeHtml(opts.company)}</strong> has extended an offer for <strong>${escapeHtml(opts.jobTitle)}</strong>.</p>
      <a href="${process.env.NEXTAUTH_URL}/dashboard" style="display:inline-block;margin-top:16px;padding:12px 24px;background:#f59e0b;color:white;border-radius:8px;text-decoration:none">View Details</a>
      <p style="margin-top:24px;color:#6b7280;font-size:12px">PakTechJobs · Pakistan's #1 Tech Job Board</p>
    </div>
  `;
}
