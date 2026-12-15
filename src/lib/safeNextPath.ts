/** Only same-site paths are allowed as post-login destinations (no open redirects). */
export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return null;
  if (/^\/(login|register|api\/)/.test(raw)) return null;
  return raw.slice(0, 500);
}
