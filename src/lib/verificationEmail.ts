import { emailVerifyToken } from "@/lib/authTokens";
import { sendEmail } from "@/lib/email";
import { escapeHtml } from "@/lib/escapeHtml";

export function sendVerificationEmail(user: { id: string; email: string; name: string | null }): Promise<boolean> {
  const base = process.env.NEXTAUTH_URL ?? "https://www.paktechjobs.com";
  const url = `${base}/api/auth/verify-email?token=${emailVerifyToken(user.id)}&userId=${user.id}`;
  const firstName = escapeHtml((user.name ?? "").split(" ")[0] || "there");
  return sendEmail({
    to: user.email,
    subject: "Confirm your email for PakTechJobs",
    html: `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.6;color:#15181c;max-width:520px">
      <p>Hi ${firstName},</p>
      <p>Thanks for joining PakTechJobs. Confirm this is your email address so employers can reach you:</p>
      <p><a href="${url}" style="display:inline-block;background:#0e4d36;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Confirm email</a></p>
      <p style="color:#5c6672;font-size:13px">The link works for 24 hours. If you didn't create this account, ignore this email.</p>
    </div>`,
  });
}
