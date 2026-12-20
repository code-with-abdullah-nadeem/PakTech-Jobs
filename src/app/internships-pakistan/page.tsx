import type { Metadata } from "next";
import CategoryJobsPage from "@/components/CategoryJobsPage";

// Listings are rendered on the server; refresh them every five minutes.
export const revalidate = 300;

export const metadata: Metadata = {
  alternates: { canonical: "/internships-pakistan" },
  title: "Tech Internships in Pakistan 2026",
  description: "Find software engineering and IT internships in Pakistan. Browse internship opportunities for students and fresh graduates.",
};

export default function Page() {
  return (
    <CategoryJobsPage
      title="Tech Internships in Pakistan — 2026"
      description="Software engineering and IT internships from recruiters approved by PakTechJobs and from company career pages."
      apiParams="jobType=INTERNSHIP"
      seoHeading="Tech Internships in Pakistan"
      seoText="PakTechJobs lists the latest software engineering and IT internships in Pakistan. Listings come from recruiters approved by PakTechJobs and from company career pages. Find paid and unpaid internships in Lahore, Karachi, Islamabad and remote."
    />
  );
}
