import type { MetadataRoute } from "next";

const BASE = "https://www.paktechjobs.com";

// Signed-in areas, auth forms and the JSON API. Public pages render their
// listings on the server, so crawlers don't need /api/ to see jobs.
const PRIVATE = [
  "/api/",
  "/admin/",
  "/recruiter/dashboard",
  "/recruiter/analytics",
  "/recruiter/ai-tools",
  "/recruiter/jobs/new",
  "/dashboard/",
  "/login",
  "/register",
];

// Crawlers that fetch pages to show and cite them in AI search answers.
// Being reachable makes the site eligible to appear; it doesn't guarantee it.
const AI_SEARCH_AGENTS = [
  "OAI-SearchBot", // ChatGPT search
  "ChatGPT-User", // pages a ChatGPT user asks it to open
  "PerplexityBot",
  "Perplexity-User",
  "Claude-SearchBot",
  "Claude-User",
];

// Crawlers that collect pages for model training. Allowed on public pages,
// which is a choice rather than a requirement for AI search visibility:
// move an agent to a `disallow: "/"` rule to opt out of training.
const AI_TRAINING_AGENTS = ["GPTBot", "ClaudeBot", "Google-Extended"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE },
      { userAgent: "Googlebot", allow: "/", disallow: ["/api/", "/admin/", "/dashboard/"] },
      { userAgent: "Bingbot", allow: "/", disallow: ["/api/", "/admin/", "/dashboard/"] },
      { userAgent: AI_SEARCH_AGENTS, allow: "/", disallow: PRIVATE },
      { userAgent: AI_TRAINING_AGENTS, allow: "/", disallow: PRIVATE },
    ],
    sitemap: `${BASE}/sitemap.xml`,
    host: BASE,
  };
}
