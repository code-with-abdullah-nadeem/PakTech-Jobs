/** Browser helper: sends a resume file to /api/resume/extract and returns its text. */

export const RESUME_ACCEPT = ".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain";

export async function readResumeFile(file: File): Promise<string> {
  if (file.size > 5 * 1024 * 1024) throw new Error("The file must be under 5 MB.");
  const form = new FormData();
  form.append("file", file);
  let res: Response;
  try {
    res = await fetch("/api/resume/extract", { method: "POST", body: form });
  } catch {
    throw new Error("Couldn't upload the file. Check your connection and try again.");
  }
  const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
  if (!res.ok || !data.text) throw new Error(data.error || "Couldn't read that file. Paste the resume text instead.");
  return data.text;
}
