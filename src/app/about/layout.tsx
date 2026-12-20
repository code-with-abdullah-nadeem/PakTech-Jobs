import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/about" },
  title: "About PakTechJobs",
  description:
    "PakTechJobs is a job board and career resource for Pakistan's tech industry: live jobs, salary guides, free career tools and courses.",
};

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
