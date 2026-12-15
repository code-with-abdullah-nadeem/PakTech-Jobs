"use client";

import { useState } from "react";

export default function NewsletterSignup() {
  const [email, setEmail] = useState("");
  const [skill, setSkill] = useState("");
  const [jobType, setJobType] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const skills = ["React", "Node.js", "Python / AI", "Full Stack", "DevOps", "Cybersecurity", "Other"];
  const jobTypes = ["Remote", "On-site", "Both"];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, skill, jobType }),
      });

      if (res.ok) {
        setSubmitted(true);
        setEmail("");
      } else {
        const data = await res.json();
        setError(data.error || "Something went wrong. Please try again.");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="panel p-6 sm:p-8" aria-labelledby="digest-heading">
      <h2 id="digest-heading" className="text-[22px] font-semibold leading-tight tracking-[-0.01em]">
        New jobs in your inbox
      </h2>
      <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-muted">
        One email a week with the roles that match your stack. Unsubscribe from any email in one click.
      </p>

      {!submitted ? (
        <form onSubmit={handleSubmit} className="mt-5 grid gap-2 sm:grid-cols-2">
          <label className="sr-only" htmlFor="nl-email">Email</label>
          <input id="nl-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="field sm:col-span-2" />
          <label className="sr-only" htmlFor="nl-skill">Skill</label>
          <select id="nl-skill" required value={skill} onChange={(e) => setSkill(e.target.value)} className="field">
            <option value="" disabled>Your stack</option>
            {skills.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <label className="sr-only" htmlFor="nl-type">Work type</label>
          <select id="nl-type" required value={jobType} onChange={(e) => setJobType(e.target.value)} className="field">
            <option value="" disabled>Remote or on-site</option>
            {jobTypes.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <button type="submit" disabled={loading} className="btn btn-primary h-11 disabled:opacity-60 sm:col-span-2">
            {loading ? "Subscribing…" : "Subscribe"}
          </button>
          {error && <p className="text-[14px] text-danger sm:col-span-2" role="alert">{error}</p>}
        </form>
      ) : (
        <p className="mt-5 rounded-lg bg-primary-light px-4 py-3 text-[15px] text-foreground" role="status">
          You&apos;re subscribed. Your first digest arrives on Monday.
        </p>
      )}
    </section>
  );
}
