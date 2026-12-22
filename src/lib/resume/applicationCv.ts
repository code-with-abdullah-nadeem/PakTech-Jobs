/**
 * Reads applicants' uploaded CVs (stored on Cloudinary) so the AI ranking can
 * use them. Each CV is read once: the text is saved on the application, and a
 * CV that can't be read is saved as "" so it isn't fetched again every ranking.
 */
import { openCv } from "@/lib/cvStorage";
import { prisma } from "@/lib/prisma";
import { extractResumeText, MAX_RESUME_BYTES } from "./extractText";

export interface CvSource {
  id: string;
  cvPublicId: string | null;
  cvFileName: string | null;
  cvText: string | null;
  cvTextAt: Date | null;
}

export interface CvDeps {
  open: (publicId: string, signal: AbortSignal) => Promise<Response>;
  save: (id: string, cvText: string) => Promise<unknown>;
  extract: typeof extractResumeText;
}

const FETCH_TIMEOUT_MS = 10_000;
const CONCURRENCY = 4;

export const defaultCvDeps: CvDeps = {
  open: openCv,
  save: (id, cvText) => prisma.application.update({ where: { id }, data: { cvText, cvTextAt: new Date() } }),
  extract: extractResumeText,
};

async function download(publicId: string, open: CvDeps["open"]): Promise<Uint8Array> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await open(publicId, ctrl.signal);
    if (!res.ok) throw new Error(`CV download failed with ${res.status}`);
    const size = Number(res.headers.get("content-length") ?? 0);
    if (size > MAX_RESUME_BYTES) throw new Error("CV is over 5 MB");
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength > MAX_RESUME_BYTES) throw new Error("CV is over 5 MB");
    return bytes;
  } finally {
    clearTimeout(timer);
  }
}

/** Reads one CV and saves the result. Returns the text, or "" if unreadable. */
async function readAndSave(app: CvSource, deps: CvDeps): Promise<string> {
  let text = "";
  try {
    const bytes = await download(app.cvPublicId!, deps.open);
    text = (await deps.extract(bytes, app.cvFileName ?? "")).text;
  } catch (e) {
    // Unreadable (old .doc, scanned PDF, deleted file): rank on the profile instead.
    console.warn(`[cv] application ${app.id}: ${(e as Error).message}`);
  }
  try {
    await deps.save(app.id, text);
  } catch (e) {
    console.warn(`[cv] couldn't save text for application ${app.id}: ${(e as Error).message}`);
  }
  return text;
}

/**
 * Returns each application's CV text (missing when there is none), reading and
 * saving any CV not read before. Never throws: ranking goes ahead without a CV.
 */
export async function getCvTexts(apps: CvSource[], deps: CvDeps = defaultCvDeps): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const todo: CvSource[] = [];
  for (const a of apps) {
    if (a.cvTextAt) {
      if (a.cvText) out.set(a.id, a.cvText);
    } else if (a.cvPublicId) {
      todo.push(a);
    }
  }
  for (let i = 0; i < todo.length; i += CONCURRENCY) {
    const batch = todo.slice(i, i + CONCURRENCY);
    const texts = await Promise.all(batch.map((a) => readAndSave(a, deps)));
    batch.forEach((a, j) => {
      if (texts[j]) out.set(a.id, texts[j]);
    });
  }
  return out;
}

/**
 * How many CV characters each candidate gets in the ranking prompt, so the
 * whole prompt stays within Groq's per-request token limits.
 */
export function cvCharsPerCandidate(candidates: number, totalBudget = 16_000): number {
  if (candidates <= 0) return 0;
  return Math.max(300, Math.min(2500, Math.floor(totalBudget / candidates)));
}

/** Trims CV text to a prompt excerpt, cutting at a word boundary. */
export function cvExcerpt(text: string, maxChars: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= maxChars) return flat;
  const cut = flat.slice(0, maxChars);
  const space = cut.lastIndexOf(" ");
  return (space > maxChars * 0.8 ? cut.slice(0, space) : cut) + " …";
}
