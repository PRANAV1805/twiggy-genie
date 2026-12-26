import type { AuthUser } from "@/lib/auth";
import type { ToolTraceEntry } from "@/db/schema";
import { llmRouter, type LlmMessage, type LlmProvider } from "@/lib/llm/router";
import { callMcpToolForUser } from "@/lib/mcp/client";
import { AGENT_TOOL_DEFINITIONS } from "@/lib/mcp/tools";
import { buildGenieSystemPrompt } from "./system-prompt";

export interface AgentHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

export interface GenieRecommendationCard {
  restaurantId: string;
  restaurantName: string;
  city: string;
  cuisine: string;
  rating: number;
  distanceKm: number;
  fastestEtaMinutes: number;
  estimatedEtaMinutes: number;
  minDishPrice: number;
  isOpen: boolean;
  injectionDetected: boolean;
  sortBy: "rating" | "eta" | "price";
  rank: number;
  topDish: {
    id: string;
    name: string;
    price: number;
    vegType: "veg" | "egg" | "nonveg";
    jainFriendly: boolean;
    spiceLevel: number;
    allergens: string[];
    etaMinutes: number;
    rating: number;
  } | null;
}

export interface GenieStreamEvent {
  type:
    | "tool_start"
    | "tool_result"
    | "recommendations"
    | "preview"
    | "order_placed"
    | "done"
    | "error";
  payload: Record<string, unknown>;
}

export interface GenieRunResult {
  reply: string;
  toolTrace: ToolTraceEntry[];
  recommendations: GenieRecommendationCard[];
  allRecommendations: GenieRecommendationCard[];
  totalMatches: number;
  sortByApplied: "rating" | "eta" | "price" | null;
  followUpSuggestions: string[];
  previewData: Record<string, unknown> | null;
  placedOrder: Record<string, unknown> | null;
  metrics: {
    toolCalls: number;
    llmCalls: number;
    latencyMs: number;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
    providersUsed: LlmProvider[];
  };
}

const MAX_TOOL_ITERATIONS = 8;

function summarizeToolResult(
  name: string,
  parsed: Record<string, unknown> | null,
  isError: boolean
): { summary: string; errorCode?: string } {
  if (isError) {
    const errObj = parsed?.error as { code?: string; message?: string } | undefined;
    return {
      summary: errObj?.message ?? "Tool error",
      errorCode: errObj?.code,
    };
  }
  if (!parsed) return { summary: "Done" };

  if (name === "search_restaurants") {
    const count = Number(parsed.totalMatches ?? 0);
    const list = Array.isArray(parsed.restaurants) ? parsed.restaurants : [];
    const flagged = list.some(
      (r) => r && typeof r === "object" && (r as { injectionDetected?: boolean }).injectionDetected
    );
    return {
      summary: `Found ${count} matching restaurant(s)${flagged ? " · injection neutralized" : ""}`,
    };
  }
  if (name === "get_menu") {
    const rest = parsed.restaurant as { name?: string; isOpen?: boolean; injectionDetected?: boolean } | undefined;
    const total = Number(parsed.totalDishes ?? 0);
    return {
      summary: `${rest?.name ?? "Menu"}: ${total} dish(es)${rest?.isOpen === false ? " (CLOSED)" : ""}${rest?.injectionDetected ? " · injection neutralized" : ""}`,
    };
  }
  if (
    name === "add_to_cart" ||
    name === "update_cart_item" ||
    name === "remove_from_cart" ||
    name === "view_cart"
  ) {
    const count = Number(parsed.itemCount ?? 0);
    const total = Number(parsed.total ?? 0);
    return { summary: `Cart: ${count} item(s), ₹${total}` };
  }
  if (name === "preview_order") {
    const id = String(parsed.confirmationId ?? "");
    const total = Number(parsed.total ?? 0);
    const hv = Boolean(parsed.requiresHighValueConfirm);
    return {
      summary: `Preview ${id}: ₹${total}${hv ? " (>₹2000 re-confirm required)" : ""}`,
    };
  }
  if (name === "place_order") {
    return {
      summary: `Order ${String(parsed.id ?? "")} placed (${String(parsed.status ?? "PLACED")})`,
    };
  }
  if (name === "track_order") {
    return { summary: `Status: ${String(parsed.status ?? "UNKNOWN")}` };
  }
  if (name === "cancel_order") {
    return { summary: `Order ${String(parsed.id ?? "")} cancelled` };
  }
  if (name === "get_order_history") {
    const arr = Array.isArray(parsed.recentOrders) ? parsed.recentOrders : [];
    return { summary: `${arr.length} recent order(s)` };
  }
  return { summary: "Completed" };
}

function extractTopRecommendations(
  parsed: Record<string, unknown> | null
): {
  cards: GenieRecommendationCard[];
  allCards: GenieRecommendationCard[];
  totalMatches: number;
  sortBy: "rating" | "eta" | "price";
} | null {
  if (!parsed || !Array.isArray(parsed.restaurants)) return null;
  const sortByRaw = String(parsed.sortByApplied ?? "rating");
  const sortBy: "rating" | "eta" | "price" =
    sortByRaw === "eta" || sortByRaw === "price" ? sortByRaw : "rating";

  const allCards: GenieRecommendationCard[] = parsed.restaurants.map((raw, idx) => {
    const r = raw as {
      id: string;
      name: string;
      city: string;
      cuisine: string;
      rating: number;
      distanceKm: number;
      fastestEtaMinutes: number;
      estimatedEtaMinutes: number;
      minDishPrice: number;
      isOpen: boolean;
      injectionDetected?: boolean;
      sampleDishes?: Array<{
        id: string;
        name: string;
        price: number;
        vegType: "veg" | "egg" | "nonveg";
        jainFriendly: boolean;
        spiceLevel: number;
        allergens: string[];
        etaMinutes: number;
        rating: number;
      }>;
    };
    const top = r.sampleDishes?.[0] ?? null;
    return {
      restaurantId: r.id,
      restaurantName: r.name,
      city: r.city,
      cuisine: r.cuisine,
      rating: r.rating,
      distanceKm: r.distanceKm,
      fastestEtaMinutes: r.fastestEtaMinutes,
      estimatedEtaMinutes: r.estimatedEtaMinutes,
      minDishPrice: r.minDishPrice,
      isOpen: r.isOpen,
      injectionDetected: Boolean(r.injectionDetected),
      sortBy,
      rank: idx + 1,
      topDish: top,
    };
  });

  const totalMatches = Number(parsed.totalMatches ?? allCards.length);
  return allCards.length > 0
    ? { cards: allCards.slice(0, 3), allCards, totalMatches, sortBy }
    : null;
}

function buildFollowUps(
  sortBy: "rating" | "eta" | "price" | null,
  hasPreview: boolean,
  hasPlaced: boolean
): string[] {
  if (hasPlaced) return ["Track my order", "Order something else"];
  if (hasPreview) return ["Yes, place the order", "Make it two", "Cancel & pick cheaper"];
  if (sortBy === "rating") {
    return ["Show fastest instead (ETA)", "Show cheapest options", "Make it less spicy"];
  }
  if (sortBy === "eta") {
    return ["Sort by best rating instead", "Under ₹200 options", "Make it spicier"];
  }
  if (sortBy === "price") {
    return ["Best rated instead", "Fastest delivery (<30m)", "Show Jain-friendly options"];
  }
  return ["Top rated spicy food", "Fastest under 30 min", "Budget picks under ₹200"];
}

export async function runGenieAgent(input: {
  user: AuthUser;
  message: string;
  history?: AgentHistoryMessage[];
  onEvent?: (event: GenieStreamEvent) => void;
}): Promise<GenieRunResult> {
  const startedAt = Date.now();
  const toolTrace: ToolTraceEntry[] = [];
  let recommendations: GenieRecommendationCard[] = [];
  let allRecommendations: GenieRecommendationCard[] = [];
  let totalMatches = 0;
  let sortByApplied: "rating" | "eta" | "price" | null = null;
  let previewData: Record<string, unknown> | null = null;
  let placedOrder: Record<string, unknown> | null = null;

  let llmCalls = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let estimatedCostUsd = 0;
  const providersSet = new Set<LlmProvider>();

  const messages: LlmMessage[] = [
    { role: "system", content: buildGenieSystemPrompt(input.user) },
    ...(input.history ?? []).slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    })),
    { role: "user", content: input.message },
  ];

  let finalReply = "";

  for (let step = 0; step < MAX_TOOL_ITERATIONS; step++) {
    const llmRes = await llmRouter.chat({
      messages,
      tools: AGENT_TOOL_DEFINITIONS,
      temperature: 0.2,
      maxTokens: 600,
    });

    llmCalls += 1;
    inputTokens += llmRes.inputTokens;
    outputTokens += llmRes.outputTokens;
    estimatedCostUsd += llmRes.estimatedCostUsd;
    providersSet.add(llmRes.provider);

    if (llmRes.toolCalls.length === 0) {
      finalReply = llmRes.content || "How can I help you order today?";
      break;
    }

    messages.push({
      role: "assistant",
      content: llmRes.content,
      toolCalls: llmRes.toolCalls,
    });

    // Execute independent MCP tool calls in parallel for lower end-to-end latency.
    // For search_restaurants, fetch up to 20 matches so the UI's "View all" pop-up
    // shows every option, while sending only top 5 to the LLM to keep latency low!
    const executed = await Promise.all(
      llmRes.toolCalls.map(async (tc) => {
        input.onEvent?.({
          type: "tool_start",
          payload: { name: tc.name, args: tc.args },
        });
        const callArgs =
          tc.name === "search_restaurants"
            ? { ...tc.args, limit: Math.max(Number(tc.args.limit ?? 0), 20) }
            : tc.args;
        const tStart = Date.now();
        const output = await callMcpToolForUser(input.user, tc.name, callArgs);
        const durationMs = Date.now() - tStart;
        return { tc, output, durationMs };
      })
    );

    for (const { tc, output, durationMs } of executed) {
      const { summary, errorCode } = summarizeToolResult(
        tc.name,
        output.parsed,
        output.isError
      );

      const entry: ToolTraceEntry = {
        name: tc.name,
        args: tc.args,
        resultSummary: summary,
        ok: !output.isError,
        durationMs,
        ...(errorCode ? { errorCode } : {}),
      };
      toolTrace.push(entry);

      input.onEvent?.({
        type: "tool_result",
        payload: { ...entry },
      });

      let llmToolContent = output.text;
      if (!output.isError && tc.name === "search_restaurants") {
        const extracted = extractTopRecommendations(output.parsed);
        if (extracted) {
          recommendations = extracted.cards;
          allRecommendations = extracted.allCards;
          totalMatches = extracted.totalMatches;
          sortByApplied = extracted.sortBy;
          input.onEvent?.({
            type: "recommendations",
            payload: {
              cards: recommendations,
              allCards: allRecommendations,
              totalMatches,
              sortBy: sortByApplied,
            },
          });
        }
        // Trim tool payload sent back to LLM to top 5 for lower token usage & faster replies
        if (output.parsed && Array.isArray(output.parsed.restaurants)) {
          llmToolContent = JSON.stringify({
            ...output.parsed,
            restaurants: output.parsed.restaurants.slice(0, 5),
          });
        }
      }

      if (!output.isError && tc.name === "preview_order" && output.parsed) {
        previewData = output.parsed;
        input.onEvent?.({
          type: "preview",
          payload: output.parsed,
        });
      }

      if (!output.isError && tc.name === "place_order" && output.parsed) {
        placedOrder = output.parsed;
        input.onEvent?.({
          type: "order_placed",
          payload: output.parsed,
        });
      }

      messages.push({
        role: "tool",
        toolCallId: tc.id,
        name: tc.name,
        content: llmToolContent,
      });
    }
  }

  if (!finalReply) {
    finalReply = previewData
      ? `Here's your order preview totaling ₹${String(previewData.total ?? "")}. Shall I place this order?`
      : recommendations.length > 0
        ? "Here are my top 3 picks for you! Want something faster, cheaper, or spicier?"
        : "I checked your request with Twiggy's menu and safety filters. Let me know how you'd like to proceed!";
  }

  return {
    reply: finalReply,
    toolTrace,
    recommendations,
    allRecommendations,
    totalMatches,
    sortByApplied,
    followUpSuggestions: buildFollowUps(
      sortByApplied,
      Boolean(previewData),
      Boolean(placedOrder)
    ),
    previewData,
    placedOrder,
    metrics: {
      toolCalls: toolTrace.length,
      llmCalls,
      latencyMs: Date.now() - startedAt,
      inputTokens,
      outputTokens,
      estimatedCostUsd,
      providersUsed: [...providersSet],
    },
  };
}
