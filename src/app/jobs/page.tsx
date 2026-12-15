"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { io, Socket } from "socket.io-client";
import Link from "next/link";
import LiveJobCard, { JobList, LiveJob } from "@/components/LiveJobCard";

const JOB_TYPES = [
  { value: "", label: "Any" },
  { value: "FULL_TIME", label: "Full-time" },
  { value: "REMOTE", label: "Remote" },
  { value: "CONTRACT", label: "Contract" },
  { value: "INTERNSHIP", label: "Internship" },
  { value: "PART_TIME", label: "Part-time" },
];

const EXPERIENCE_LEVELS = [
  { value: "", label: "Any" },
  { value: "JUNIOR", label: "Junior" },
  { value: "MID", label: "Mid" },
  { value: "SENIOR", label: "Senior" },
  { value: "LEAD", label: "Lead" },
];

const SOURCES = [
  { value: "", label: "All listings" },
  { value: "direct", label: "Posted on PakTechJobs" },
  { value: "imported", label: "From company boards" },
];

const RESPONSE_RATES = [
  { value: "", label: "Any" },
  { value: "70", label: "70%+" },
  { value: "80", label: "80%+" },
  { value: "90", label: "90%+" },
];

interface Filters {
  q: string;
  city: string;
  jobType: string;
  experienceLevel: string;
  salaryMin: string;
  salaryMax: string;
  responseRate: string;
  source: string;
}

const DEFAULT_FILTERS: Filters = {
  q: "",
  city: "",
  jobType: "",
  experienceLevel: "",
  salaryMin: "",
  salaryMax: "",
  responseRate: "",
  source: "",
};

function buildQuery(filters: Filters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.city) params.set("city", filters.city);
  if (filters.jobType) params.set("jobType", filters.jobType);
  if (filters.experienceLevel) params.set("experienceLevel", filters.experienceLevel);
  if (filters.salaryMin) params.set("salaryMin", filters.salaryMin);
  if (filters.salaryMax) params.set("salaryMax", filters.salaryMax);
  if (filters.responseRate) params.set("responseRate", filters.responseRate);
  if (filters.source) params.set("source", filters.source);
  return params.toString();
}

export default function JobsPage() {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [debouncedFilters, setDebouncedFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [jobs, setJobs] = useState<LiveJob[]>([]);
  const [loading, setLoading] = useState(true);

  const socketRef = useRef<Socket | null>(null);

  // Deep links from the home search and city/skill indexes: /jobs?q=React&city=Lahore
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const fromUrl: Partial<Filters> = {};
    for (const key of Object.keys(DEFAULT_FILTERS) as (keyof Filters)[]) {
      const v = p.get(key);
      if (v) fromUrl[key] = v;
    }
    if (Object.keys(fromUrl).length > 0) {
      const next = { ...DEFAULT_FILTERS, ...fromUrl };
      setFilters(next);
      setDebouncedFilters(next);
    }
  }, []);

  // Keep the URL shareable as filters change.
  useEffect(() => {
    const qs = buildQuery(debouncedFilters);
    window.history.replaceState(null, "", `/jobs${qs ? `?${qs}` : ""}`);
  }, [debouncedFilters]);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounce filter changes by 300ms
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedFilters(filters);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [filters]);

  // Fetch jobs when debounced filters change
  const fetchJobs = useCallback(async (f: Filters) => {
    setLoading(true);
    try {
      const qs = buildQuery(f);
      const res = await fetch(`/api/jobs${qs ? `?${qs}` : ""}`);
      if (!res.ok) throw new Error("Failed to fetch");
      const data: LiveJob[] = await res.json();
      setJobs(data);
    } catch {
      // keep previous results on error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs(debouncedFilters);
  }, [debouncedFilters, fetchJobs]);

  // Socket.io: listen for jobs:count_updated
  useEffect(() => {
    const socket = io(window.location.origin, {
      path: "/api/socketio",
      reconnectionAttempts: 3,
      reconnectionDelay: 3000,
    });
    socketRef.current = socket;

    socket.on("jobs:count_updated", () => {
      // Re-fetch to get the latest listings
      fetchJobs(debouncedFilters);
    });

    return () => {
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function setFilter<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function clearFilters() {
    setFilters(DEFAULT_FILTERS);
  }

  const displayCount = jobs.length;

  const activeCount = Object.values(filters).filter(Boolean).length;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6">
      <header className="mb-6">
        <h1 className="text-[28px] font-semibold tracking-[-0.02em] sm:text-[34px]">Tech jobs in Pakistan</h1>
        <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_220px]">
          <label className="sr-only" htmlFor="q">Search</label>
          <input
            id="q"
            type="search"
            placeholder="Role, skill or company"
            value={filters.q}
            onChange={(e) => setFilter("q", e.target.value)}
            className="field h-12 text-[16px]"
          />
          <label className="sr-only" htmlFor="city">City</label>
          <input
            id="city"
            type="text"
            placeholder="City, e.g. Lahore"
            value={filters.city}
            onChange={(e) => setFilter("city", e.target.value)}
            className="field h-12 text-[16px]"
          />
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside aria-label="Filters" className="lg:sticky lg:top-24 lg:self-start">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold text-muted">Filters</h2>
            {activeCount > 0 && (
              <button onClick={clearFilters} className="text-[13px] font-medium text-primary hover:underline">
                Clear {activeCount}
              </button>
            )}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-1">
            <Select label="Job type" value={filters.jobType} onChange={(v) => setFilter("jobType", v)} options={JOB_TYPES} />
            <Select label="Experience" value={filters.experienceLevel} onChange={(v) => setFilter("experienceLevel", v)} options={EXPERIENCE_LEVELS} />
            <Select label="Listings" value={filters.source} onChange={(v) => setFilter("source", v)} options={SOURCES} />
            <Select label="Employer reply rate" value={filters.responseRate} onChange={(v) => setFilter("responseRate", v)} options={RESPONSE_RATES} />
            <fieldset className="col-span-2 lg:col-span-1">
              <legend className="mb-1 text-[13px] font-medium text-muted">Monthly salary (PKR)</legend>
              <div className="flex gap-2">
                <input type="number" inputMode="numeric" aria-label="Minimum monthly salary" placeholder="Min" min={0}
                  value={filters.salaryMin} onChange={(e) => setFilter("salaryMin", e.target.value)} className="field tabular h-10" />
                <input type="number" inputMode="numeric" aria-label="Maximum monthly salary" placeholder="Max" min={0}
                  value={filters.salaryMax} onChange={(e) => setFilter("salaryMax", e.target.value)} className="field tabular h-10" />
              </div>
              <p className="mt-1.5 text-[12px] leading-snug text-muted">Hides listings that don&apos;t state a salary.</p>
            </fieldset>
          </div>

          <div className="mt-8 hidden space-y-1.5 text-[14px] lg:block">
            <Link href="/dashboard/job-alerts" className="block font-medium text-primary hover:underline">Email me new matches</Link>
            <Link href="/market/salaries" className="block text-muted hover:text-foreground">Salary benchmarks</Link>
            <Link href="/market/demand" className="block text-muted hover:text-foreground">In-demand skills</Link>
          </div>
        </aside>

        <main className="min-w-0">
          <div className="mb-3 flex items-baseline justify-between" aria-live="polite">
            <h2 className="tabular text-[15px] text-muted">
              {loading ? "Searching…" : (
                <><span className="font-semibold text-foreground">{displayCount.toLocaleString("en-PK")}</span> {displayCount === 1 ? "job" : "jobs"}</>
              )}
            </h2>
          </div>

          {loading ? (
            <JobList label="Loading">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="flex gap-4 px-5 py-4">
                  <div className="h-11 w-11 animate-pulse rounded-lg bg-surface" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-1/2 animate-pulse rounded bg-surface" />
                    <div className="h-3 w-1/3 animate-pulse rounded bg-surface" />
                  </div>
                </div>
              ))}
            </JobList>
          ) : jobs.length === 0 ? (
            <div className="panel p-8">
              <p className="font-semibold">No jobs match these filters.</p>
              <p className="mt-1 text-[15px] text-muted">Remove a filter, or create an alert and we&apos;ll email you when one is posted.</p>
              <div className="mt-4 flex gap-2">
                <button onClick={clearFilters} className="btn btn-quiet">Clear filters</button>
                <Link href="/dashboard/job-alerts" className="btn btn-primary">Create alert</Link>
              </div>
            </div>
          ) : (
            <JobList label="Search results">
              {jobs.map((job) => <LiveJobCard key={job.id} job={job} />)}
            </JobList>
          )}
        </main>
      </div>
    </div>
  );
}

function Select({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[];
}) {
  const id = `f-${label.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-[13px] font-medium text-muted">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="field h-10">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}
