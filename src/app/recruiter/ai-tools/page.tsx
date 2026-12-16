"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { readResumeFile, RESUME_ACCEPT } from "@/lib/resume/uploadResume";

type Tab = "generate" | "rank" | "match";

interface MyJob { id: string; title: string; city: string; isActive: boolean; isClosed: boolean }
interface Ranking { applicationId: string; applicantName: string | null; score: number; reason: string }
interface Match {
  matchScore: number; matchLevel: string; matchingSkills: string[]; missingSkills: string[];
  strengths: string[]; gaps: string[]; recommendation: string;
}

const TABS: { id: Tab; label: string; blurb: string }[] = [
  { id: "generate", label: "Write a job description", blurb: "Give a title and a few skills; get a full description to edit and post." },
  { id: "rank", label: "Rank applicants", blurb: "Order the new applicants on one of your jobs by fit, with a reason for each." },
  { id: "match", label: "Check a resume", blurb: "Upload or paste any resume to see how well it fits one of your jobs." },
];

/** POST JSON and return the body, or throw with the server's message. */
async function postJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || (data as { error?: string }).error) {
    throw new Error((data as { error?: string }).error ?? "Something went wrong. Try again.");
  }
  return data as T;
}

function ErrorNote({ text }: { text: string }) {
  return text ? <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-[14px] text-red-800 dark:bg-red-950/40 dark:text-red-200">{text}</p> : null;
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className="text-[14px] font-semibold">{title}</h4>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-[14px] text-muted">{items.map((x) => <li key={x}>{x}</li>)}</ul>
    </div>
  );
}

function JobSelect({ jobs, value, onChange, id }: { jobs: MyJob[] | null; value: string; onChange: (v: string) => void; id: string }) {
  if (jobs && jobs.length === 0) {
    return (
      <p className="text-[14px] text-muted">
        You haven&apos;t posted a job yet. <Link href="/recruiter/jobs/new" className="font-medium text-primary hover:underline">Post one</Link> first.
      </p>
    );
  }
  return (
    <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)} disabled={!jobs}>
      <option value="">{jobs ? "Choose a job" : "Loading your jobs…"}</option>
      {jobs?.map((j) => (
        <option key={j.id} value={j.id}>
          {j.title}, {j.city}{j.isClosed ? " (closed)" : !j.isActive ? " (inactive)" : ""}
        </option>
      ))}
    </select>
  );
}

export default function RecruiterAIToolsPage() {
  const [tab, setTab] = useState<Tab>("generate");
  const [jobs, setJobs] = useState<MyJob[] | null>(null);

  const [gen, setGen] = useState({ title: "", skills: "", level: "", type: "", city: "" });
  const [genResult, setGenResult] = useState("");
  const [genBusy, setGenBusy] = useState(false);
  const [genError, setGenError] = useState("");
  const [copied, setCopied] = useState(false);

  const [rankJob, setRankJob] = useState("");
  const [rankings, setRankings] = useState<Ranking[] | null>(null);
  const [rankNote, setRankNote] = useState("");
  const [rankBusy, setRankBusy] = useState(false);
  const [rankError, setRankError] = useState("");

  const [matchJob, setMatchJob] = useState("");
  const [resume, setResume] = useState("");
  const [match, setMatch] = useState<Match | null>(null);
  const [matchBusy, setMatchBusy] = useState(false);
  const [fileBusy, setFileBusy] = useState(false);
  const [matchError, setMatchError] = useState("");

  useEffect(() => {
    fetch("/api/recruiter/jobs")
      .then((r) => (r.ok ? r.json() : []))
      .then((d: MyJob[]) => setJobs(Array.isArray(d) ? d : []))
      .catch(() => setJobs([]));
  }, []);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setGenBusy(true); setGenError(""); setGenResult(""); setCopied(false);
    try {
      const d = await postJson<{ description: string }>("/api/ai/generate-job-description", {
        title: gen.title,
        skills: gen.skills.split(",").map((s) => s.trim()).filter(Boolean),
        experienceLevel: gen.level || undefined,
        jobType: gen.type || undefined,
        city: gen.city || undefined,
      });
      setGenResult(d.description);
    } catch (err) {
      setGenError((err as Error).message);
    } finally {
      setGenBusy(false);
    }
  }

  async function rank(e: React.FormEvent) {
    e.preventDefault();
    setRankBusy(true); setRankError(""); setRankings(null); setRankNote("");
    try {
      const d = await postJson<{ rankings: Ranking[]; message?: string; cvsRead?: number }>("/api/ai/rank-candidates", { jobPostId: rankJob });
      setRankings(d.rankings);
      const cvNote = d.rankings.length > 0
        ? `Used ${d.cvsRead ?? 0} of ${d.rankings.length} applicants' uploaded CVs; the rest are ranked on their profile and cover letter.`
        : "";
      setRankNote([d.message, cvNote].filter(Boolean).join(" "));
    } catch (err) {
      setRankError((err as Error).message);
    } finally {
      setRankBusy(false);
    }
  }

  async function uploadResume(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFileBusy(true); setMatchError(""); setMatch(null);
    try {
      setResume(await readResumeFile(file));
    } catch (err) {
      setMatchError((err as Error).message);
    } finally {
      setFileBusy(false);
    }
  }

  async function check(e: React.FormEvent) {
    e.preventDefault();
    setMatchBusy(true); setMatchError(""); setMatch(null);
    try {
      setMatch(await postJson<Match>("/api/ai/match-resume", { resumeText: resume, jobPostId: matchJob }));
    } catch (err) {
      setMatchError((err as Error).message);
    } finally {
      setMatchBusy(false);
    }
  }

  const active = TABS.find((t) => t.id === tab)!;

  return (
    <div className="mx-auto max-w-4xl px-4 pb-20 pt-8 sm:px-6">
      <h1 className="text-[28px] font-semibold tracking-[-0.02em]">AI tools</h1>
      <p className="mt-1 text-[15px] text-muted">Drafts and suggestions to save you time. Always read them before you act on them.</p>

      <div role="tablist" aria-label="AI tools" className="mt-6 flex flex-wrap gap-1 border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-3 py-2.5 text-[15px] font-medium ${tab === t.id ? "border-primary text-foreground" : "border-transparent text-muted hover:text-foreground"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <p className="mt-4 text-[15px] text-muted">{active.blurb}</p>

      {tab === "generate" && (
        <div className="mt-5 space-y-5">
          <form onSubmit={generate} className="panel grid gap-4 p-5 sm:grid-cols-2">
            <label className="text-[14px] font-medium sm:col-span-2">Job title
              <input className="field mt-1" required maxLength={120} value={gen.title} onChange={(e) => setGen({ ...gen, title: e.target.value })} placeholder="Senior Backend Engineer" />
            </label>
            <label className="text-[14px] font-medium sm:col-span-2">Key skills, separated by commas
              <input className="field mt-1" value={gen.skills} onChange={(e) => setGen({ ...gen, skills: e.target.value })} placeholder="Node.js, PostgreSQL, AWS" />
            </label>
            <label className="text-[14px] font-medium">Experience
              <select className="field mt-1" value={gen.level} onChange={(e) => setGen({ ...gen, level: e.target.value })}>
                <option value="">Any</option><option value="JUNIOR">Junior</option><option value="MID">Mid-level</option><option value="SENIOR">Senior</option><option value="LEAD">Lead</option>
              </select>
            </label>
            <label className="text-[14px] font-medium">Job type
              <select className="field mt-1" value={gen.type} onChange={(e) => setGen({ ...gen, type: e.target.value })}>
                <option value="">Any</option><option value="FULL_TIME">Full-time</option><option value="PART_TIME">Part-time</option><option value="CONTRACT">Contract</option><option value="INTERNSHIP">Internship</option><option value="REMOTE">Remote</option>
              </select>
            </label>
            <label className="text-[14px] font-medium sm:col-span-2">City
              <input className="field mt-1" value={gen.city} onChange={(e) => setGen({ ...gen, city: e.target.value })} placeholder="Lahore" />
            </label>
            <div className="sm:col-span-2">
              <button className="btn btn-primary" disabled={genBusy || !gen.title.trim()}>{genBusy ? "Writing… (about 10 seconds)" : "Write description"}</button>
            </div>
          </form>
          <ErrorNote text={genError} />
          {genResult && (
            <div className="panel p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[16px] font-semibold">Draft</h2>
                <div className="flex gap-2">
                  <button className="btn btn-quiet h-9 px-3 text-[14px]" onClick={() => { navigator.clipboard.writeText(genResult); setCopied(true); }}>
                    {copied ? "Copied" : "Copy"}
                  </button>
                  <Link href="/recruiter/jobs/new" className="btn btn-primary h-9 px-3 text-[14px]">Post a job</Link>
                </div>
              </div>
              <label className="sr-only" htmlFor="draft">Draft description, editable</label>
              <textarea id="draft" rows={18} className="field py-3 text-[15px] leading-relaxed" value={genResult} onChange={(e) => setGenResult(e.target.value)} />
            </div>
          )}
        </div>
      )}

      {tab === "rank" && (
        <div className="mt-5 space-y-5">
          <form onSubmit={rank} className="panel space-y-4 p-5">
            <label className="block text-[14px] font-medium" htmlFor="rank-job">Job</label>
            <JobSelect id="rank-job" jobs={jobs} value={rankJob} onChange={setRankJob} />
            <p className="text-[13px] text-muted">Ranks applicants you haven&apos;t moved past &quot;Viewed&quot; yet.</p>
            <button className="btn btn-primary" disabled={rankBusy || !rankJob}>{rankBusy ? "Reading CVs and ranking…" : "Rank applicants"}</button>
          </form>
          <ErrorNote text={rankError} />
          {rankings && (
            rankings.length === 0 ? (
              <p className="text-[15px] text-muted">No new applicants on this job yet.</p>
            ) : (
              <ol className="panel divide-y divide-rule">
                {rankNote && <li className="px-5 py-3 text-[14px] text-muted">{rankNote}</li>}
                {rankings.map((r, i) => (
                  <li key={r.applicationId} className="flex gap-4 px-5 py-4">
                    <span className="tabular w-6 shrink-0 text-[15px] text-muted">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-medium">{r.applicantName || "Applicant"}</span>
                        <span className="tabular text-[15px] font-semibold">{r.score}<span className="text-[13px] font-normal text-muted"> / 100</span></span>
                      </div>
                      <p className="mt-1 text-[14px] text-muted">{r.reason}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )
          )}
          {rankings && rankings.length > 0 && (
            <p className="text-[14px] text-muted">Open the job in <Link href="/recruiter/dashboard" className="font-medium text-primary hover:underline">your dashboard</Link> to review applicants.</p>
          )}
        </div>
      )}

      {tab === "match" && (
        <div className="mt-5 space-y-5">
          <form onSubmit={check} className="panel space-y-4 p-5">
            <div>
              <label className="block text-[14px] font-medium" htmlFor="match-job">Job</label>
              <div className="mt-1"><JobSelect id="match-job" jobs={jobs} value={matchJob} onChange={setMatchJob} /></div>
            </div>
            <div>
              <label className="block text-[14px] font-medium" htmlFor="resume-file">Resume file</label>
              <input
                id="resume-file"
                type="file"
                accept={RESUME_ACCEPT}
                disabled={fileBusy}
                onChange={uploadResume}
                className="mt-1 block w-full text-[14px] file:mr-3 file:rounded-lg file:border-0 file:bg-primary/10 file:px-3 file:py-2 file:font-medium file:text-primary"
              />
              <p className="mt-1 text-[13px] text-muted">{fileBusy ? "Reading the file…" : "PDF, DOCX or TXT, up to 5 MB. Or paste the text below."}</p>
            </div>
            <label className="block text-[14px] font-medium" htmlFor="resume">Resume text</label>
            <textarea id="resume" rows={10} className="field py-3 text-[14px]" value={resume} onChange={(e) => setResume(e.target.value)} placeholder="Paste the resume here, or upload a file above" />
            <p className="text-[13px] text-muted">{resume.trim().length < 50 ? `At least 50 characters (${resume.trim().length} so far).` : `${resume.trim().length.toLocaleString()} characters.`}</p>
            <button className="btn btn-primary" disabled={matchBusy || fileBusy || !matchJob || resume.trim().length < 50}>{matchBusy ? "Checking…" : "Check fit"}</button>
          </form>
          <ErrorNote text={matchError} />
          {match && (
            <div className="panel space-y-4 p-5">
              <div className="flex items-baseline gap-3">
                <span className="tabular text-[32px] font-semibold">{match.matchScore}</span>
                <span className="text-[15px] text-muted">/ 100, {match.matchLevel.toLowerCase()} fit</span>
              </div>
              <p className="text-[15px]">{match.recommendation}</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <List title="Matching skills" items={match.matchingSkills} />
                <List title="Missing skills" items={match.missingSkills} />
                <List title="Strengths" items={match.strengths} />
                <List title="Gaps" items={match.gaps} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
