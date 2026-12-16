/**
 * Turns an uploaded resume/CV file into plain text the AI can read.
 *
 * Supports PDF (via unpdf, which runs on Vercel), DOCX (via mammoth) and TXT.
 * Legacy .doc files are not supported: there is no reliable pure-JS parser.
 * Scanned PDFs (images with no text layer) are reported as such instead of
 * being passed to the AI as noise.
 */

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;

/** Below this many characters of real text the file is treated as unreadable. */
export const MIN_RESUME_CHARS = 50;

/** Text kept per resume; the AI routes trim further for their prompts. */
export const MAX_RESUME_CHARS = 20_000;

export type ResumeKind = "pdf" | "docx" | "txt";

export type ResumeExtractCode = "unsupported" | "too_large" | "empty" | "unreadable";

export class ResumeExtractError extends Error {
  constructor(readonly code: ResumeExtractCode, message: string) {
    super(message);
    this.name = "ResumeExtractError";
  }
}

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Works out the file type from its bytes first, then its name and MIME type. */
export function detectResumeKind(bytes: Uint8Array, fileName = "", mimeType = ""): ResumeKind | "doc" | null {
  const name = fileName.toLowerCase();
  // %PDF
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "pdf";
  // PK\x03\x04 = zip container; a .docx is one
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return name.endsWith(".docx") || mimeType === DOCX_MIME || !name.includes(".") ? "docx" : null;
  }
  // D0 CF 11 E0 = legacy OLE container (.doc)
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) return "doc";
  if (name.endsWith(".txt") || mimeType === "text/plain") return "txt";
  return null;
}

/**
 * Collapses whitespace and drops control characters. Keeps U+FFFD (bytes that
 * were not valid text) so looksLikeText can count them as noise.
 */
export function cleanResumeText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_RESUME_CHARS);
}

/** True when the text looks like words rather than binary or encoding noise. */
export function looksLikeText(text: string): boolean {
  if (text.length < MIN_RESUME_CHARS) return false;
  const letters = (text.match(/\p{L}/gu) ?? []).length;
  const visible = text.replace(/\s/g, "").length;
  return visible > 0 && letters / visible >= 0.5;
}

async function pdfText(bytes: Uint8Array): Promise<string> {
  const { getDocumentProxy, extractText } = await import("unpdf");
  try {
    // pdf.js takes ownership of the buffer it is given, so hand it a copy.
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const { text } = await extractText(pdf, { mergePages: true });
    return text;
  } catch {
    throw new ResumeExtractError("unreadable", "This PDF could not be opened. It may be damaged or password-protected.");
  }
}

async function docxText(bytes: Uint8Array): Promise<string> {
  const mammoth = await import("mammoth");
  try {
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    return value;
  } catch {
    throw new ResumeExtractError("unreadable", "This Word file could not be opened. It may be damaged.");
  }
}

/** Extracts clean text from a resume file, or throws ResumeExtractError. */
export async function extractResumeText(
  bytes: Uint8Array,
  fileName = "",
  mimeType = "",
): Promise<{ text: string; kind: ResumeKind }> {
  if (bytes.byteLength > MAX_RESUME_BYTES) {
    throw new ResumeExtractError("too_large", "The file must be under 5 MB.");
  }
  const kind = detectResumeKind(bytes, fileName, mimeType);
  if (kind === "doc") {
    throw new ResumeExtractError("unsupported", "Old .doc files can't be read. Save it as .docx or PDF and upload again.");
  }
  if (!kind) {
    throw new ResumeExtractError("unsupported", "Upload a PDF, DOCX or TXT file.");
  }

  const raw =
    kind === "pdf" ? await pdfText(bytes) :
    kind === "docx" ? await docxText(bytes) :
    new TextDecoder("utf-8", { fatal: false }).decode(bytes);

  const text = cleanResumeText(raw);
  if (!looksLikeText(text)) {
    throw new ResumeExtractError(
      "empty",
      kind === "pdf"
        ? "No text was found in this PDF. It may be a scanned image. Upload a text-based PDF or paste your resume instead."
        : "No readable text was found in this file. Paste your resume text instead.",
    );
  }
  return { text: text.replace(/\ufffd/g, ""), kind };
}
