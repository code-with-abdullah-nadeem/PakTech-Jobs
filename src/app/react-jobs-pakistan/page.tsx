import type { Metadata } from "next";
import CategoryJobsPage from "@/components/CategoryJobsPage";

// Listings are rendered on the server; refresh them every five minutes.
export const revalidate = 300;

export const metadata: Metadata = {
  alternates: { canonical: "/react-jobs-pakistan" },
  title: "React Developer Jobs in Pakistan 2026",
  description: "Browse React.js developer jobs in Pakistan. Find frontend and full-stack React positions in Lahore, Karachi, Islamabad and remote.",
};

export default function Page() {
  return (
    <CategoryJobsPage
      title="React Developer Jobs in Pakistan — 2026"
      description="Browse React.js positions from recruiters approved by PakTechJobs and from company career pages."
      apiParams="q=React"
      seoHeading="React Developer Jobs in Pakistan"
      seoText="Find the latest React.js developer jobs in Pakistan on PakTechJobs. Listings come from recruiters approved by PakTechJobs and from company career pages. Browse frontend and full-stack React positions in Lahore, Karachi, Islamabad and remote."
    />
  );
}
