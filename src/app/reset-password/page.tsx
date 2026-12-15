"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import AuthCard, { Notice } from "@/components/AuthCard";

function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) return setError("The two passwords don't match.");
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/auth/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't change the password. Try again.");
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <AuthCard title="This link is incomplete">
        <p className="text-[15px] text-muted">Open the link from your email again, or <Link href="/forgot-password" className="font-medium text-primary hover:underline">ask for a new one</Link>.</p>
      </AuthCard>
    );
  }
  if (done) {
    return (
      <AuthCard title="Password changed">
        <Link href="/login" className="btn btn-primary h-11 w-full">Sign in</Link>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Choose a new password">
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-[14px] font-medium">New password
          <input type="password" required minLength={8} autoComplete="new-password" className="field mt-1" value={password} onChange={(e) => setPassword(e.target.value)} />
          <span className="mt-1 block text-[13px] font-normal text-muted">At least 8 characters.</span>
        </label>
        <label className="block text-[14px] font-medium">Repeat it
          <input type="password" required minLength={8} autoComplete="new-password" className="field mt-1" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
        {error && (
          <Notice tone="error">
            {error}{" "}
            {error.includes("expired") && <Link href="/forgot-password" className="font-medium underline">Get a new link</Link>}
          </Notice>
        )}
        <button className="btn btn-primary h-11 w-full" disabled={busy}>{busy ? "Saving…" : "Save new password"}</button>
      </form>
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetForm />
    </Suspense>
  );
}
