import type { Metadata } from "next";
import { getCompanyProfile } from "@/lib/companyQueries";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const company = await getCompanyProfile(id);
  if (!company) return { title: "Company not found", robots: { index: false } };

  const name = company.companyName || company.name || "Company";
  const where = company.companyLocation ? ` in ${company.companyLocation}` : "";
  const open = company.jobPosts.length;
  return {
    alternates: { canonical: `/company/${id}` },
    title: `${name} — Tech Jobs & Company Profile`,
    description: `${open > 0 ? `${open} open tech ${open === 1 ? "job" : "jobs"}` : "Tech jobs"} at ${name}${where}, plus company details, response rate and reviews on PakTechJobs.`,
  };
}

export default function CompanyLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
