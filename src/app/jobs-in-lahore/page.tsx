import type { Metadata } from "next";
import CategoryJobsPage from "@/components/CategoryJobsPage";

// Listings are rendered on the server; refresh them every five minutes.
export const revalidate = 300;

export const metadata: Metadata = {
  alternates: { canonical: "/jobs-in-lahore" },
  title: "IT & Tech Jobs in Lahore 2026",
  description: "Find software engineering and IT jobs in Lahore, Pakistan. Browse the latest tech positions in Lahore.",
};

export default function Page() {
  return (
    <CategoryJobsPage
      title="Tech Jobs in Lahore — 2026"
      description="Software engineering and IT positions in Lahore, from recruiters approved by PakTechJobs and from company career pages."
      apiParams="city=Lahore"
      initialLocation="Lahore"
      seoHeading="Tech Jobs in Lahore, Pakistan"
      seoText="PakTechJobs lists the latest software engineering and IT jobs in Lahore. Listings come from recruiters approved by PakTechJobs and from company career pages. Browse frontend, backend, full-stack, DevOps, and AI roles in Lahore's growing tech scene."
    />
  );
}
