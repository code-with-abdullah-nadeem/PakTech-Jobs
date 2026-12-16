import type { Metadata } from "next";
import Link from "next/link";
import { PROMOTION_PACKAGES, formatPkr } from "@/lib/promotionPricing";
import { getBoardStats } from "@/lib/jobQueries";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Pricing for employers",
  description:
    "Post tech jobs in Pakistan for free. Promote a listing to the top of search and the weekly digest from PKR 3,000. Pay by bank transfer, JazzCash or Easypaisa.",
  alternates: { canonical: "/pricing" },
};

const perDay = (price: number, days: number) => Math.round(price / days);

export default async function PricingPage() {
  const stats = await getBoardStats();
  const best = PROMOTION_PACKAGES.reduce((a, b) => (perDay(b.pricePkr, b.days) < perDay(a.pricePkr, a.days) ? b : a));

  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-12 sm:px-6">
      <header className="max-w-2xl">
        <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.02em] sm:text-[44px]">
          Posting is free. Promotion is how you get seen first.
        </h1>
        <p className="mt-4 text-[17px] leading-relaxed text-muted">
          Every listing goes live the moment you publish it. When a role is urgent, promote it: it sits above the
          {stats.open > 0 ? ` ${stats.open.toLocaleString("en-PK")} ` : " "}
          other open listings and goes out in the Monday email to developers.
        </p>
      </header>

      <section aria-labelledby="free" className="mt-12 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <div className="panel flex flex-col p-6">
          <h2 id="free" className="text-[18px] font-semibold">Free</h2>
          <p className="tabular mt-2 text-[32px] font-semibold tracking-[-0.02em]">PKR 0</p>
          <ul className="mb-7 mt-5 space-y-2.5 text-[15px] text-muted">
            <li>Publish as many listings as you need</li>
            <li>Applicants apply in one step with their saved profile</li>
            <li>Pipeline to shortlist, interview and reject</li>
            <li>Your reply rate shown on each listing, which helps good employers stand out</li>
          </ul>
          <Link href="/register?role=recruiter" className="btn btn-quiet mt-auto h-11 text-[15px]">
            Create an employer account
          </Link>
        </div>

        <div className="panel p-6" style={{ boxShadow: "inset 3px 0 0 var(--color-accent)" }}>
          <h2 className="text-[18px] font-semibold">Promoted listing</h2>
          <p className="mt-2 max-w-prose text-[15px] text-muted">
            Pinned above regular results on the job board, its city and skill pages, marked Promoted, and included at the top
            of the weekly digest. Pick a length when you promote from your jobs dashboard.
          </p>
          <table className="tabular mt-5 w-full text-left text-[15px]">
            <caption className="sr-only">Promotion packages</caption>
            <thead>
              <tr className="border-b border-border text-[13px] text-muted">
                <th scope="col" className="py-2 font-medium">Length</th>
                <th scope="col" className="py-2 font-medium">Price</th>
                <th scope="col" className="py-2 text-right font-medium">Per day</th>
              </tr>
            </thead>
            <tbody>
              {PROMOTION_PACKAGES.map((p) => (
                <tr key={p.days} className="border-b border-rule last:border-0">
                  <th scope="row" className="py-3 font-medium">
                    {p.label}
                    {p === best && <span className="ml-2 text-[13px] font-normal text-accent">Best value</span>}
                  </th>
                  <td className="py-3 font-semibold">{formatPkr(p.pricePkr)}</td>
                  <td className="py-3 text-right text-muted">{formatPkr(perDay(p.pricePkr, p.days))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Link href="/recruiter/jobs" className="btn btn-primary mt-6 h-11 w-full text-[15px] sm:w-auto sm:px-6">
            Promote a listing
          </Link>
        </div>
      </section>

      <section aria-labelledby="plans" className="mt-16 border-t border-border pt-10">
        <h2 id="plans" className="text-[22px] font-semibold tracking-[-0.01em]">For teams that hire every month</h2>
        <dl className="mt-6 grid gap-8 sm:grid-cols-2">
          <div>
            <dt className="text-[17px] font-semibold">Pro</dt>
            <dd className="mt-2 text-[15px] leading-relaxed text-muted">
              Premium listings with extra placement on every post, without promoting each one. Priced by volume.
            </dd>
          </div>
          <div>
            <dt className="text-[17px] font-semibold">Enterprise</dt>
            <dd className="mt-2 text-[15px] leading-relaxed text-muted">
              Search the CV database, several recruiter seats and a named account manager.
            </dd>
          </div>
        </dl>
        <p className="mt-6 text-[15px] text-muted">
          Ask from{" "}
          <Link href="/recruiter/dashboard#plan" className="font-medium text-foreground underline">your recruiter dashboard</Link>{" "}
          and we reply within one working day, or email{" "}
          <a href="mailto:paktechhjobs@gmail.com" className="font-medium text-foreground underline">paktechhjobs@gmail.com</a>.
        </p>
      </section>

      <section aria-labelledby="pay" className="mt-16 border-t border-border pt-10">
        <h2 id="pay" className="text-[22px] font-semibold tracking-[-0.01em]">How paying works</h2>
        <ol className="mt-6 grid gap-6 sm:grid-cols-3">
          {[
            ["Choose a package", "Pick the listing and a length from your jobs dashboard."],
            ["Get an invoice", "We email an invoice with a reference within a working day."],
            ["Pay locally", "Bank transfer, JazzCash or Easypaisa. The promotion starts when payment clears."],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-3">
              <span className="tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-light text-[14px] font-semibold text-primary">{i + 1}</span>
              <div>
                <p className="font-medium">{t}</p>
                <p className="mt-1 text-[15px] text-muted">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
