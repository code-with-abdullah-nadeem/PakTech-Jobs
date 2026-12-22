import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { ReviewType } from "@prisma/client";
import { emitToUser } from "@/lib/socketio";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { receiverId, applicationId, rating, comment } = body;

  if (!receiverId || !rating) return NextResponse.json({ error: "receiverId and rating required" }, { status: 400 });
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return NextResponse.json({ error: "rating must be 1-5" }, { status: 400 });

  // Verify receiver exists
  const receiver = await prisma.user.findUnique({ where: { id: receiverId }, select: { role: true } });
  if (!receiver) return NextResponse.json({ error: "Receiver not found" }, { status: 404 });

  const type: ReviewType = session.user.role === "APPLICANT"
    ? "APPLICANT_REVIEWS_RECRUITER"
    : "RECRUITER_REVIEWS_APPLICANT";

  // A review needs a real application linking exactly these two people.
  if (typeof applicationId !== "string" || !applicationId) {
    return NextResponse.json({ error: "applicationId required" }, { status: 400 });
  }
  if (comment !== undefined && comment !== null && (typeof comment !== "string" || comment.length > 2000)) {
    return NextResponse.json({ error: "comment must be 2000 characters or fewer" }, { status: 400 });
  }
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    select: { applicantId: true, jobPost: { select: { recruiterId: true } } },
  });
  if (!app) return NextResponse.json({ error: "Application not found" }, { status: 404 });
  const [mine, theirs] = session.user.role === "APPLICANT"
    ? [app.applicantId, app.jobPost.recruiterId]
    : [app.jobPost.recruiterId, app.applicantId];
  if (mine !== session.user.id || theirs !== receiverId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const already = await prisma.review.findFirst({
    where: { giverId: session.user.id, applicationId },
    select: { id: true },
  });
  if (already) return NextResponse.json({ error: "You already reviewed this application" }, { status: 409 });

  const review = await prisma.review.create({
    data: {
      giverId: session.user.id,
      receiverId,
      type,
      rating,
      comment: comment || null,
      applicationId: applicationId || null,
    },
  });

  // Notify receiver
  const notification = await prisma.notification.create({
    data: {
      userId: receiverId,
      type: "REVIEW_RECEIVED",
      title: "New Review",
      body: `You received a ${rating}-star review.`,
      data: { reviewId: review.id },
    },
  });

  emitToUser(receiverId, "notification:new", notification);

  return NextResponse.json(review, { status: 201 });
}
