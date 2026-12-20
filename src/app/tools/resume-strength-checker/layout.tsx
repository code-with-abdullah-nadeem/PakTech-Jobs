import type { Metadata } from "next";
import { getToolBySlug } from "@/data/tools";

// The tool page is a client component and can't export metadata; without
// this it would inherit the generic /tools title and description.
const tool = getToolBySlug("resume-strength-checker")!;

export const metadata: Metadata = {
  alternates: { canonical: "/tools/resume-strength-checker" },
  title: tool.title,
  description: tool.description,
  openGraph: { title: tool.title, description: tool.description },
};

export default function ResumeCheckerLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
