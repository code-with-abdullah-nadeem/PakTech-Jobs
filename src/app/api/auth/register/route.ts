import { NextRequest, NextResponse } from "next/server";
import { markLeadConverted } from "@/lib/outreach/leads";
import { rateLimit } from "@/lib/rateLimit";
import { emailVerifyToken } from "@/lib/authTokens";
import { sendEmail } from "@/lib/email";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { Role } from "@prisma/client";
import {
  notifyAdmins,
  adminEmailShell,
  adminTable,
  adminRow,
  adminCta,
  escapeHtml,
} from "@/lib/adminAlerts";

const MIN_FORM_MS = 3_000;
const MAX_FORM_MS = 24 * 60 * 60 * 1000;

interface RegisterBody {
  email: string;
  password: string;
  name: string;
  role?: Role;
  companyName?: string;
  businessEmail?: string;
  /** Honeypot: hidden from people, filled in by form-spamming bots. */
  website?: string;
  /** When the form was opened (ms since epoch); see the timing check below. */
  startedAt?: number;
}

export async function POST(req: NextRequest) {
  // A bot created 63 spam accounts in two days through this route. A real
  // person signs up once; five an hour per IP covers shared office networks.
  const limited = await rateLimit(req, {
    prefix: "register",
    limit: 5,
    windowSeconds: 3600,
    message: "Too many sign-ups from this network. Try again in an hour.",
  });
  if (limited) return limited;

  let body: RegisterBody;

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { email, password, name, role = Role.APPLICANT, companyName, businessEmail, website } = body;

  if (typeof website === "string" && website.trim() !== "") {
    return NextResponse.json({ error: "Registration failed" }, { status: 400 });
  }

  // Timing check: the sign-up form sends when it was opened. Scripts that post
  // straight to this route send nothing, and bots that drive the form submit
  // within a second; a person needs a few seconds to type a name, email and
  // password. Forms left open for over a day must be reloaded.
  const age = Date.now() - Number(body.startedAt);
  if (!Number.isFinite(age) || age < MIN_FORM_MS || age > MAX_FORM_MS) {
    return NextResponse.json(
      { error: "Please reload the page and try again." },
      { status: 400 }
    );
  }

  // Public sign-up can never create an ADMIN (or any unknown role).
  if (role !== "APPLICANT" && role !== "RECRUITER") {
    return NextResponse.json({ error: "Invalid account type" }, { status: 400 });
  }
  if (typeof name !== "string" || name.length > 100 || (typeof password === "string" && password.length > 128)) {
    return NextResponse.json({ error: "Name or password is too long" }, { status: 400 });
  }

  // Basic field validation
  if (!email || !password || !name) {
    return NextResponse.json(
      { error: "email, password, and name are required" },
      { status: 400 }
    );
  }

  if (typeof email !== "string" || !email.includes("@")) {
    return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
  }

  if (typeof password !== "string" || password.length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters" },
      { status: 400 }
    );
  }

  // Recruiter-specific requirements (Requirement 1.3)
  if (role === Role.RECRUITER) {
    if (!companyName || !businessEmail) {
      return NextResponse.json(
        { error: "Recruiters must provide a company name and business email" },
        { status: 400 }
      );
    }
    if (typeof businessEmail !== "string" || !businessEmail.includes("@")) {
      return NextResponse.json(
        { error: "Invalid business email address" },
        { status: 400 }
      );
    }
  }

  // Enforce unique email (Requirement 1.6)
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json(
      { error: "An account with this email already exists" },
      { status: 409 }
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      name,
      role,
      ...(role === Role.RECRUITER && {
        companyName,
        businessEmail,
        // Requirement 1.5 — new Recruiter accounts start unverified;
        // an Admin must approve the account before Job_Posts can be published.
        recruiterVerified: false,
      }),
    },
    select: { id: true, email: true, name: true, role: true },
  });

  // Send pending verification notification to recruiter
  if (role === Role.RECRUITER) {
    // Stop any outreach sequence to this person or their company.
    await markLeadConverted(user.id, [email, businessEmail as string]).catch((e) =>
      console.error("[register] lead conversion failed:", e)
    );

    await prisma.notification.create({
      data: {
        userId: user.id,
        type: "RECRUITER_APPROVED", // reusing closest type
        title: "Account Under Review",
        body: "Your recruiter account is pending admin verification. You'll be notified once approved and can then start posting jobs.",
      },
    });

    // Tell the admin straight away — a recruiter cannot post until they are
    // approved, so an unnoticed signup is a stalled customer.
    await notifyAdmins({
      type: "RECRUITER_REGISTERED",
      title: "New recruiter registered",
      body: `${companyName} (${name}) signed up and needs verification.`,
      data: { userId: user.id },
      emailSubject: `New recruiter awaiting verification: ${companyName}`,
      emailHtml: adminEmailShell(`
        <h2 style="color:#0a66c2;margin-top:0">New recruiter registered</h2>
        <p>A recruiter account was created and is waiting for your approval.
           They cannot post a job until you verify them.</p>
        ${adminTable(
          [
            adminRow("Name", escapeHtml(name)),
            adminRow("Company", escapeHtml(companyName as string)),
            adminRow("Login email", escapeHtml(email)),
            adminRow("Business email", escapeHtml(businessEmail as string)),
            adminRow("Registered", new Date().toLocaleString("en-PK")),
          ].join("")
        )}
        ${adminCta("/admin", "Review in admin panel")}
      `),
    });
  }

  const base = process.env.NEXTAUTH_URL ?? "https://www.paktechjobs.com";
  const verificationUrl = `${base}/api/auth/verify-email?token=${emailVerifyToken(user.id)}&userId=${user.id}`;
  const firstName = escapeHtml(name.split(" ")[0] ?? "");
  await sendEmail({
    to: email,
    subject: "Confirm your email for PakTechJobs",
    html: `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.6;color:#15181c;max-width:520px">
      <p>Hi ${firstName},</p>
      <p>Thanks for joining PakTechJobs. Confirm this is your email address so employers can reach you:</p>
      <p><a href="${verificationUrl}" style="display:inline-block;background:#0e4d36;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Confirm email</a></p>
      <p style="color:#5c6672;font-size:13px">If you didn't create this account, ignore this email.</p>
    </div>`,
  }).catch((e) => console.error("[register] verification email failed:", e));

  return NextResponse.json(
    {
      message: "Account created. Please check your email to verify your account.",
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    },
    { status: 201 }
  );
}
