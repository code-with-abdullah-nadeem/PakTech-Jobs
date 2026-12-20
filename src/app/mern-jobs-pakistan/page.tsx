import type { Metadata } from "next";
import CategoryJobsPage from "@/components/CategoryJobsPage";

// Listings are rendered on the server; refresh them every five minutes.
export const revalidate = 300;

export const metadata: Metadata = {
  alternates: { canonical: "/mern-jobs-pakistan" },
  title: "MERN Stack Jobs in Pakistan 2026",
  description: "Find MERN stack developer jobs in Pakistan. MongoDB, Express, React, Node.js positions in Lahore, Karachi and remote.",
};

export default function Page() {
  return (
    <CategoryJobsPage
      title="MERN Stack Jobs in Pakistan — 2026"
      description="MongoDB, Express, React, Node.js positions from recruiters approved by PakTechJobs and from company career pages."
      apiParams="q=MERN"
      seoHeading="MERN Stack Developer Jobs in Pakistan"
      seoText="PakTechJobs lists the latest MERN stack developer jobs in Pakistan. Listings come from recruiters approved by PakTechJobs and from company career pages. Find MongoDB, Express, React, and Node.js roles in Lahore, Karachi, Islamabad and remote."
    />
  );
}
