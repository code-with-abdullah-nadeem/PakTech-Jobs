import type { Metadata } from "next";
import CategoryJobsPage from "@/components/CategoryJobsPage";

// Listings are rendered on the server; refresh them every five minutes.
export const revalidate = 300;

export const metadata: Metadata = {
  alternates: { canonical: "/nodejs-jobs-pakistan" },
  title: "Node.js Developer Jobs in Pakistan 2026",
  description: "Find Node.js backend developer jobs in Pakistan. Browse positions in Lahore, Karachi, Islamabad and remote.",
};

export default function Page() {
  return (
    <CategoryJobsPage
      title="Node.js Developer Jobs in Pakistan — 2026"
      description="Backend and full-stack Node.js positions from recruiters approved by PakTechJobs and from company career pages."
      apiParams="q=Node.js"
      seoHeading="Node.js Developer Jobs in Pakistan"
      seoText="Browse the latest Node.js developer jobs in Pakistan on PakTechJobs. Listings come from recruiters approved by PakTechJobs and from company career pages. Find backend and full-stack Node.js roles across Lahore, Karachi, Islamabad and remote."
    />
  );
}
