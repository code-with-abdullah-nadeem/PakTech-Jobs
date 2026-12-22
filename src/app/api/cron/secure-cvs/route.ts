import { NextRequest, NextResponse } from "next/server";
import { secureOldCvs } from "@/lib/cvStorage";

export const maxDuration = 60;

/** Moves CVs uploaded before private storage out of public Cloudinary URLs. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await secureOldCvs(Date.now() + 45_000);
    console.log("[secure-cvs]", JSON.stringify(result));
    return NextResponse.json(result);
  } catch (err) {
    console.error("[secure-cvs] error:", (err as { error?: unknown })?.error ?? err);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
