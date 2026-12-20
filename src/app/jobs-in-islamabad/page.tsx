import type { Metadata } from "next";
import CategoryJobsPage from "@/components/CategoryJobsPage";

// Listings are rendered on the server; refresh them every five minutes.
export const revalidate = 300;

export const metadata: Metadata = {
  alternates: { canonical: "/jobs-in-islamabad" },
  title: "IT & Tech Jobs in Islamabad 2026",
  description: "Find software engineering and IT jobs in Islamabad, Pakistan. Browse the latest tech positions in Islamabad.",
};

export default function Page() {
  return (
    <CategoryJobsPage
      title="Tech Jobs in Islamabad — 2026"
      description="Software engineering and IT positions in Islamabad, from recruiters approved by PakTechJobs and from company career pages."
      apiParams="city=Islamabad"
      initialLocation="Islamabad"
      seoHeading="Tech Jobs in Islamabad, Pakistan"
      seoText="PakTechJobs lists the latest software engineering and IT jobs in Islamabad. Listings come from recruiters approved by PakTechJobs and from company career pages. Browse frontend, backend, full-stack, DevOps, and AI roles in Islamabad's tech sector."
    />
  );
}
