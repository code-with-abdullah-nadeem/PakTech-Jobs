"use client";

import { useEffect, useState } from "react";
import type { EmployerTier } from "@/lib/enterpriseTier";

type Kind = "PREMIUM" | "ENTERPRISE";

interface Enquiry {
  id: string;
  kind: Kind;
  status: "OPEN" | "CLOSED";
  createdAt: string;
}

const OPTIONS: { kind: Kind; plan: string; blurb: string }[] = [
  { kind: "PREMIUM", plan: "Pro", blurb: "Premium placement on every job you post." },
  { kind: "ENTERPRISE", plan: "Enterprise", blurb: "Search the CV database, extra recruiter seats and a named account manager." },
];

const LABEL: Record<EmployerTier, string> = { FREE: "Free", PRO: "Pro", ENTERPRISE: "Enterprise" };
const fmt = (d: string) => new Date(d).toLocaleDateString("en-PK", { year: "numeric", month: "short", day: "numeric" });

/**
 * The recruiter's plan, and a way to ask for Pro or Enterprise (or to renew).
 * Each request becomes a plan enquiry the admin sees in Admin → Plans.
 */
export default function PlanCard({ tier, subscriptionExpiry }: { tier: EmployerTier; subscriptionExpiry: string | null }) {
  const [open, setOpen] = useState<Record<Kind, Enquiry | undefined>>({ PREMIUM: undefined, ENTERPRISE: undefined });
  const [asking, setAsking] = useState<Kind | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/plan-enquiries")
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: Enquiry[]) => {
        const next: Record<Kind, Enquiry | undefined> = { PREMIUM: undefined, ENTERPRISE: undefined };
        for (const e of Array.isArray(rows) ? rows : []) if (e.status === "OPEN" && !next[e.kind]) next[e.kind] = e;
        setOpen(next);
      })
      .catch(() => {});
  }, []);

  const daysLeft = subscriptionExpiry ? Math.ceil((new Date(subscriptionExpiry).getTime() - Date.now()) / 86_400_000) : null;
  const renewSoon = tier !== "FREE" && daysLeft !== null && daysLeft <= 14;

  // What this recruiter can ask for: an upgrade, or a renewal of their current plan.
  const choices = OPTIONS.filter((o) => {
    if (tier === "FREE") return true;
    if (tier === "PRO") return o.kind === "ENTERPRISE" || renewSoon;
    return o.kind === "ENTERPRISE" && renewSoon;
  });

  async function send(kind: Kind) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/plan-enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, message: note.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok && res.status !== 409) throw new Error(data.error ?? "Couldn't send your request. Try again.");
      setOpen((o) => ({ ...o, [kind]: { id: data.id ?? "sent", kind, status: "OPEN", createdAt: data.createdAt ?? new Date().toISOString() } }));
      setAsking(null);
      setNote("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="plan" aria-labelledby="plan-heading" className="mb-4 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="plan-heading" className="text-[15px] font-semibold text-foreground">
          Your plan: {LABEL[tier]}
        </h2>
        {tier !== "FREE" && (
          <p className={`text-[14px] ${renewSoon ? "font-medium text-danger" : "text-muted"}`}>
            {subscriptionExpiry
              ? daysLeft! > 0
                ? `Active until ${fmt(subscriptionExpiry)}${renewSoon ? ` (${daysLeft} day${daysLeft === 1 ? "" : "s"} left)` : ""}`
                : `Ended ${fmt(subscriptionExpiry)}`
              : "No end date"}
          </p>
        )}
      </div>

      {choices.length > 0 && (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {choices.map((o) => {
            const pending = open[o.kind];
            const renew = (o.kind === "PREMIUM" && tier === "PRO") || (o.kind === "ENTERPRISE" && tier === "ENTERPRISE");
            const action = renew ? `Renew ${o.plan}` : `Ask about ${o.plan}`;
            return (
              <li key={o.kind} className="rounded-lg border border-border p-3">
                <p className="text-[15px] font-medium text-foreground">{o.plan}</p>
                <p className="mt-0.5 text-[14px] text-muted">{o.blurb}</p>
                {pending ? (
                  <p role="status" className="mt-2 text-[14px] font-medium text-success">
                    Requested {fmt(pending.createdAt)}. We&apos;ll reply within one working day.
                  </p>
                ) : asking === o.kind ? (
                  <div className="mt-2 space-y-2">
                    <label className="block text-[14px] font-medium text-foreground">
                      Anything we should know? <span className="font-normal text-muted">(optional)</span>
                      <textarea
                        autoFocus
                        rows={2}
                        maxLength={500}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder={o.kind === "ENTERPRISE" ? "e.g. team size, how many seats you need" : "e.g. how many jobs you post a month"}
                        className="field mt-1"
                      />
                    </label>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => send(o.kind)} disabled={busy} className="btn btn-primary h-9 px-3 text-[14px] disabled:opacity-50">
                        {busy ? "Sending…" : "Send request"}
                      </button>
                      <button type="button" onClick={() => { setAsking(null); setError(""); }} className="btn btn-quiet h-9 px-3 text-[14px]">
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => { setAsking(o.kind); setNote(""); setError(""); }} className="btn btn-quiet mt-2 h-9 px-3 text-[14px]">
                    {action}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {error && <p role="alert" className="mt-2 text-[14px] text-danger">{error}</p>}
    </section>
  );
}
