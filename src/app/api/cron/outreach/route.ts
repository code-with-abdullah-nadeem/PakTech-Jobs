import { NextRequest, NextResponse } from "next/server";
import { cronUnauthorized } from "@/lib/http/guards";
import { runOutreach } from "@/jobs/outreach";

/**
 * GET /api/cron/outreach — discovers employer contacts and sends the day's
 * outreach batch. Does nothing but discovery until an admin enables sending.
 */
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const denied = cronUnauthorized(req);
  if (denied) return denied;
  try {
    return NextResponse.json({ ok: true, ...(await runOutreach()) });
  } catch (error) {
    console.error("[outreach cron] error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
