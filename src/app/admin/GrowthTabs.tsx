"use client";

import { useCallback, useEffect, useState } from "react";

// Shared bits ─────────────────────────────────────────────────────────────────

const pkr = (n: number) => `PKR ${n.toLocaleString("en-PK")}`;
const when = (d: string | null) =>
  d ? new Date(d).toLocaleString("en-PK", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "Never";

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="panel p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[17px] font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Figure({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="bg-card px-4 py-3">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="tabular mt-0.5 text-[22px] font-semibold tracking-[-0.01em]">{value}</dd>
      {note && <dd className="text-[12px] text-muted">{note}</dd>}
    </div>
  );
}

function Figures({ children }: { children: React.ReactNode }) {
  return <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-border bg-border sm:grid-cols-4">{children}</dl>;
}

function Notice({ tone, children }: { tone: "ok" | "warn" | "error"; children: React.ReactNode }) {
  const cls = tone === "ok" ? "bg-primary-light text-foreground" : tone === "warn" ? "bg-accent-soft text-foreground" : "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200";
  return <p role="status" className={`rounded-lg px-4 py-3 text-[14px] ${cls}`}>{children}</p>;
}

async function post(url: string, body: unknown, method = "POST") {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data;
}

// Feeds ───────────────────────────────────────────────────────────────────────

interface FeedSourceRow {
  id: string; kind: string; identifier: string; label: string; isActive: boolean; requirePakistanEligible: boolean;
  lastRunAt: string | null; lastStatus: string | null; lastError: string | null; lastFetched: number; lastImported: number;
}
interface FeedsResponse { sources: FeedSourceRow[]; liveByKind: Record<string, number>; kinds: Record<string, string> }

interface RunResult { sources: { created: number; updated: number; closed: number; error?: string }[]; leads: number }

const ATS = new Set(["GREENHOUSE", "LEVER", "ASHBY"]);

export function FeedsTab() {
  const [data, setData] = useState<FeedsResponse | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [form, setForm] = useState({ kind: "GREENHOUSE", identifier: "", label: "", requirePakistanEligible: true });

  const load = useCallback(() => fetch("/api/admin/feeds").then((r) => r.json()).then(setData).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);

  async function act(key: string, fn: () => Promise<unknown>, ok: (r: never) => string) {
    setBusy(key); setMsg(null);
    try { const r = await fn(); setMsg({ tone: "ok", text: ok(r as never) }); await load(); }
    catch (e) { setMsg({ tone: "error", text: (e as Error).message }); }
    finally { setBusy(null); }
  }

  if (!data) return <p className="py-10 text-center text-muted">Loading feeds…</p>;
  const live = Object.values(data.liveByKind).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      <Section
        title="Imported listings"
        aside={
          <button className="btn btn-primary h-9 px-4 text-[14px]" disabled={!!busy}
            onClick={() => act("all", () => post("/api/admin/feeds", { action: "run" }),
              (r: RunResult) => {
                const sum = (k: "created" | "updated" | "closed") => r.sources.reduce((a, b) => a + b[k], 0);
                const failed = r.sources.filter((s) => s.error).length;
                return `Run finished: ${sum("created")} new, ${sum("updated")} updated, ${sum("closed")} closed, ${r.leads} hiring contacts found${failed ? `. ${failed} feeds failed` : ""}.`;
              })}>
            {busy === "all" ? "Running…" : "Run all feeds now"}
          </button>
        }
      >
        <p className="mb-4 max-w-prose text-[14px] text-muted">
          Feeds run every morning at 06:00 UTC. {live.toLocaleString()} imported listings are live. Listings from Remotive, Remote OK, Jobicy and
          Himalayas are hidden from search engines and credit the source, as their terms require.
        </p>
        {msg && <div className="mb-4"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[14px]">
            <thead className="border-b border-border text-[13px] text-muted">
              <tr><th className="py-2 font-medium">Source</th><th className="py-2 font-medium">Last run</th><th className="py-2 font-medium">Fetched / new</th><th className="py-2 font-medium">Pakistan only</th><th className="py-2 font-medium">Active</th><th className="py-2" /></tr>
            </thead>
            <tbody className="tabular">
              {data.sources.map((s) => (
                <tr key={s.id} className="border-b border-rule align-top last:border-0">
                  <td className="py-3 pr-3">
                    <div className="font-medium">{s.label}</div>
                    <div className="text-[13px] text-muted">{data.kinds[s.kind] ?? s.kind}{s.identifier ? `: ${s.identifier}` : ""}</div>
                    {s.lastError && <div className="mt-1 max-w-sm text-[13px] text-red-700 dark:text-red-300">{s.lastError}</div>}
                  </td>
                  <td className="py-3 pr-3 text-muted">{when(s.lastRunAt)}{s.lastStatus && s.lastStatus !== "ok" ? ` (${s.lastStatus})` : ""}</td>
                  <td className="py-3 pr-3">{s.lastFetched} / {s.lastImported}</td>
                  <td className="py-3 pr-3">
                    <input type="checkbox" aria-label={`Only keep roles open to Pakistan for ${s.label}`} checked={s.requirePakistanEligible}
                      onChange={(e) => act(s.id, () => post("/api/admin/feeds", { id: s.id, requirePakistanEligible: e.target.checked }, "PATCH"), () => "Saved.")} />
                  </td>
                  <td className="py-3 pr-3">
                    <input type="checkbox" aria-label={`${s.label} active`} checked={s.isActive}
                      onChange={(e) => act(s.id, () => post("/api/admin/feeds", { id: s.id, isActive: e.target.checked }, "PATCH"), () => (e.target.checked ? "Feed turned on." : "Feed paused."))} />
                  </td>
                  <td className="whitespace-nowrap py-3 text-right">
                    <button className="btn btn-quiet h-8 px-3 text-[13px]" disabled={!!busy}
                      onClick={() => act(s.id, () => post("/api/admin/feeds", { action: "run", sourceId: s.id }),
                        (r: RunResult) => { const x = r.sources[0]; return x?.error ? `${s.label} failed: ${x.error}` : `${s.label}: ${x?.created ?? 0} new, ${x?.updated ?? 0} updated, ${x?.closed ?? 0} closed.`; })}>
                      {busy === s.id ? "Running…" : "Run"}
                    </button>
                    <button className="ml-2 h-8 px-2 text-[13px] text-red-700 hover:underline dark:text-red-300" disabled={!!busy}
                      onClick={() => confirm(`Remove ${s.label} and close its open listings?`) &&
                        act(s.id, async () => { const r = await fetch(`/api/admin/feeds?id=${s.id}`, { method: "DELETE" }); return r.json(); },
                          (r: { closed: number }) => `Removed. ${r.closed} listings closed.`)}>
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Add a company careers board">
        <p className="mb-4 max-w-prose text-[14px] text-muted">
          Many companies hiring in Pakistan list jobs on Greenhouse, Lever or Ashby. The board token is the last part of their careers URL, for
          example boards.greenhouse.io/<strong>gomotive</strong> or jobs.lever.co/<strong>company</strong>.
        </p>
        <form className="grid gap-3 sm:grid-cols-[160px_1fr_1fr_auto]"
          onSubmit={(e) => { e.preventDefault(); act("add", () => post("/api/admin/feeds", { action: "create", ...form }), () => "Feed added. Run it to import listings."); setForm((f) => ({ ...f, identifier: "", label: "" })); }}>
          <label className="sr-only" htmlFor="feed-kind">Board type</label>
          <select id="feed-kind" className="field h-10" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
            {Object.entries(data.kinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <label className="sr-only" htmlFor="feed-token">Board token</label>
          <input id="feed-token" className="field h-10" placeholder={ATS.has(form.kind) ? "Board token, e.g. gomotive" : "Not needed for this source"}
            disabled={!ATS.has(form.kind)} value={form.identifier} onChange={(e) => setForm({ ...form, identifier: e.target.value })} />
          <label className="sr-only" htmlFor="feed-label">Company name</label>
          <input id="feed-label" className="field h-10" placeholder="Company name" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
          <button className="btn btn-primary h-10 px-5" disabled={!!busy}>Add feed</button>
          <label className="flex items-center gap-2 text-[14px] text-muted sm:col-span-4">
            <input type="checkbox" checked={form.requirePakistanEligible} onChange={(e) => setForm({ ...form, requirePakistanEligible: e.target.checked })} />
            Only keep roles based in Pakistan or open to remote workers there
          </label>
        </form>
      </Section>
    </div>
  );
}

// Outreach ────────────────────────────────────────────────────────────────────

interface Lead {
  id: string; email: string; name: string | null; companyName: string | null; domain: string; source: string; jobTitle: string | null;
  status: string; step: number; lastContactedAt: string | null; nextContactAt: string | null;
}
interface Target { id: string; domain: string; companyName: string | null; lastCrawledAt: string | null; emailsFound: number; lastError: string | null }
interface OutreachResponse {
  settings: { enabled: boolean; dailyCap: number; discoverEnabled: boolean };
  configured: { from: boolean; separateKey: boolean; webhook: boolean; postalAddress: boolean };
  stats: { counts: Record<string, number>; sent30: number; sentToday: number; conversionRate: number; bounceRate: number };
  leads: Lead[]; targets: Target[]; targetCount: number;
}

const LEAD_STATUSES = ["NEW", "ACTIVE", "CONVERTED", "PAUSED", "EXHAUSTED", "UNSUBSCRIBED", "BOUNCED", "COMPLAINED", "INVALID"];
const STATUS_LABEL: Record<string, string> = {
  NEW: "Not contacted", ACTIVE: "In sequence", CONVERTED: "Signed up", PAUSED: "Paused", EXHAUSTED: "No reply",
  UNSUBSCRIBED: "Unsubscribed", BOUNCED: "Bounced", COMPLAINED: "Marked spam", INVALID: "No mail server",
};
const SOURCE_LABEL: Record<string, string> = { JOB_DESCRIPTION: "Job ad", COMPANY_WEBSITE: "Website", ADMIN_IMPORT: "Imported" };

export function OutreachTab() {
  const [data, setData] = useState<OutreachResponse | null>(null);
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);
  const [importText, setImportText] = useState("");
  const [domainText, setDomainText] = useState("");
  const [cap, setCap] = useState("");

  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (filter) p.set("status", filter);
    if (q) p.set("q", q);
    return fetch(`/api/admin/outreach?${p}`).then((r) => r.json()).then((d: OutreachResponse) => { setData(d); setCap(String(d.settings.dailyCap)); }).catch(() => {});
  }, [filter, q]);
  useEffect(() => { load(); }, [load]);

  async function act(key: string, body: Record<string, unknown>, ok: (r: never) => string) {
    setBusy(key); setMsg(null);
    try { const r = await post("/api/admin/outreach", body); setMsg({ tone: "ok", text: ok(r as never) }); await load(); }
    catch (e) { setMsg({ tone: "error", text: (e as Error).message }); }
    finally { setBusy(null); }
  }

  if (!data) return <p className="py-10 text-center text-muted">Loading outreach…</p>;
  const { settings, configured, stats } = data;
  const missing = [
    !configured.from && "OUTREACH_FROM (a sending address on a separate domain, e.g. hello@hire.paktechjobs.com)",
    !configured.postalAddress && "OUTREACH_POSTAL_ADDRESS (required in commercial email by CAN-SPAM and most inbox providers)",
    !configured.webhook && "RESEND_WEBHOOK_SECRET (so bounces and spam complaints stop the sequence)",
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-6">
      <Section title="Employer outreach">
        <p className="max-w-prose text-[14px] text-muted">
          Finds hiring contacts in imported job ads and on company websites, then sends up to three short emails inviting them to post on
          PakTechJobs. One contact per company, stops on reply, sign-up, unsubscribe, bounce or complaint. Weekdays at 06:30 UTC.
        </p>

        <div className="mt-4 space-y-2">
          {missing.length > 0 && (
            <Notice tone="warn">
              Set before turning sending on: {missing.join("; ")}.
            </Notice>
          )}
          {!configured.separateKey && (
            <Notice tone="warn">
              Outreach is using the same Resend key as sign-in and application emails. If cold email draws complaints, Resend can suspend the whole
              account. Add OUTREACH_RESEND_API_KEY from a second Resend account or domain.
            </Notice>
          )}
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-4">
          <label className="flex items-center gap-2 text-[15px] font-medium">
            <input type="checkbox" checked={settings.enabled} disabled={!!busy || (!settings.enabled && missing.length > 0)}
              onChange={(e) => act("enable", { action: "settings", enabled: e.target.checked }, () => (e.target.checked ? "Sending is on." : "Sending is off."))} />
            Send emails
          </label>
          <label className="flex items-center gap-2 text-[14px] text-muted">
            <input type="checkbox" checked={settings.discoverEnabled}
              onChange={(e) => act("discover", { action: "settings", discoverEnabled: e.target.checked }, () => "Saved.")} />
            Look for contacts on company websites
          </label>
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); act("cap", { action: "settings", dailyCap: Number(cap) }, (r: { dailyCap: number }) => `Daily limit set to ${r.dailyCap}.`); }}>
            <label className="text-[14px] text-muted" htmlFor="cap">Emails per day
              <input id="cap" type="number" min={1} max={150} className="field mt-1 block h-9 w-24" value={cap} onChange={(e) => setCap(e.target.value)} />
            </label>
            <button className="btn btn-quiet h-9 px-3 text-[14px]">Save</button>
          </form>
          <button className="btn btn-primary ml-auto h-9 px-4 text-[14px]" disabled={!!busy}
            onClick={() => act("run", { action: "run" }, (r: { enabled: boolean; sent: number; failed: number; invalid: number; discovered: { crawled: number; found: number } }) =>
              `Checked ${r.discovered.crawled} websites and found ${r.discovered.found} contacts. ` +
              (r.enabled ? `Sent ${r.sent}, ${r.failed} failed, ${r.invalid} had no mail server.` : "Sending is off, so nothing was sent."))}>
            {busy === "run" ? "Running…" : "Run a batch now"}
          </button>
        </div>

        <div className="mt-6">
          <Figures>
            <Figure label="Sent today" value={stats.sentToday} note={`of ${settings.dailyCap}`} />
            <Figure label="Sent, 30 days" value={stats.sent30} />
            <Figure label="Signed up" value={stats.counts.CONVERTED ?? 0} note={`${stats.conversionRate}% of contacted`} />
            <Figure label="Bounced" value={`${stats.bounceRate}%`} note={stats.bounceRate > 4 ? "Too high: pause and clean the list" : "Keep under 4%"} />
          </Figures>
        </div>
      </Section>

      <Section
        title="Contacts"
        aside={
          <div className="flex flex-wrap gap-2">
            <label className="sr-only" htmlFor="lead-q">Search contacts</label>
            <input id="lead-q" className="field h-9 w-56" placeholder="Search email or company" value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="sr-only" htmlFor="lead-status">Status</label>
            <select id="lead-status" className="field h-9 w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All ({Object.values(stats.counts).reduce((a, b) => a + b, 0)})</option>
              {LEAD_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]} ({stats.counts[s] ?? 0})</option>)}
            </select>
          </div>
        }
      >
        {data.leads.length === 0 ? (
          <p className="py-6 text-[14px] text-muted">No contacts yet. Run the feeds, queue some company websites below, or import a list.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[14px]">
              <thead className="border-b border-border text-[13px] text-muted">
                <tr><th className="py-2 font-medium">Contact</th><th className="py-2 font-medium">Found in</th><th className="py-2 font-medium">Status</th><th className="py-2 font-medium">Emails sent</th><th className="py-2 font-medium">Next email</th><th className="py-2" /></tr>
              </thead>
              <tbody className="tabular">
                {data.leads.map((l) => (
                  <tr key={l.id} className="border-b border-rule last:border-0">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium">{l.email}</div>
                      <div className="text-[13px] text-muted">{l.companyName ?? l.domain}{l.jobTitle ? `, hiring ${l.jobTitle}` : ""}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-muted">{SOURCE_LABEL[l.source] ?? l.source}</td>
                    <td className="py-2.5 pr-3">{STATUS_LABEL[l.status] ?? l.status}</td>
                    <td className="py-2.5 pr-3">{l.step} of 3</td>
                    <td className="py-2.5 pr-3 text-muted">{["NEW", "ACTIVE"].includes(l.status) ? when(l.nextContactAt) : ""}</td>
                    <td className="whitespace-nowrap py-2.5 text-right">
                      {["NEW", "ACTIVE"].includes(l.status) ? (
                        <button className="text-[13px] font-medium text-foreground hover:underline" onClick={() => act(l.id, { action: "setStatus", id: l.id, status: "PAUSED" }, () => `Paused ${l.email}.`)}>
                          Pause
                        </button>
                      ) : l.status === "PAUSED" ? (
                        <button className="text-[13px] font-medium text-primary hover:underline" onClick={() => act(l.id, { action: "setStatus", id: l.id, status: l.step > 0 ? "ACTIVE" : "NEW" }, () => `Resumed ${l.email}.`)}>
                          Resume
                        </button>
                      ) : null}
                      {l.status !== "CONVERTED" && (
                        <button className="ml-3 text-[13px] text-muted hover:text-foreground" onClick={() => act(l.id, { action: "setStatus", id: l.id, status: "CONVERTED" }, () => `Marked ${l.email} as signed up.`)}>
                          Mark signed up
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Import contacts">
          <p className="mb-3 text-[14px] text-muted">One per line: email, company, name. Only import people who could reasonably expect to hear about hiring.</p>
          <label className="sr-only" htmlFor="import">Contacts to import</label>
          <textarea id="import" rows={6} className="field w-full py-2 font-mono text-[13px]" placeholder={"careers@company.pk, Company, Ayesha Khan"}
            value={importText} onChange={(e) => setImportText(e.target.value)} />
          <button className="btn btn-primary mt-3 h-9 px-4 text-[14px]" disabled={!importText.trim() || !!busy}
            onClick={() => act("import", { action: "import", text: importText }, (r: { created: number; skipped: number; rejected: unknown[] | number }) => {
              setImportText("");
              return `${r.created} added, ${r.skipped} already known or registered, ${Array.isArray(r.rejected) ? r.rejected.length : r.rejected} lines not understood.`;
            })}>
            Import
          </button>
        </Section>

        <Section title={`Company websites (${data.targetCount})`}>
          <p className="mb-3 text-[14px] text-muted">
            Up to 15 sites are checked each run: home, careers, jobs, contact and about pages, respecting robots.txt.
          </p>
          <label className="sr-only" htmlFor="domains">Company websites</label>
          <textarea id="domains" rows={3} className="field w-full py-2 font-mono text-[13px]" placeholder="arbisoft.com" value={domainText} onChange={(e) => setDomainText(e.target.value)} />
          <div className="mt-3 flex gap-2">
            <button className="btn btn-primary h-9 px-4 text-[14px]" disabled={!domainText.trim() || !!busy}
              onClick={() => act("domains", { action: "addDomains", text: domainText }, (r: { queued: number }) => { setDomainText(""); return `${r.queued} websites queued.`; })}>
              Queue websites
            </button>
            <button className="btn btn-quiet h-9 px-4 text-[14px]" disabled={!!busy}
              onClick={() => act("seed", { action: "seedStarter" }, (r: { queued: number }) => `${r.queued} Pakistani software companies queued.`)}>
              Add starter list
            </button>
          </div>
          {data.targets.length > 0 && (
            <ul className="mt-4 max-h-56 divide-y divide-rule overflow-y-auto text-[13px]">
              {data.targets.map((t) => (
                <li key={t.id} className="flex justify-between gap-3 py-1.5">
                  <span>{t.companyName ?? t.domain}</span>
                  <span className="tabular text-muted">{t.lastCrawledAt ? `${t.emailsFound} found` : "Queued"}{t.lastError ? `, ${t.lastError}` : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}

// Revenue ─────────────────────────────────────────────────────────────────────

interface RevenueResponse {
  months: { month: string; amount: number; count: number }[];
  total12: number;
  outstanding: { id: string; amountPkr: number | null; invoiceRef: string | null; invoicedAt: string | null; packageDays: number | null;
    jobPost: { id: string; title: string }; recruiter: { name: string; companyName: string | null; email: string } }[];
  outstandingTotal: number;
  openEnquiries: number;
  tiers: Record<string, number>;
  promotedNow: number;
}

export function RevenueTab({ onOpenJob }: { onOpenJob: (id: string) => void }) {
  const [data, setData] = useState<(RevenueResponse & { loadedAt: number }) | null>(null);
  useEffect(() => {
    fetch("/api/admin/revenue").then((r) => r.json()).then((d: RevenueResponse) => setData({ ...d, loadedAt: Date.now() })).catch(() => {});
  }, []);
  if (!data) return <p className="py-10 text-center text-muted">Loading revenue…</p>;

  const max = Math.max(1, ...data.months.map((m) => m.amount));
  const thisMonth = data.months[data.months.length - 1];
  const label = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-PK", { month: "short", timeZone: "UTC" });

  return (
    <div className="space-y-6">
      <Figures>
        <Figure label="This month" value={pkr(thisMonth.amount)} note={`${thisMonth.count} promotions paid`} />
        <Figure label="Last 12 months" value={pkr(data.total12)} />
        <Figure label="Unpaid invoices" value={pkr(data.outstandingTotal)} note={`${data.outstanding.length} open`} />
        <Figure label="Promoted right now" value={data.promotedNow} note={`${data.openEnquiries} plan enquiries open`} />
      </Figures>

      <Section title="Paid promotions by month">
        <div className="flex h-44 items-end gap-2" role="img" aria-label={`Paid promotion revenue for the last 12 months, ${pkr(data.total12)} in total`}>
          {data.months.map((m) => (
            <div key={m.month} className="flex h-full flex-1 flex-col justify-end" title={`${label(m.month)}: ${pkr(m.amount)}`}>
              <div className="rounded-t-[3px] bg-primary" style={{ height: `${Math.max(m.amount ? 3 : 0, (m.amount / max) * 100)}%` }} />
              <div className="mt-1.5 text-center text-[11px] text-muted">{label(m.month)}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Waiting for payment">
        {data.outstanding.length === 0 ? (
          <p className="text-[14px] text-muted">No unpaid invoices.</p>
        ) : (
          <table className="tabular w-full text-left text-[14px]">
            <thead className="border-b border-border text-[13px] text-muted">
              <tr><th className="py-2 font-medium">Reference</th><th className="py-2 font-medium">Employer</th><th className="py-2 font-medium">Listing</th><th className="py-2 font-medium">Amount</th><th className="py-2 font-medium">Invoiced</th></tr>
            </thead>
            <tbody>
              {data.outstanding.map((o) => {
                const age = o.invoicedAt ? Math.floor((data.loadedAt - new Date(o.invoicedAt).getTime()) / 86_400_000) : 0;
                return (
                  <tr key={o.id} className="border-b border-rule last:border-0">
                    <td className="py-2.5 pr-3 font-medium">{o.invoiceRef}</td>
                    <td className="py-2.5 pr-3">{o.recruiter.companyName ?? o.recruiter.name}<div className="text-[13px] text-muted">{o.recruiter.email}</div></td>
                    <td className="py-2.5 pr-3"><button className="text-left hover:underline" onClick={() => onOpenJob(o.jobPost.id)}>{o.jobPost.title}</button></td>
                    <td className="py-2.5 pr-3">{pkr(o.amountPkr ?? 0)}</td>
                    <td className={`py-2.5 ${age > 7 ? "text-red-700 dark:text-red-300" : "text-muted"}`}>{age === 0 ? "Today" : `${age} days ago`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Section>

      <Section title="Employer plans">
        <dl className="tabular flex flex-wrap gap-x-10 gap-y-2 text-[15px]">
          {(["FREE", "PRO", "ENTERPRISE"] as const).map((t) => (
            <div key={t} className="flex gap-2"><dt className="text-muted">{t[0] + t.slice(1).toLowerCase()}</dt><dd className="font-semibold">{data.tiers[t] ?? 0}</dd></div>
          ))}
        </dl>
      </Section>
    </div>
  );
}
