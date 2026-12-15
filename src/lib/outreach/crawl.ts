import { emailPriority, extractEmails } from "@/lib/feeds/normalize";

/**
 * Finds the hiring/contact address a company publishes on its own website.
 *
 * Polite by design: a handful of likely pages, robots.txt honoured, a short
 * timeout, and only addresses on the company's own domain are kept — so this
 * never harvests personal addresses from third-party sites.
 */

const UA = "PakTechJobsBot/1.0 (+https://www.paktechjobs.com/about)";
const PATHS = ["/", "/careers", "/jobs", "/contact", "/contact-us", "/about"];
const MAX_BYTES = 600_000;

/** Disallow prefixes for `User-agent: *` (and our own name). Minimal parser. */
export function parseRobots(txt: string): string[] {
  const disallow: string[] = [];
  let applies = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const [, key, value] = m;
    if (/^user-agent$/i.test(key)) applies = value === "*" || /paktechjobs/i.test(value);
    else if (applies && /^disallow$/i.test(key) && value) disallow.push(value);
  }
  return disallow;
}

export function allowedByRobots(path: string, disallow: string[]): boolean {
  return !disallow.some((d) => d === "/" || path.startsWith(d));
}

/** Keeps addresses on `domain` or its subdomains, best hiring inbox first. */
export function pickDomainEmails(emails: string[], domain: string, max = 2): string[] {
  return emails
    .filter((e) => {
      const host = e.split("@")[1];
      return host === domain || host.endsWith(`.${domain}`);
    })
    .sort((a, b) => emailPriority(b) - emailPriority(a))
    .slice(0, max);
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "text/html,text/plain" },
      signal: AbortSignal.timeout(10000),
      redirect: "follow",
      cache: "no-store",
    });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    if (!/text|html/.test(type)) return null;
    const text = await res.text();
    return text.slice(0, MAX_BYTES);
  } catch {
    return null;
  }
}

export async function discoverDomainEmails(domain: string): Promise<string[]> {
  const base = `https://${domain}`;
  const robots = await fetchText(`${base}/robots.txt`);
  const disallow = robots ? parseRobots(robots) : [];

  const found = new Set<string>();
  for (const path of PATHS) {
    if (!allowedByRobots(path, disallow)) continue;
    const html = await fetchText(`${base}${path}`);
    if (!html) continue;
    // mailto: links are often obfuscated in visible text but intact in href.
    const mailtos = [...html.matchAll(/mailto:([^"'?>\s]+)/gi)].map((m) => decodeURIComponent(m[1]));
    for (const e of extractEmails(`${html}\n${mailtos.join("\n")}`)) found.add(e);
    if (pickDomainEmails([...found], domain).some((e) => emailPriority(e) === 3)) break;
  }
  return pickDomainEmails([...found], domain);
}
