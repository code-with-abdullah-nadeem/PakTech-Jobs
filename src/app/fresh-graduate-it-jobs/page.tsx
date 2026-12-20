import type { Metadata } from "next";
import CategoryJobsPage from "@/components/CategoryJobsPage";

// Listings are rendered on the server; refresh them every five minutes.
export const revalidate = 300;

export const metadata: Metadata = {
  alternates: { canonical: "/fresh-graduate-it-jobs" },
  title: "Fresh Graduate IT Jobs in Pakistan 2026",
  description: "Find entry-level and fresh graduate IT jobs in Pakistan. Junior developer positions for new graduates.",
};

export default function Page() {
  return (
    <CategoryJobsPage
      title="Fresh Graduate IT Jobs in Pakistan — 2026"
      description="Entry-level and junior positions perfect for fresh graduates, from recruiters approved by PakTechJobs and from company career pages."
      apiParams="experienceLevel=JUNIOR"
      seoHeading="Fresh Graduate IT Jobs in Pakistan"
      seoText="PakTechJobs lists the latest entry-level and fresh graduate IT jobs in Pakistan. Listings come from recruiters approved by PakTechJobs and from company career pages. Find junior developer, trainee, and associate positions across Pakistan."
    />
  );
}
