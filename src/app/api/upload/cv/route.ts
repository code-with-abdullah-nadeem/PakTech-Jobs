import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isOwnCvId } from "@/lib/cvAccess";
import { openCv } from "@/lib/cvStorage";

const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status });

/**
 * GET ?applicationId=…: the CV itself, to the applicant who sent it or the
 * recruiter whose job it was sent to. The link alone is useless to anyone else.
 */
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return fail("Unauthorized", 401);

  const applicationId = req.nextUrl.searchParams.get("applicationId");
  if (!applicationId) return fail("applicationId is required", 400);

  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    select: { applicantId: true, cvPublicId: true, cvFileName: true, jobPost: { select: { recruiterId: true } } },
  });
  const { id: userId, role } = session.user;
  const allowed =
    (role === "APPLICANT" && app?.applicantId === userId) ||
    (role === "RECRUITER" && app?.jobPost.recruiterId === userId);
  // Same answer for "not yours" and "doesn't exist". The id check stops an
  // application record from pointing at someone else's file.
  if (!app?.cvPublicId || !allowed || !isOwnCvId(app.cvPublicId, app.applicantId)) {
    return fail("CV not found", 404);
  }

  try {
    const file = await openCv(app.cvPublicId, AbortSignal.timeout(20_000));
    if (!file.ok || !file.body) {
      console.error(`[GET /api/upload/cv] storage returned ${file.status} for application ${applicationId}`);
      return fail("CV unavailable", 502);
    }
    // Only PDFs open in the browser; anything else is a download.
    const name = app.cvFileName || "cv.pdf";
    const isPdf = name.toLowerCase().endsWith(".pdf");
    return new NextResponse(file.body, {
      headers: {
        "Content-Type": isPdf ? "application/pdf" : "application/octet-stream",
        "Content-Disposition": `${isPdf ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name.toWellFormed()).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase())}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    console.error("[GET /api/upload/cv] error:", err);
    return fail("CV unavailable", 502);
  }
}
