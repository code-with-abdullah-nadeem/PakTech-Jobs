import { NextRequest, NextResponse } from "next/server";
import { cronUnauthorized } from "@/lib/http/guards";
import { runFeedIngest } from "@/jobs/ingestFeeds";

/** GET /api/cron/ingest-feeds — daily import of external job feeds. */
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const denied = cronUnauthorized(req);
  if (denied) return denied;
  try {
    return NextResponse.json({ ok: true, ...(await runFeedIngest()) });
  } catch (error) {
    console.error("[ingest-feeds cron] error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
