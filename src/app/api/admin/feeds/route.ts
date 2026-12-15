import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminForbidden } from "@/lib/http/guards";
import { ensureDefaultFeeds, runFeedIngest } from "@/jobs/ingestFeeds";
import { FEED_LABELS, NEEDS_IDENTIFIER, type FeedKindName } from "@/lib/feeds/adapters";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** GET — feed sources with live listing counts. */
export async function GET() {
  const denied = await adminForbidden();
  if (denied) return denied;
  await ensureDefaultFeeds();

  const [sources, counts] = await Promise.all([
    prisma.feedSource.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.jobPost.groupBy({
      by: ["source"],
      where: { source: { not: null }, isActive: true, isClosed: false },
      _count: { _all: true },
    }),
  ]);
  const liveByKind = Object.fromEntries(counts.map((c) => [c.source, c._count._all]));
  return NextResponse.json({ sources, liveByKind, kinds: FEED_LABELS });
}

/**
 * POST — { action: "create", kind, identifier, label, requirePakistanEligible }
 *      | { action: "run", sourceId? }
 */
export async function POST(req: NextRequest) {
  const denied = await adminForbidden();
  if (denied) return denied;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  if (body.action === "run") {
    const result = await runFeedIngest({ sourceId: typeof body.sourceId === "string" ? body.sourceId : undefined });
    return NextResponse.json(result);
  }

  if (body.action === "create") {
    const kind = String(body.kind ?? "") as FeedKindName;
    if (!(kind in FEED_LABELS)) return NextResponse.json({ error: "Unknown feed type" }, { status: 400 });
    const identifier = String(body.identifier ?? "").trim();
    if (NEEDS_IDENTIFIER.has(kind) && !/^[a-z0-9._-]{2,80}$/i.test(identifier)) {
      return NextResponse.json({ error: "Enter the company's board token, e.g. gomotive" }, { status: 400 });
    }
    const label = String(body.label ?? "").trim() || `${FEED_LABELS[kind]}${identifier ? ` — ${identifier}` : ""}`;
    try {
      const source = await prisma.feedSource.create({
        data: { kind, identifier, label, requirePakistanEligible: body.requirePakistanEligible !== false },
      });
      return NextResponse.json(source, { status: 201 });
    } catch {
      return NextResponse.json({ error: "That feed already exists" }, { status: 409 });
    }
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

/** PATCH — { id, isActive?, requirePakistanEligible?, label? } */
export async function PATCH(req: NextRequest) {
  const denied = await adminForbidden();
  if (denied) return denied;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (typeof body.id !== "string") return NextResponse.json({ error: "id required" }, { status: 400 });
  const data: Record<string, unknown> = {};
  if (typeof body.isActive === "boolean") data.isActive = body.isActive;
  if (typeof body.requirePakistanEligible === "boolean") data.requirePakistanEligible = body.requirePakistanEligible;
  if (typeof body.label === "string" && body.label.trim()) data.label = body.label.trim();
  const source = await prisma.feedSource.update({ where: { id: body.id }, data });
  return NextResponse.json(source);
}

/** DELETE ?id= — removes the source and closes its open listings. */
export async function DELETE(req: NextRequest) {
  const denied = await adminForbidden();
  if (denied) return denied;
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const src = await prisma.feedSource.delete({ where: { id } });
  const prefix = src.identifier && NEEDS_IDENTIFIER.has(src.kind) ? `${src.identifier}:` : "";
  const closed = await prisma.jobPost.updateMany({
    where: { source: src.kind, isClosed: false, ...(prefix ? { externalId: { startsWith: prefix } } : {}) },
    data: { isClosed: true, isActive: false },
  });
  return NextResponse.json({ ok: true, closed: closed.count });
}
