import Link from "next/link";
import { Logo } from "./Logo";

const COLUMNS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "Find work",
    links: [
      { href: "/jobs", label: "All jobs" },
      { href: "/remote-jobs", label: "Remote" },
      { href: "/jobs-in-lahore", label: "Lahore" },
      { href: "/jobs-in-karachi", label: "Karachi" },
      { href: "/jobs-in-islamabad", label: "Islamabad" },
      { href: "/internships-pakistan", label: "Internships" },
      { href: "/fresh-graduate-it-jobs", label: "Fresh graduates" },
    ],
  },
  {
    title: "By skill",
    links: [
      { href: "/react-jobs-pakistan", label: "React" },
      { href: "/nodejs-jobs-pakistan", label: "Node.js" },
      { href: "/mern-jobs-pakistan", label: "MERN" },
      { href: "/ai-jobs-pakistan", label: "AI and ML" },
      { href: "/devops-jobs-pakistan", label: "DevOps" },
      { href: "/backend-jobs", label: "Backend" },
      { href: "/frontend-jobs", label: "Frontend" },
    ],
  },
  {
    title: "Career",
    links: [
      { href: "/salaries", label: "Salary guides" },
      { href: "/tools", label: "Calculators" },
      { href: "/resources", label: "Career advice" },
      { href: "/courses", label: "Courses" },
    ],
  },
  {
    title: "Employers",
    links: [
      { href: "/register?role=recruiter", label: "Post a job" },
      { href: "/pricing", label: "Pricing" },
      { href: "/developers", label: "Jobs API (MCP)" },
      { href: "/about", label: "About" },
      { href: "/contact", label: "Contact" },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="mt-10 border-t border-border bg-card">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.3fr_repeat(4,1fr)]">
          <div>
            <Link href="/" aria-label="PakTechJobs home"><Logo size="md" /></Link>
            <p className="mt-3 max-w-[240px] text-[14px] leading-relaxed text-muted">
              The job board for Pakistan&apos;s software, data and design people.
            </p>
          </div>
          {COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h2 className="text-[14px] font-semibold">{col.title}</h2>
              <ul className="mt-3 space-y-2">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="text-[14px] text-muted hover:text-foreground">{l.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-border pt-6 text-[13px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} PakTechJobs. Some listings are sourced from public company job boards and credited on each page.</p>
          <div className="flex gap-5">
            <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
            <Link href="/terms" className="hover:text-foreground">Terms</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
