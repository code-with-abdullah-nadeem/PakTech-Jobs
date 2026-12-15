"use client";

import { useState } from "react";
import Link from "next/link";
import AuthCard, { Notice } from "@/components/AuthCard";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/auth/forgot-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't send the link. Try again.");
      setSent(data.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard title="Reset your password" lead="Enter the email you signed up with and we'll send you a link to choose a new password.">
      {sent ? (
        <div className="space-y-4">
          <Notice tone="ok">{sent}</Notice>
          <p className="text-[14px] text-muted">Not there? Check your spam folder, or <button className="font-medium text-primary hover:underline" onClick={() => setSent("")}>try again</button>.</p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-[14px] font-medium">Email
            <input type="email" required autoComplete="email" className="field mt-1" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {error && <Notice tone="error">{error}</Notice>}
          <button className="btn btn-primary h-11 w-full" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
        </form>
      )}
      <p className="mt-5 text-center text-[14px] text-muted"><Link href="/login" className="font-medium text-primary hover:underline">Back to sign in</Link></p>
    </AuthCard>
  );
}
