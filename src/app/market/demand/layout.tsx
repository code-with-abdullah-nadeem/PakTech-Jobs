import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/market/demand" },
  title: "Tech Skill Demand in Pakistan — Daily Heatmap",
  description:
    "Which tech skills Pakistani employers are hiring for, derived daily from active job posts on PakTechJobs. See in-demand and oversaturated skills by category.",
};

export default function DemandLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
