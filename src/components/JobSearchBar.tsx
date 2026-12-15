"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface JobSearchBarProps {
  className?: string;
  initialKeyword?: string;
  initialLocation?: string;
}

const LOCATIONS = ["Anywhere in Pakistan", "Lahore", "Karachi", "Islamabad", "Rawalpindi", "Remote"];

/** Sends people to /jobs with the query in the URL, which the search page reads. */
export default function JobSearchBar({ className = "", initialKeyword = "", initialLocation = LOCATIONS[0] }: JobSearchBarProps) {
  const router = useRouter();
  const [keyword, setKeyword] = useState(initialKeyword);
  const [location, setLocation] = useState(initialLocation);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (keyword.trim()) params.set("q", keyword.trim());
    if (location === "Remote") params.set("jobType", "REMOTE");
    else if (location !== LOCATIONS[0]) params.set("city", location);
    const qs = params.toString();
    router.push(`/jobs${qs ? `?${qs}` : ""}`);
  }

  return (
    <form onSubmit={submit} role="search" className={`grid gap-2 sm:grid-cols-[1fr_230px_auto] ${className}`}>
      <label className="sr-only" htmlFor="job-q">Role, skill or company</label>
      <input
        id="job-q"
        type="search"
        className="field h-12 text-[16px]"
        placeholder="Role, skill or company — e.g. React, DevOps, Motive"
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
        autoComplete="off"
      />
      <label className="sr-only" htmlFor="job-loc">Location</label>
      <select id="job-loc" className="field h-12 text-[16px]" value={location} onChange={(e) => setLocation(e.target.value)}>
        {LOCATIONS.map((l) => <option key={l}>{l}</option>)}
      </select>
      <button type="submit" className="btn btn-primary h-12 px-6 text-[16px]">Search jobs</button>
    </form>
  );
}
