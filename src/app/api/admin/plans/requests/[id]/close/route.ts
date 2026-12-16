import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** POST — dismiss an upgrade request without changing the plan (admin only). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  const result = await prisma.planEnquiry.updateMany({
    where: { id, status: "OPEN" },
    data: { status: "CLOSED", handledAt: new Date(), handledById: session.user.id },
  });
  if (result.count === 0) return NextResponse.json({ error: "Request not found or already closed." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
