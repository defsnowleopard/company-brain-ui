import { NextResponse } from "next/server";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json(
      { connected: false, error: "Endpoint unavailable" },
      { status: 403 }
    );
  }

  const url = process.env.GBRAIN_MCP_URL;
  const token = process.env.GBRAIN_API_TOKEN;

  if (!url || !token) {
    return NextResponse.json(
      { connected: false, error: "Missing GBrain configuration" },
      { status: 503 }
    );
  }

  let query: string;

  try {
    const body = await request.json();
    query = typeof body.query === "string"
      ? body.query.trim()
      : "";

    if (!query || query.length > 500) {
      throw new Error("Invalid query");
    }
  } catch {
    return NextResponse.json(
      { connected: false, error: "Invalid search query" },
      { status: 400 }
    );
  }

  const client = new Client({
    name: "company-brain-ui",
    version: "1.0.0"
  });

  try {
    const transport = new StreamableHTTPClientTransport(
      new URL(url),
      {
        requestInit: {
          headers: {
            Authorization: `Bearer ${token}`
          },
          redirect: "error"
        }
      }
    );

    await client.connect(transport, { timeout: 15000 });

    const result = await client.callTool({
      name: "recall",
      arguments: {
        query,
        source_id: "default",
        limit: 5,
        budget_tokens: 3000,
        budget_policy: "query_first",
        max_chars: 10000
      }
    }, undefined, { timeout: 30000 });

    if (result.isError || !Array.isArray(result.content)) {
      throw new Error("Search failed");
    }

    const content = result.content.find(
      item => item.type === "text"
    );

    if (!content || typeof content.text !== "string") {
      throw new Error("Invalid response");
    }

    const parsed = JSON.parse(content.text);

    if (!Array.isArray(parsed.results)) {
      throw new Error("Invalid results");
    }

    return NextResponse.json({
      connected: true,
      service: "Team GBrain",
      lastChecked: new Date().toISOString(),
      results: parsed.results.filter(
        (item: { source_id?: string }) =>
          item.source_id === "default"
      ),
      truncated: parsed.truncated ?? false
    }, {
      headers: { "Cache-Control": "no-store" }
    });

  } catch {
    return NextResponse.json(
      { connected: false, error: "Knowledge search failed" },
      { status: 502 }
    );
  } finally {
    await client.close().catch(() => {});
  }
}
