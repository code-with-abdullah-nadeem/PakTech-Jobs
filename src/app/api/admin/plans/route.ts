import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validatePlanChange, type PlanChangeInput } from "@/lib/planChange";
import { applyPlanChange, PlanChangeError, PLAN_USER_SELECT } from "@/lib/planAdmin";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (session.user.role !== "ADMIN") return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { adminId: session.user.id as string };
}

/** GET — open upgrade requests and every paid employer, for the admin Plans tab. */
export async function GET() {
  const gate = await requireAdmin();
  if (gate.error) return gate.error;

  const [requests, paid] = await Promise.all([
    prisma.planEnquiry.findMany({
      where: { status: "OPEN" },
      orderBy: { createdAt: "asc" },
      take: 200,
      select: { id: true, kind: true, message: true, createdAt: true, recruiter: { select: PLAN_USER_SELECT } },
    }),
    prisma.user.findMany({
      where: { role: "RECRUITER", tier: { in: ["PRO", "ENTERPRISE"] } },
      orderBy: [{ subscriptionExpiry: { sort: "asc", nulls: "last" } }],
      take: 500,
      select: PLAN_USER_SELECT,
    }),
  ]);

  return NextResponse.json({ requests, paid });
}

/** POST { userId, tier, durationMonths?, seats?, accountManagerName? } — set a recruiter's plan. */
export async function POST(request: Request) {
  const gate = await requireAdmin();
  if (gate.error) return gate.error;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const userId = body.userId;
  if (typeof userId !== "string" || !userId) {
    return NextResponse.json({ error: "Choose a recruiter." }, { status: 400 });
  }
  const input = {
    tier: body.tier,
    durationMonths: body.durationMonths,
    seats: body.seats ?? undefined,
    accountManagerName: body.accountManagerName ?? null,
  } as PlanChangeInput;
  const invalid = validatePlanChange(input);
  if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });

  try {
    return NextResponse.json(await applyPlanChange(gate.adminId!, userId, input));
  } catch (e) {
    if (e instanceof PlanChangeError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("[POST /api/admin/plans] error:", e);
    return NextResponse.json({ error: "Couldn't change the plan. Try again." }, { status: 500 });
  }
}
