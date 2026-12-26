import { trackOrder } from "@/lib/commerce";
import { handleApiError, requireApiUser } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * G3: Live order tracking pushed over Server-Sent Events (SSE).
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (err) {
    return handleApiError(err);
  }

  const { id } = await context.params;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      let lastStatus = "";
      let ticks = 0;

      const poll = async (): Promise<boolean> => {
        try {
          const order = await trackOrder(user, id);
          if (order.status !== lastStatus) {
            lastStatus = order.status;
            send("status", order);
          }
          if (order.status === "DELIVERED" || order.status === "CANCELLED") {
            send("done", order);
            return true;
          }
          return false;
        } catch (err) {
          send("error", {
            message: err instanceof Error ? err.message : "Tracking failed",
          });
          return true;
        }
      };

      const doneImmediately = await poll();
      if (doneImmediately) {
        controller.close();
        return;
      }

      const timer = setInterval(async () => {
        ticks += 1;
        const finished = await poll();
        if (finished || ticks >= 40) {
          clearInterval(timer);
          try {
            controller.close();
          } catch {
            // Stream already closed by client
          }
        }
      }, 3000);

      req.signal.addEventListener("abort", () => {
        clearInterval(timer);
        try {
          controller.close();
        } catch {
          // Ignore
        }
      });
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
