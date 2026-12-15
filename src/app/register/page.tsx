"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import AuthCard, { Notice } from "@/components/AuthCard";
import { safeNextPath } from "@/lib/safeNextPath";

type Role = "APPLICANT" | "RECRUITER";

const ROLE_COPY: Record<Role, { tab: string; lead: string }> = {
  APPLICANT: { tab: "I'm looking for work", lead: "Apply in one step, save jobs and get matching roles by email." },
  RECRUITER: { tab: "I'm hiring", lead: "Post jobs for free and manage applicants in one place." },
};

export default function RegisterPage() {
  const [role, setRole] = useState<Role>("APPLICANT");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [businessEmail, setBusinessEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [next, setNext] = useState<string | null>(null);
  // Honeypot; see /api/auth/register.
  const [website, setWebsite] = useState("");
  // When the form was opened; the server rejects sign-ups sent too quickly.
  const [startedAt] = useState(() => Date.now());

  // Links from "Post a job", pricing and employer outreach arrive as
  // /register?role=recruiter&company=Acme; "Apply" links carry callbackUrl.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("role")?.toLowerCase() === "recruiter") setRole("RECRUITER");
    const company = params.get("company")?.trim();
    if (company) setCompanyName(company.slice(0, 120));
    setNext(safeNextPath(params.get("callbackUrl")));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const body: Record<string, string | number> = { name, email, password, role, website, startedAt };
      if (role === "RECRUITER") {
        body.companyName = companyName;
        body.businessEmail = businessEmail;
      }
      const res = await fetch("/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Couldn't create the account. Try again.");
        return;
      }
      // Sign straight in rather than making people type their password again.
      const signedIn = await signIn("credentials", { email, password, redirect: false });
      const home = role === "RECRUITER" ? "/recruiter/dashboard?welcome=1" : "/dashboard/profile?welcome=1";
      window.location.replace(signedIn?.error ? `/login${next ? `?callbackUrl=${encodeURIComponent(next)}` : ""}` : next ?? home);
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard title="Create your account" lead={ROLE_COPY[role].lead}>
      <div role="tablist" aria-label="Account type" className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-surface p-1">
        {(["APPLICANT", "RECRUITER"] as Role[]).map((r) => (
          <button
            key={r}
            type="button"
            role="tab"
            aria-selected={role === r}
            onClick={() => setRole(r)}
            className={`rounded-md py-2 text-[14px] font-medium ${role === r ? "bg-card text-foreground shadow-sm" : "text-muted hover:text-foreground"}`}
          >
            {ROLE_COPY[r].tab}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Hidden from people and screen readers; bots fill it in. */}
        <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
          <label htmlFor="website">Website</label>
          <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </div>
        <label className="block text-[14px] font-medium">Full name
          <input type="text" required autoComplete="name" className="field mt-1" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block text-[14px] font-medium">Email
          <input type="email" required autoComplete="email" className="field mt-1" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block text-[14px] font-medium">Password
          <input type="password" required minLength={8} autoComplete="new-password" className="field mt-1" value={password} onChange={(e) => setPassword(e.target.value)} />
          <span className="mt-1 block text-[13px] font-normal text-muted">At least 8 characters.</span>
        </label>

        {role === "RECRUITER" && (
          <>
            <label className="block text-[14px] font-medium">Company name
              <input type="text" required autoComplete="organization" className="field mt-1" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
            </label>
            <label className="block text-[14px] font-medium">Work email
              <input type="email" required className="field mt-1" value={businessEmail} onChange={(e) => setBusinessEmail(e.target.value)} placeholder="you@yourcompany.com" />
              <span className="mt-1 block text-[13px] font-normal text-muted">We use it to confirm you work there. Jobs go live once we&apos;ve checked, usually within a working day.</span>
            </label>
          </>
        )}

        {error && (
          <Notice tone="error">
            {error}{" "}
            {error.includes("already exists") && <Link href="/forgot-password" className="font-medium underline">Reset your password</Link>}
          </Notice>
        )}

        <button type="submit" disabled={loading} className="btn btn-primary h-11 w-full">{loading ? "Creating account…" : "Create account"}</button>
        <p className="text-center text-[13px] text-muted">
          By creating an account you agree to the <Link href="/terms" className="underline">terms</Link> and <Link href="/privacy" className="underline">privacy policy</Link>.
        </p>
      </form>

      <p className="mt-5 text-center text-[14px] text-muted">
        Already have an account?{" "}
        <Link href={next ? `/login?callbackUrl=${encodeURIComponent(next)}` : "/login"} className="font-medium text-primary hover:underline">Sign in</Link>
      </p>
    </AuthCard>
  );
}
