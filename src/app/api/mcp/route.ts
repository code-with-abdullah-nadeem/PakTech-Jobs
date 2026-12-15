import { NextRequest, NextResponse } from "next/server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createJobsMcpServer } from "@/lib/mcp/server";
import { rateLimitByUser } from "@/lib/rateLimit";
import { apiKeyFrom, verifyApiKey } from "@/lib/apiKeys";

/**
 * Read-only MCP server for PakTechJobs listings.
 * Connect any MCP client to https://www.paktechjobs.com/api/mcp with a free
 * API key from /developers, sent as "Authorization: Bearer ptj_..." or ?key=.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function rpcError(status: number, message: string): Response {
  return NextResponse.json({ jsonrpc: "2.0", error: { code: -32001, message }, id: null }, { status });
}

async function handle(req: NextRequest): Promise<Response> {
  const raw = apiKeyFrom(req);
  if (!raw) {
    return rpcError(401, "An API key is required. Create a free one at https://www.paktechjobs.com/developers and send it as 'Authorization: Bearer <key>' or add ?key=<key> to the URL.");
  }
  const key = await verifyApiKey(raw);
  if (!key) return rpcError(401, "This API key is not valid or has been revoked. Manage keys at https://www.paktechjobs.com/developers");

  // Limit per key, so one heavy user can't exhaust a shared office IP.
  const limited = await rateLimitByUser(key.id, {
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
