import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";

type Props = { params: Promise<{ id: string }> };

// The profile page is a client component and can't export metadata; without
// this every company shared the site-wide homepage title.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  let company: { name: string | null; companyName: string | null; companyLocation: string | null } | null = null;
  try {
    company = await prisma.user.findUnique({
      where: { id, role: "RECRUITER" },
      select: { name: true, companyName: true, companyLocation: true },
    });
  } catch {
    company = null;
  }
  if (!company) return { title: "Company not found", robots: { index: false } };

  const name = company.companyName || company.name || "Company";
  const where = company.companyLocation ? ` in ${company.companyLocation}` : "";
  return {
    alternates: { canonical: `/company/${id}` },
    title: `${name} — Tech Jobs & Company Profile`,
    description: `Open tech jobs at ${name}${where}, plus company details, response rate and reviews on PakTechJobs.`,
  };
}

export default function CompanyLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
