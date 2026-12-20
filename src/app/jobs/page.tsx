import type { Metadata } from "next";
import JobsBoard from "./JobsBoard";
import { getListingJobs } from "@/lib/jobQueries";

// Server-rendered so the listing is in the HTML that crawlers fetch
// (robots.txt keeps them out of /api/, which the filters call).
export const revalidate = 300;

export const metadata: Metadata = {
  alternates: { canonical: "/jobs" },
};

export default async function JobsPage() {
  const jobs = await getListingJobs("", 300);
  return <JobsBoard initialJobs={jobs} />;
}
