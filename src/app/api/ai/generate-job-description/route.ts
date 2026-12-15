import { NextRequest, NextResponse } from "next/server";
import { aiErrorBody, groqChat } from "@/lib/ai/groq";
import { auth } from "@/lib/auth";
import { rateLimitByUser, RATE_LIMITS } from "@/lib/rateLimit";
import { requireVerifiedRecruiter } from "@/lib/requireVerifiedRecruiter";

export async function POST(req: NextRequest) {
  const session = await auth();
  const guard = await requireVerifiedRecruiter(session);
  if (guard) return guard;

  const rl = await rateLimitByUser(session!.user.id, RATE_LIMITS.ai);
  if (rl) return rl;

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { title, skills, experienceLevel, jobType, city } = body as Record<string, unknown>;

  if (!title || typeof title !== "string") {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }

  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 20).join(", ") : "");

  try {
    const description = await groqChat({
      system:
        "You write job descriptions for tech companies hiring in Pakistan. Plain text only: no markdown headings, " +
        "no asterisks, no emojis. Use short paragraphs and lines starting with a hyphen for lists. Never invent the " +
        "company's name, salary figures or benefits that weren't given; write [Company] where the name belongs.",
      user: `Write a job description for this role.

Title: ${title.slice(0, 120)}
Skills: ${list(skills) || "not specified"}
Experience level: ${typeof experienceLevel === "string" ? experienceLevel : "not specified"}
Job type: ${typeof jobType === "string" ? jobType : "not specified"}
Location: ${typeof city === "string" && city ? city : "Pakistan"}

Include, in this order: a 2-3 sentence overview of the role; 5-7 responsibilities; required skills and experience;
nice-to-have skills; and a short "How to apply" line. 250-400 words.`,
      maxTokens: 1800,
      temperature: 0.6,
    });
    return NextResponse.json({ description });
  } catch (error) {
    console.error("[AI generate-job-description] error:", error);
    const { body, status } = aiErrorBody(error);
    return NextResponse.json(body, { status });
  }
}
