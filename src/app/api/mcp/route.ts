import { NextRequest, NextResponse } from "next/server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createJobsMcpServer } from "@/lib/mcp/server";
import { rateLimit } from "@/lib/rateLimit";

/**
 * Public, read-only MCP server for PakTechJobs listings.
 * Connect any MCP client to https://www.paktechjobs.com/api/mcp
 * (Streamable HTTP, no sign-in).
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function handle(req: NextRequest): Promise<Response> {
  const limited = await rateLimit(req, {
    prefix: "mcp",
    limit: 120,
    windowSeconds: 60,
    message: "Rate limit: 120 requests a minute. Slow down and retry.",
  });
  if (limited) return limited;

  // Stateless: no session ids, plain JSON responses, one server per request.
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  const server = createJobsMcpServer();
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    // Close after the response is produced; JSON mode has no open stream.
    void server.close();
  }
}

export async function POST(req: NextRequest) {
  return handle(req);
}

// Stateless servers have no server-to-client stream or session to end.
export async function GET() {
  return NextResponse.json(
    { jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed. POST JSON-RPC to this endpoint." }, id: null },
    { status: 405, headers: { Allow: "POST" } }
  );
}

export const DELETE = GET;
