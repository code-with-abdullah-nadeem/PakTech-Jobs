import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminForbidden } from "@/lib/http/guards";

export const dynamic = "force-dynamic";

/**
 * GET — promotion revenue: paid by month (last 12), outstanding invoices,
 * open plan enquiries and paying-tier accounts. Promotions are billed by hand,
 * so this is the only place the admin sees money in one view.
 */
export async function GET() {
  const denied = await adminForbidden();
  if (denied) return denied;

  const since = new Date();
  since.setUTCMonth(since.getUTCMonth() - 11, 1);
  since.setUTCHours(0, 0, 0, 0);

  const [paid, outstanding, openEnquiries, tiers, promotedNow] = await Promise.all([
    prisma.promotionRequest.findMany({
      where: { paidAt: { gte: since }, amountPkr: { not: null } },
      select: { amountPkr: true, paidAt: true },
    }),
    prisma.promotionRequest.findMany({
      where: { status: "INVOICED", paidAt: null },
      orderBy: { invoicedAt: "asc" },
      select: {
        id: true, amountPkr: true, invoiceRef: true, invoicedAt: true, packageDays: true,
        jobPost: { select: { id: true, title: true } },
        recruiter: { select: { name: true, companyName: true, email: true } },
      },
    }),
    prisma.planEnquiry.count({ where: { status: "OPEN" } }),
    prisma.user.groupBy({ by: ["tier"], where: { role: "RECRUITER" }, _count: { _all: true } }),
    prisma.jobPost.count({ where: { isFeatured: true, featuredUntil: { gt: new Date() } } }),
  ]);

  const months: { month: string; amount: number; count: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(since);
    d.setUTCMonth(since.getUTCMonth() + i);
    months.push({ month: d.toISOString().slice(0, 7), amount: 0, count: 0 });
  }
  for (const p of paid) {
    const m = months.find((x) => x.month === p.paidAt!.toISOString().slice(0, 7));
    if (m) { m.amount += p.amountPkr ?? 0; m.count += 1; }
  }

  return NextResponse.json({
    months,
    total12: months.reduce((s, m) => s + m.amount, 0),
    outstanding,
    outstandingTotal: outstanding.reduce((s, o) => s + (o.amountPkr ?? 0), 0),
    openEnquiries,
    tiers: Object.fromEntries(tiers.map((t) => [t.tier, t._count._all])),
    promotedNow,
  });
}
