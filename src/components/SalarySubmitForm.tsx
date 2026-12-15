"use client";

import { useState } from "react";

const CITIES = ["Lahore", "Karachi", "Islamabad", "Rawalpindi", "Remote", "Other"];
const LEVELS = ["Junior (0-2 yrs)", "Mid (2-5 yrs)", "Senior (5+ yrs)", "Lead / Manager"];

export default function SalarySubmitForm() {
  const [form, setForm] = useState({ role: "", city: "", level: "", salary: "", stack: "", email: "" });
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");

  const set = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErr("");
    try {
      const res = await fetch("/api/salary-submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.ok) setDone(true);
      else setErr((await res.json()).error || "Couldn't save your salary. Check the fields and try again.");
    } catch {
      setErr("You appear to be offline. Try again when you're connected.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="panel p-6 sm:p-8" aria-labelledby="salary-heading">
      <h2 id="salary-heading" className="text-[22px] font-semibold leading-tight tracking-[-0.01em]">Add your salary</h2>
      <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-muted">
        Anonymous. Every submission makes the salary guides more accurate for the next developer negotiating an offer.
      </p>
      {done ? (
        <p className="mt-5 rounded-lg bg-primary-light px-4 py-3 text-[15px]" role="status">
          Thanks — your salary is in the review queue and will be added to the guides once checked.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-5 grid gap-3 sm:grid-cols-2">
          <label className="text-[13px] font-medium text-muted">Role
            <input name="role" required value={form.role} onChange={set} placeholder="React Developer" className="field mt-1" />
          </label>
          <label className="text-[13px] font-medium text-muted">City
            <select name="city" required value={form.city} onChange={set} className="field mt-1">
              <option value="">Choose a city</option>
              {CITIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="text-[13px] font-medium text-muted">Experience
            <select name="level" required value={form.level} onChange={set} className="field mt-1">
              <option value="">Choose a level</option>
              {LEVELS.map((l) => <option key={l}>{l}</option>)}
            </select>
          </label>
          <label className="text-[13px] font-medium text-muted">Monthly salary (PKR)
            <input name="salary" required type="number" min="10000" inputMode="numeric" value={form.salary} onChange={set} placeholder="150000" className="field mt-1 tabular" />
          </label>
          <label className="text-[13px] font-medium text-muted sm:col-span-2">Stack (optional)
            <input name="stack" value={form.stack} onChange={set} placeholder="React, Node.js, PostgreSQL" className="field mt-1" />
          </label>
          {err && <p className="text-[14px] text-danger sm:col-span-2" role="alert">{err}</p>}
          <div className="sm:col-span-2">
            <button type="submit" disabled={submitting} className="btn btn-primary disabled:opacity-60">
              {submitting ? "Saving…" : "Add my salary"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
