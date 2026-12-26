import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { conversations, messages } from "@/db/schema";
import { runGenieAgent } from "@/lib/agent/genie";
import { generateId } from "@/lib/auth";
import { viewCart } from "@/lib/commerce";
import { handleApiError, requireApiUser } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const chatSchema = z.object({
  message: z.string().min(1).max(2000),
  conversationId: z.string().optional(),
});

export async function POST(req: Request) {
  let user;
  let body;
  try {
    user = await requireApiUser(req);
    body = chatSchema.parse(await req.json());
  } catch (err) {
    return handleApiError(err);
  }

  const db = await getDb();
  let conversationId = body.conversationId;

  if (conversationId) {
    const [existing] = await db
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.id, conversationId),
          eq(conversations.userId, user.id)
        )
      )
      .limit(1);
    if (!existing) {
      conversationId = undefined;
    }
  }

  if (!conversationId) {
    conversationId = generateId("cnv");
    await db.insert(conversations).values({
      id: conversationId,
      userId: user.id,
      title: body.message.slice(0, 60),
    });
  }

  const priorRows = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(asc(messages.createdAt));

  await db.insert(messages).values({
    id: generateId("msg"),
    conversationId,
    role: "user",
    content: body.message,
    toolTrace: [],
  });

  const encoder = new TextEncoder();
  const activeConversationId = conversationId;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      send("meta", { conversationId: activeConversationId });

      try {
        const result = await runGenieAgent({
          user,
          message: body.message,
          history: priorRows.map((r) => ({
            role: r.role,
            content: r.content,
          })),
          onEvent: (ev) => {
            send(ev.type, ev.payload);
          },
        });

        await db.insert(messages).values({
          id: generateId("msg"),
          conversationId: activeConversationId,
          role: "assistant",
          content: result.reply,
          toolTrace: result.toolTrace,
          previewData: result.previewData,
          orderId: result.placedOrder ? String(result.placedOrder.id ?? "") : null,
        });

        await db
          .update(conversations)
          .set({ updatedAt: new Date() })
          .where(eq(conversations.id, activeConversationId));

        const cart = await viewCart(user);

        send("done", {
          conversationId: activeConversationId,
          reply: result.reply,
          toolTrace: result.toolTrace,
          recommendations: result.recommendations,
          allRecommendations: result.allRecommendations,
          totalMatches: result.totalMatches,
          sortByApplied: result.sortByApplied,
          followUpSuggestions: result.followUpSuggestions,
          previewData: result.previewData,
          placedOrder: result.placedOrder,
          cart,
          metrics: result.metrics,
        });
      } catch (err) {
        send("error", {
          message: err instanceof Error ? err.message : "Agent error occurred.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
