"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_ENTERPRISE_SEATS, PLAN_DURATIONS, PLAN_LABEL, tierForEnquiry, type PlanTier } from "@/lib/planChange";

interface PlanUser {
  id: string;
  name: string;
  email: string;
  companyName: string | null;
  tier: PlanTier;
  subscriptionExpiry: string | null;
  maxRecruiterSeats: number;
  accountManagerName: string | null;
  hasCvAccess: boolean;
}

interface PlanRequest {
  id: string;
  kind: "PREMIUM" | "ENTERPRISE";
  message: string | null;
  createdAt: string;
  recruiter: PlanUser;
}

/** What the inline plan form is open for: which recruiter, and which plan to start on. */
interface Editing {
  key: string;
  user: PlanUser;
  tier: Exclude<PlanTier, "FREE">;
}

const fmtDate = (d: string) => new Date(d).toLocaleDateString("en-PK", { year: "numeric", month: "short", day: "numeric" });

function daysLeft(expiry: string | null): number | null {
  if (!expiry) return null;
  return Math.ceil((new Date(expiry).getTime() - Date.now()) / 86_400_000);
}

function TierBadge({ tier }: { tier: PlanTier }) {
  const cls =
    tier === "ENTERPRISE" ? "bg-accent-soft text-accent" : tier === "PRO" ? "bg-primary-light text-primary" : "bg-surface text-muted";
  return <span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${cls}`}>{PLAN_LABEL[tier]}</span>;
}

function Who({ user }: { user: PlanUser }) {
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-foreground">{user.companyName || user.name}</span>
        <TierBadge tier={user.tier} />
      </div>
      <p className="text-[13px] text-muted">
        {user.companyName ? `${user.name} · ` : ""}
        {user.email}
      </p>
    </div>
  );
}

async function send<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "Something went wrong.");
  return data as T;
}

/** The one form used everywhere: pick a plan and a duration, then confirm. */
function PlanForm({ editing, onDone, onCancel }: { editing: Editing; onDone: (msg: string) => void; onCancel: () => void }) {
  const { user } = editing;
  const [tier, setTier] = useState<Exclude<PlanTier, "FREE">>(editing.tier);
  const [months, setMonths] = useState<number>(user.tier === editing.tier ? 12 : 1);
  const [custom, setCustom] = useState("");
  const [seats, setSeats] = useState(String(user.tier === "ENTERPRISE" ? user.maxRecruiterSeats : DEFAULT_ENTERPRISE_SEATS));
  const [manager, setManager] = useState(user.accountManagerName ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const duration = custom ? Number(custom) : months;
  const left = daysLeft(user.subscriptionExpiry);
  const renewing = user.tier === tier && left !== null && left > 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await send<{ user: PlanUser; emailed: boolean }>("/api/admin/plans", {
        userId: user.id,
        tier,
        durationMonths: duration,
        ...(tier === "ENTERPRISE" ? { seats: Number(seats), accountManagerName: manager.trim() || null } : {}),
      });
      const until = r.user.subscriptionExpiry ? ` until ${fmtDate(r.user.subscriptionExpiry)}` : "";
      onDone(`${user.companyName || user.name} is now ${PLAN_LABEL[r.user.tier]}${until}.${r.emailed ? " They've been emailed." : ""}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-4 rounded-lg border border-border bg-surface p-4">
      <fieldset>
        <legend className="mb-2 text-[14px] font-medium">Plan</legend>
        <div className="flex gap-2">
          {(["PRO", "ENTERPRISE"] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tier === t}
              onClick={() => setTier(t)}
              className={`btn h-10 px-4 ${tier === t ? "btn-primary" : "btn-quiet"}`}
            >
              {PLAN_LABEL[t]}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[13px] text-muted">
          {tier === "PRO" ? "Premium listings on every post." : "Premium listings, CV database search, extra recruiter seats and an account manager."}
        </p>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-[14px] font-medium">{renewing ? "Add" : "Length"}</legend>
        <div className="flex flex-wrap items-center gap-2">
          {PLAN_DURATIONS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={!custom && months === m}
              onClick={() => { setMonths(m); setCustom(""); }}
              className={`btn h-10 px-4 ${!custom && months === m ? "btn-primary" : "btn-quiet"}`}
            >
              {m === 12 ? "1 year" : `${m} month${m === 1 ? "" : "s"}`}
            </button>
          ))}
          <label className="flex items-center gap-2 text-[14px] text-muted">
            or
            <input
              type="number" min={1} max={60} inputMode="numeric" placeholder="months"
              value={custom} onChange={(e) => setCustom(e.target.value)}
              className="field h-10 w-28"
              aria-label="Custom number of months"
            />
          </label>
        </div>
        {renewing && (
          <p className="mt-2 text-[13px] text-muted">
            Their {PLAN_LABEL[tier]} plan has {left} day{left === 1 ? "" : "s"} left; this is added on top.
          </p>
        )}
      </fieldset>

      {tier === "ENTERPRISE" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-[14px] font-medium">
            Recruiter seats
            <input type="number" min={1} max={50} required value={seats} onChange={(e) => setSeats(e.target.value)} className="field mt-1" />
          </label>
          <label className="block text-[14px] font-medium">
            Account manager <span className="font-normal text-muted">(optional)</span>
            <input type="text" maxLength={80} value={manager} onChange={(e) => setManager(e.target.value)} placeholder="e.g. Sara Ahmed" className="field mt-1" />
          </label>
        </div>
      )}

      {error && <p role="alert" className="text-[14px] text-danger">{error}</p>}

      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy || !(duration >= 1 && duration <= 60)} className="btn btn-primary h-10 px-5 disabled:opacity-50">
          {busy ? "Saving…" : renewing ? `Extend ${PLAN_LABEL[tier]}` : `Make ${PLAN_LABEL[tier]}`}
        </button>
        <button type="button" onClick={onCancel} className="btn btn-quiet h-10 px-4">Cancel</button>
      </div>
    </form>
  );
}

export default function PlansTab() {
  const [requests, setRequests] = useState<PlanRequest[]>([]);
  const [paid, setPaid] = useState<PlanUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [notice, setNotice] = useState("");
  const [rowError, setRowError] = useState("");

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlanUser[] | null>(null);
  const searchSeq = useRef(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/plans");
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { requests: PlanRequest[]; paid: PlanUser[] };
      setRequests(data.requests);
      setPaid(data.paid);
      setLoadError("");
    } catch {
      setLoadError("Couldn't load plans. Refresh to try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setResults(null); return; }
    const seq = ++searchSeq.current;
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/plans/recruiters?q=${encodeURIComponent(q)}`);
        const data = (await res.json()) as PlanUser[];
        if (seq === searchSeq.current) setResults(Array.isArray(data) ? data : []);
      } catch {
        if (seq === searchSeq.current) setResults([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  function done(msg: string) {
    setEditing(null);
    setNotice(msg);
    setRowError("");
    setResults(null);
    setQuery("");
    load();
  }

  async function closeRequest(id: string) {
    setRowError("");
    try {
      await send(`/api/admin/plans/requests/${id}/close`);
      setRequests((r) => r.filter((x) => x.id !== id));
    } catch (e) {
      setRowError((e as Error).message);
    }
  }

  async function moveToFree(user: PlanUser) {
    if (!window.confirm(`Move ${user.companyName || user.name} to the Free plan now? Their paid extras stop immediately.`)) return;
    setRowError("");
    try {
      await send("/api/admin/plans", { userId: user.id, tier: "FREE" });
      done(`${user.companyName || user.name} is now on the Free plan.`);
    } catch (e) {
      setRowError((e as Error).message);
    }
  }

  const formFor = (key: string) =>
    editing?.key === key ? <PlanForm editing={editing} onDone={done} onCancel={() => setEditing(null)} /> : null;

  if (loading) return <p className="py-10 text-center text-[15px] text-muted">Loading plans…</p>;

  return (
    <div className="space-y-10">
      {notice && (
        <div role="status" className="flex items-start justify-between gap-4 rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-[15px] text-success">
          <span>{notice}</span>
          <button onClick={() => setNotice("")} className="text-[13px] underline">Dismiss</button>
        </div>
      )}
      {loadError && <p role="alert" className="text-[15px] text-danger">{loadError}</p>}
      {rowError && <p role="alert" className="text-[15px] text-danger">{rowError}</p>}

      {/* 1. Upgrade requests from "Contact sales" */}
      <section aria-labelledby="plan-requests">
        <h2 id="plan-requests" className="text-[18px] font-semibold">
          Upgrade requests {requests.length > 0 && <span className="ml-1 rounded-full bg-primary px-2 py-0.5 text-[13px] text-white">{requests.length}</span>}
        </h2>
        <p className="mt-1 text-[14px] text-muted">Recruiters who clicked &ldquo;Contact sales&rdquo;. Agree the price with them, then set the plan here.</p>
        {requests.length === 0 ? (
          <p className="mt-4 rounded-lg border border-border bg-card px-4 py-6 text-center text-[15px] text-muted">No open requests.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {requests.map((r) => {
              const asked = tierForEnquiry(r.kind);
              return (
                <li key={r.id} className="rounded-lg border border-border bg-card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <Who user={r.recruiter} />
                      <p className="text-[14px]">
                        Asked for <strong>{PLAN_LABEL[asked]}</strong> · {fmtDate(r.createdAt)}
                      </p>
                      {r.message && <p className="border-l-2 border-border pl-3 text-[14px] text-muted">{r.message}</p>}
                    </div>
                    {editing?.key !== `req-${r.id}` && (
                      <div className="flex flex-wrap gap-2">
                        <button onClick={() => setEditing({ key: `req-${r.id}`, user: r.recruiter, tier: asked })} className="btn btn-primary h-9 px-3 text-[14px]">
                          Make {PLAN_LABEL[asked]}
                        </button>
                        <button
                          onClick={() => setEditing({ key: `req-${r.id}`, user: r.recruiter, tier: asked === "PRO" ? "ENTERPRISE" : "PRO" })}
                          className="btn btn-quiet h-9 px-3 text-[14px]"
                        >
                          Make {asked === "PRO" ? "Enterprise" : "Pro"}
                        </button>
                        <button onClick={() => closeRequest(r.id)} className="btn btn-quiet h-9 px-3 text-[14px]" title="Dismiss without changing their plan">
                          Close
                        </button>
                      </div>
                    )}
                  </div>
                  {formFor(`req-${r.id}`)}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 2. Upgrade anyone by search */}
      <section aria-labelledby="plan-find">
        <h2 id="plan-find" className="text-[18px] font-semibold">Upgrade a recruiter</h2>
        <p className="mt-1 text-[14px] text-muted">Search by email, name or company. No user ID needed.</p>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. ali@acme.pk or Acme"
          className="field mt-3 max-w-md"
          aria-label="Search recruiters"
        />
        {results !== null && (
          results.length === 0 ? (
            <p className="mt-3 text-[14px] text-muted">No recruiters match &ldquo;{query.trim()}&rdquo;.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {results.map((u) => (
                <li key={u.id} className="rounded-lg border border-border bg-card p-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Who user={u} />
                    {editing?.key !== `find-${u.id}` && (
                      <div className="flex gap-2">
                        <button onClick={() => setEditing({ key: `find-${u.id}`, user: u, tier: "PRO" })} className="btn btn-primary h-9 px-3 text-[14px]">Make Pro</button>
                        <button onClick={() => setEditing({ key: `find-${u.id}`, user: u, tier: "ENTERPRISE" })} className="btn btn-quiet h-9 px-3 text-[14px]">Make Enterprise</button>
                      </div>
                    )}
                  </div>
                  {formFor(`find-${u.id}`)}
                </li>
              ))}
            </ul>
          )
        )}
      </section>

      {/* 3. Everyone on a paid plan */}
      <section aria-labelledby="plan-paid">
        <h2 id="plan-paid" className="text-[18px] font-semibold">Paid employers</h2>
        <p className="mt-1 text-[14px] text-muted">Soonest to expire first. Plans switch back to Free automatically when they end.</p>
        {paid.length === 0 ? (
          <p className="mt-4 rounded-lg border border-border bg-card px-4 py-6 text-center text-[15px] text-muted">No one is on Pro or Enterprise yet.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {paid.map((u) => {
              const left = daysLeft(u.subscriptionExpiry);
              return (
                <li key={u.id} className="rounded-lg border border-border bg-card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <Who user={u} />
                      <p className={`text-[14px] ${left !== null && left <= 7 ? "font-medium text-danger" : "text-muted"}`}>
                        {u.subscriptionExpiry
                          ? left! > 0
                            ? `Ends ${fmtDate(u.subscriptionExpiry)} (${left} day${left === 1 ? "" : "s"} left)`
                            : `Ended ${fmtDate(u.subscriptionExpiry)}`
                          : "No end date"}
                        {u.tier === "ENTERPRISE" && ` · ${u.maxRecruiterSeats} seat${u.maxRecruiterSeats === 1 ? "" : "s"}`}
                        {u.accountManagerName && ` · Manager: ${u.accountManagerName}`}
                      </p>
                    </div>
                    {editing?.key !== `paid-${u.id}` && (
                      <div className="flex flex-wrap gap-2">
                        <button onClick={() => setEditing({ key: `paid-${u.id}`, user: u, tier: u.tier as "PRO" | "ENTERPRISE" })} className="btn btn-primary h-9 px-3 text-[14px]">
                          Extend
                        </button>
                        <button
                          onClick={() => setEditing({ key: `paid-${u.id}`, user: u, tier: u.tier === "PRO" ? "ENTERPRISE" : "PRO" })}
                          className="btn btn-quiet h-9 px-3 text-[14px]"
                        >
                          Change plan
                        </button>
                        <button onClick={() => moveToFree(u)} className="btn btn-quiet h-9 px-3 text-[14px] text-danger">Move to Free</button>
                      </div>
                    )}
                  </div>
                  {formFor(`paid-${u.id}`)}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
