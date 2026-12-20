import type { Metadata } from "next";
import CategoryJobsPage from "@/components/CategoryJobsPage";

// Listings are rendered on the server; refresh them every five minutes.
export const revalidate = 300;

export const metadata: Metadata = {
  alternates: { canonical: "/remote-jobs" },
  title: "Remote Developer Jobs in Pakistan 2026",
  description: "Find the best remote software engineering, IT, and tech jobs for Pakistani developers. Work from home with top global companies.",
};

export default function Page() {
  return (
    <CategoryJobsPage
      title="Remote Developer Jobs in Pakistan — 2026"
      description="Work from anywhere. Browse remote tech jobs from Pakistani and international companies."
      apiParams="jobType=REMOTE"
      initialLocation="Remote"
      seoHeading="About Remote Developer Jobs in Pakistan"
      seoText="PakTechJobs lists the latest remote software engineering, development, and IT jobs for Pakistani professionals. Listings come from recruiters approved by PakTechJobs and from company career pages. Filter by skill, salary, and experience level to find your perfect remote role."
    />
  );
}
