import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/market/salaries" },
  title: "Pakistan IT Salary Database — Submitted Salaries",
  description:
    "Search salaries submitted by people working in Pakistan's IT industry, by role, city and experience.",
};

export default function MarketSalariesLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
