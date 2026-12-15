import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Jobs API for AI assistants (MCP)",
  description:
    "Connect Claude, ChatGPT, Cursor or any MCP client to PakTechJobs and search open tech jobs in Pakistan. Free, read-only, no sign-in.",
  alternates: { canonical: "/developers" },
};

const ENDPOINT = "https://www.paktechjobs.com/api/mcp";

const TOOLS = [
  ["search_jobs", "Search open jobs by keyword, city, skill, seniority, job type, remote, or how recently they were posted. Up to 50 results a call, with paging."],
  ["get_job", "The full description, skills, salary and apply link for one job."],
  ["board_stats", "How many jobs are open, which cities they are in, and the most requested skills."],
] as const;

function Code({ children }: { children: string }) {
  return (
    <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-surface px-4 py-3 font-mono text-[13px] leading-relaxed">
      <code>{children}</code>
    </pre>
  );
}

export default function DevelopersPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-12 sm:px-6">
      <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.02em]">Search PakTechJobs from your AI assistant</h1>
      <p className="mt-4 text-[17px] leading-relaxed text-muted">
        PakTechJobs runs a public MCP server. Connect it to Claude, ChatGPT, Cursor or any other MCP client and ask for jobs in plain
        language, or pull listings into your own tools. It is free, read-only and needs no account.
      </p>

      <section className="mt-10" aria-labelledby="connect">
        <h2 id="connect" className="text-[20px] font-semibold">Connect</h2>
        <p className="mt-2 text-[15px] text-muted">Server address (Streamable HTTP):</p>
        <Code>{ENDPOINT}</Code>

        <h3 className="mt-6 text-[16px] font-semibold">Claude</h3>
        <p className="mt-1 text-[15px] text-muted">Settings, Connectors, Add custom connector, then paste the address above. In Claude Code:</p>
        <Code>{`claude mcp add --transport http paktechjobs ${ENDPOINT}`}</Code>

        <h3 className="mt-6 text-[16px] font-semibold">Cursor, VS Code and other clients</h3>
        <p className="mt-1 text-[15px] text-muted">Add this to your MCP settings file:</p>
        <Code>{`{
  "mcpServers": {
    "paktechjobs": { "url": "${ENDPOINT}" }
  }
}`}</Code>
      </section>

      <section className="mt-10" aria-labelledby="tools">
        <h2 id="tools" className="text-[20px] font-semibold">What it can do</h2>
        <dl className="mt-4 divide-y divide-rule border-y border-rule">
          {TOOLS.map(([name, what]) => (
            <div key={name} className="grid gap-1 py-3 sm:grid-cols-[160px_1fr]">
              <dt className="font-mono text-[14px] font-medium">{name}</dt>
              <dd className="text-[15px] text-muted">{what}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-[15px] text-muted">
          Try asking: &quot;Find senior React jobs in Lahore posted this week&quot; or &quot;Which skills are most in demand in Karachi?&quot;
        </p>
      </section>

      <section className="mt-10" aria-labelledby="terms">
        <h2 id="terms" className="text-[20px] font-semibold">Fair use</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">
          Up to 120 requests a minute from one address. Salaries are monthly, in PKR. When you show a listing to someone, link to its
          PakTechJobs page and credit PakTechJobs. The server covers jobs posted here and jobs from company careers boards; listings
          that other job sites supplied are not included.
        </p>
        <p className="mt-4 text-[15px] text-muted">
          Hiring? <Link href="/pricing" className="font-medium text-primary hover:underline">Post a job</Link>; it shows up here and in
          every connected assistant.
        </p>
      </section>
    </div>
  );
}
