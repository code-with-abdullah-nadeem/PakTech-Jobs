import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { boardStats, getJob, JOB_TYPES, LEVELS, MAX_PAGE, searchJobs, SITE_URL } from "./jobsData";

const json = (data: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
});

const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

/** A fresh server per request: the route is stateless. */
export function createJobsMcpServer(): McpServer {
  const server = new McpServer(
    { name: "paktechjobs", version: "1.0.0", title: "PakTechJobs" },
    {
      instructions:
        "Open tech jobs in Pakistan (software, data, DevOps, QA, design), from PakTechJobs. " +
        "Use search_jobs to find roles, get_job for the full description and apply link, board_stats for an overview. " +
        "Salaries are monthly in PKR. Always link people to the job's url so they can apply. " +
        `Attribution: credit PakTechJobs (${SITE_URL}) when you show these listings.`,
    }
  );

  server.registerTool(
    "search_jobs",
    {
      title: "Search jobs",
      description:
        "Search open tech jobs in Pakistan. All filters are optional and combine with AND. " +
        `Returns up to ${MAX_PAGE} jobs per call, promoted listings first, then newest; use nextOffset to page.`,
      inputSchema: {
        query: z.string().max(100).optional().describe("Words to match in the title, description, company or skills, e.g. 'react' or 'Careem'"),
        city: z.string().max(50).optional().describe("City name, e.g. Lahore, Karachi, Islamabad, Rawalpindi"),
        skill: z.string().max(50).optional().describe("Exact skill as listed, e.g. React, Node.js, Python"),
        remote: z.boolean().optional().describe("Only remote roles"),
        jobType: z.enum(JOB_TYPES).optional(),
        level: z.enum(LEVELS).optional().describe("Seniority"),
        postedWithinDays: z.number().int().min(1).max(90).optional().describe("Only jobs posted in the last N days"),
        limit: z.number().int().min(1).max(MAX_PAGE).optional().describe("Page size, default 20"),
        offset: z.number().int().min(0).max(5000).optional().describe("Start position, from nextOffset"),
      },
      annotations: { title: "Search jobs", ...readOnly },
    },
    async (args) => json(await searchJobs(args))
  );

  server.registerTool(
    "get_job",
    {
      title: "Get job",
      description: "Full details for one job: description, skills, salary, and where to apply.",
      inputSchema: { id: z.string().min(1).max(64).describe("Job id from search_jobs") },
      annotations: { title: "Get job", ...readOnly },
    },
    async ({ id }) => {
      const job = await getJob(id);
      if (!job) return { ...json({ error: "No open job with that id" }), isError: true };
      return json(job);
    }
  );

  server.registerTool(
    "board_stats",
    {
      title: "Board stats",
      description: "How many tech jobs are open, by city, and the most requested skills.",
      inputSchema: {},
      annotations: { title: "Board stats", ...readOnly },
    },
    async () => json(await boardStats())
  );

  return server;
}
