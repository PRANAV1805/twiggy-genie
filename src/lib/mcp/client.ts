import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { AuthUser } from "@/lib/auth";
import { createTwiggyMcpServer } from "./tools";

export interface McpToolCallOutput {
  isError: boolean;
  text: string;
  parsed: Record<string, unknown> | null;
}

/**
 * Executes an MCP tool through the official MCP SDK Client + Server protocol.
 * This guarantees Genie goes through the exact same Zod input schemas,
 * tool handlers, and error envelopes as any external MCP client hitting /mcp.
 */
export async function callMcpToolForUser(
  user: AuthUser,
  name: string,
  args: Record<string, unknown>
): Promise<McpToolCallOutput> {
  const server = createTwiggyMcpServer(user);
  const client = new Client({
    name: "twiggy-genie-agent",
    version: "1.0.0",
  });

  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);

  try {
    const result = await client.callTool({
      name,
      arguments: args,
    });

    const contentList = Array.isArray(result.content) ? result.content : [];
    const text = contentList
      .filter((c): c is { type: "text"; text: string } => c.type === "text")
      .map((c) => c.text)
      .join("\n");

    let parsed: Record<string, unknown> | null = null;
    try {
      const raw = JSON.parse(text);
      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        parsed = raw as Record<string, unknown>;
      }
    } catch {
      parsed = null;
    }

    return {
      isError: Boolean(result.isError),
      text,
      parsed,
    };
  } finally {
    await Promise.allSettled([client.close(), server.close()]);
  }
}
