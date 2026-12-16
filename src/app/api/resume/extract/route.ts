import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { rateLimit, rateLimitByUser, RATE_LIMITS } from "@/lib/rateLimit";
import { extractResumeText, MAX_RESUME_BYTES, ResumeExtractError } from "@/lib/resume/extractText";

// pdf.js needs Node APIs, not the Edge runtime.
export const runtime = "nodejs";

/**
 * POST multipart/form-data with a "file" field (PDF, DOCX or TXT, max 5 MB).
 * Returns { text } for the resume checker and the recruiter resume match.
 * The file is read in memory and never stored.
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  const rl = session?.user
    ? await rateLimitByUser(session.user.id, RATE_LIMITS.resumeExtract)
    : await rateLimit(req, RATE_LIMITS.resumeExtract);
  if (rl) return rl;

  // Refuse obviously oversized bodies before buffering them.
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_RESUME_BYTES + 64 * 1024) {
    return NextResponse.json({ error: "The file must be under 5 MB." }, { status: 413 });
  }

  let file: FormDataEntryValue | null;
  try {
    file = (await req.formData()).get("file");
  } catch {
    return NextResponse.json({ error: "Send the resume as a file upload." }, { status: 400 });
  }
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "Choose a resume file to upload." }, { status: 400 });
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { text, kind } = await extractResumeText(bytes, file.name, file.type);
    return NextResponse.json({ text, kind, chars: text.length });
  } catch (e) {
    if (e instanceof ResumeExtractError) {
      const status = e.code === "too_large" ? 413 : e.code === "unsupported" ? 415 : 422;
      return NextResponse.json({ error: e.message, code: e.code }, { status });
    }
    console.error("[POST /api/resume/extract] error:", e);
    return NextResponse.json({ error: "Couldn't read that file. Paste the resume text instead." }, { status: 500 });
  }
}
