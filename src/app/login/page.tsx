"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import AuthCard, { Notice } from "@/components/AuthCard";
import { safeNextPath } from "@/lib/safeNextPath";

const ERRORS: Record<string, string> = {
  Unauthorized: "You don't have access to that page.",
  InvalidVerificationLink: "That confirmation link isn't valid. Sign in and we'll help you from there.",
  VerificationLinkResent: "That confirmation link had expired, so we've emailed you a new one.",
  VerificationLinkExpired: "That confirmation link has expired. Try it again in an hour and we'll email you a new one.",
  VerificationFailed: "We couldn't confirm your email. Try the link again.",
};

function LoginForm() {
  const params = useSearchParams();
  const next = safeNextPath(params.get("callbackUrl"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(ERRORS[params.get("error") ?? ""] ?? "");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = await signIn("credentials", { email, password, redirect: false });
      if (result?.error) {
        setError("That email and password don't match. Check them, or reset your password.");
        return;
      }
      const role = (await (await fetch("/api/auth/session")).json())?.user?.role;
      const home = role === "RECRUITER" ? "/recruiter/dashboard" : role === "ADMIN" ? "/admin" : "/dashboard";
      // A full load so the new session is picked up everywhere.
      window.location.replace(next ?? home);
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  const registerHref = next ? `/register?callbackUrl=${encodeURIComponent(next)}` : "/register";

  return (
    <AuthCard title="Sign in" lead={next?.startsWith("/jobs/") ? "Sign in to apply. You'll go straight back to the job." : "Welcome back to PakTechJobs."}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {params.get("verified") && <Notice tone="ok">Email confirmed. Sign in to continue.</Notice>}
        <label className="block text-[14px] font-medium">Email
          <input type="email" required autoComplete="email" className="field mt-1" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="password" className="text-[14px] font-medium">Password</label>
            <Link href="/forgot-password" className="text-[13px] text-primary hover:underline">Forgot password?</Link>
          </div>
          <input id="password" type="password" required autoComplete="current-password" className="field mt-1" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        <button type="submit" disabled={loading} className="btn btn-primary h-11 w-full">{loading ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="mt-5 text-center text-[14px] text-muted">
        New here? <Link href={registerHref} className="font-medium text-primary hover:underline">Create a free account</Link>
      </p>
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
