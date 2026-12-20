import type { Metadata } from "next";
import { getToolBySlug } from "@/data/tools";

// The tool page is a client component and can't export metadata; without
// this it would inherit the generic /tools title and description.
const tool = getToolBySlug("salary-comparison-tool")!;

export const metadata: Metadata = {
  alternates: { canonical: "/tools/salary-comparison-tool" },
  title: tool.title,
  description: tool.description,
  openGraph: { title: tool.title, description: tool.description },
};

export default function SalaryComparisonLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
