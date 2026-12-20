import type { Metadata } from "next";
import CategoryJobsPage from "@/components/CategoryJobsPage";

// Listings are rendered on the server; refresh them every five minutes.
export const revalidate = 300;

export const metadata: Metadata = {
  alternates: { canonical: "/ai-jobs-pakistan" },
  title: "AI & Machine Learning Jobs in Pakistan 2026",
  description: "Find AI, ML, and data science jobs in Pakistan. Browse Python, TensorFlow, and machine learning positions.",
};

export default function Page() {
  return (
    <CategoryJobsPage
      title="AI & Machine Learning Jobs in Pakistan — 2026"
      description="Python, TensorFlow, and data science positions from recruiters approved by PakTechJobs and from company career pages."
      apiParams="category=ai-ml,AI,Machine Learning,ML,AI/ML,Data Science,Deep Learning,NLP"
      seoHeading="AI & Machine Learning Jobs in Pakistan"
      seoText="Browse the latest AI, machine learning, and data science jobs in Pakistan on PakTechJobs. Listings come from recruiters approved by PakTechJobs and from company career pages. Find Python, TensorFlow, PyTorch, and NLP roles across Pakistan."
    />
  );
}
