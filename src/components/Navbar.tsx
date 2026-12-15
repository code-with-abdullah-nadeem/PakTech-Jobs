"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import NotificationBell from "./NotificationBell";
import { ThemeToggle } from "./ThemeToggle";
import { Logo } from "./Logo";

const navLinks = [
  { href: "/salaries", label: "Salaries" },
  { href: "/tools", label: "Tools" },
  { href: "/resources", label: "Guides" },
  { href: "/pricing", label: "For employers" },
];

const jobsMenu = {
  browse: [
    { href: "/jobs", label: "All jobs" },
    { href: "/remote-jobs", label: "Remote" },
    { href: "/jobs-in-lahore", label: "Lahore" },
    { href: "/jobs-in-karachi", label: "Karachi" },
    { href: "/jobs-in-islamabad", label: "Islamabad" },
  ],
  skills: [
    { href: "/react-jobs-pakistan", label: "React" },
    { href: "/nodejs-jobs-pakistan", label: "Node.js" },
    { href: "/mern-jobs-pakistan", label: "MERN" },
    { href: "/ai-jobs-pakistan", label: "AI and ML" },
    { href: "/devops-jobs-pakistan", label: "DevOps" },
  ],
  entry: [
    { href: "/internships-pakistan", label: "Internships" },
    { href: "/fresh-graduate-it-jobs", label: "Fresh graduates" },
  ],
};

function getDashboardHref(role?: string) {
  if (role === "RECRUITER") return "/recruiter/dashboard";
  if (role === "ADMIN") return "/admin";
  return "/dashboard";
}

const menuItem = "block rounded-md px-3 py-2 text-[15px] text-foreground hover:bg-surface";

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [jobsOpen, setJobsOpen] = useState(false);
  const { data: session } = useSession();
  const pathname = usePathname();
  const jobsRef = useRef<HTMLDivElement>(null);

  // Close menus on navigation (adjusting state during render, per React docs)
  // and on outside click / Escape.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
    setJobsOpen(false);
  }

  useEffect(() => {
    if (!jobsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!jobsRef.current?.contains(e.target as Node)) setJobsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setJobsOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [jobsOpen]);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const topLink = (href: string) =>
    `relative flex h-16 items-center px-3 text-[15px] transition-colors ${
      isActive(href)
        ? "font-medium text-foreground after:absolute after:inset-x-3 after:bottom-0 after:h-[2px] after:bg-primary"
        : "text-muted hover:text-foreground"
    }`;

  return (
    <nav className="fixed inset-x-0 top-0 z-50 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85" aria-label="Main">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        <div className="flex items-center gap-2">
          <Link href="/" className="mr-3 flex items-center" aria-label="PakTechJobs home">
            <Logo size="md" />
          </Link>

          <div className="hidden items-center md:flex">
            <div className="relative" ref={jobsRef}>
              <button
                className={`${topLink("/jobs")} gap-1`}
                aria-expanded={jobsOpen}
                aria-haspopup="true"
                onClick={() => setJobsOpen((o) => !o)}
              >
                Jobs
                <svg className={`h-4 w-4 transition-transform ${jobsOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {jobsOpen && (
                <div className="absolute left-0 top-[calc(100%-4px)] z-50 grid w-[440px] grid-cols-2 gap-4 rounded-[10px] border border-border bg-card p-4 shadow-[0_12px_32px_-12px_rgba(16,24,32,0.25)]">
                  <div>
                    <p className="px-3 pb-1 text-[13px] font-semibold text-muted">Browse</p>
                    {jobsMenu.browse.map((l) => <Link key={l.href} href={l.href} className={menuItem}>{l.label}</Link>)}
                    <div className="my-2 border-t border-rule" />
                    {jobsMenu.entry.map((l) => <Link key={l.href} href={l.href} className={menuItem}>{l.label}</Link>)}
                  </div>
                  <div>
                    <p className="px-3 pb-1 text-[13px] font-semibold text-muted">By skill</p>
                    {jobsMenu.skills.map((l) => <Link key={l.href} href={l.href} className={menuItem}>{l.label}</Link>)}
                  </div>
                </div>
              )}
            </div>

            {navLinks.map((link) => (
              <Link key={link.href} href={link.href} className={topLink(link.href)}>{link.label}</Link>
            ))}
          </div>
        </div>

        <div className="hidden items-center gap-1 md:flex">
          <ThemeToggle />
          {session?.user ? (
            <>
              <NotificationBell />
              <Link href={getDashboardHref(session.user.role as string)} className="rounded-md px-3 py-2 text-[15px] text-muted hover:text-foreground">
                Dashboard
              </Link>
              <button onClick={() => signOut({ callbackUrl: "/" })} className="rounded-md px-3 py-2 text-[15px] text-muted hover:text-foreground">
                Sign out
              </button>
            </>
          ) : (
            <Link href="/login" className="rounded-md px-3 py-2 text-[15px] text-muted hover:text-foreground">Sign in</Link>
          )}
          {session?.user?.role !== "APPLICANT" && (
            <Link
              href={session?.user?.role === "RECRUITER" ? "/recruiter/jobs/new" : "/register?role=recruiter"}
              className="btn btn-primary ml-2 h-9 px-4 text-[14px]"
            >
              Post a job
            </Link>
          )}
          {!session?.user && (
            <Link href="/register" className="btn btn-quiet ml-1 h-9 px-4 text-[14px]">Create account</Link>
          )}
        </div>

        <div className="flex items-center gap-1 md:hidden">
          {session?.user && <NotificationBell />}
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="rounded-md p-2 text-foreground hover:bg-surface"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
          >
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              {mobileOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-border bg-card md:hidden">
          <div className="space-y-5 px-4 py-5">
            <div className="grid grid-cols-2 gap-2">
              {session?.user?.role !== "APPLICANT" && (
                <Link href="/register?role=recruiter" className="btn btn-primary">Post a job</Link>
              )}
              {session?.user ? (
                <Link href={getDashboardHref(session.user.role as string)} className="btn btn-quiet">Dashboard</Link>
              ) : (
                <Link href="/login" className="btn btn-quiet">Sign in</Link>
              )}
            </div>
            <div>
              <p className="mb-1 px-3 text-[13px] font-semibold text-muted">Jobs</p>
              {[...jobsMenu.browse, ...jobsMenu.entry].map((l) => <Link key={l.href} href={l.href} className={menuItem}>{l.label}</Link>)}
            </div>
            <div>
              <p className="mb-1 px-3 text-[13px] font-semibold text-muted">By skill</p>
              {jobsMenu.skills.map((l) => <Link key={l.href} href={l.href} className={menuItem}>{l.label}</Link>)}
            </div>
            <div>
              <p className="mb-1 px-3 text-[13px] font-semibold text-muted">More</p>
              {navLinks.map((l) => <Link key={l.href} href={l.href} className={menuItem}>{l.label}</Link>)}
            </div>
            <div className="flex items-center justify-between border-t border-border pt-4">
              <span className="px-3 text-[14px] text-muted">Theme</span>
              <ThemeToggle />
            </div>
            {session?.user && (
              <button onClick={() => signOut({ callbackUrl: "/" })} className={`${menuItem} w-full text-left text-muted`}>
                Sign out
              </button>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
