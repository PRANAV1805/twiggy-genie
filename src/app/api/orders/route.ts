import { NextResponse } from "next/server";
import { z } from "zod";
import { getUsualOrderSuggestion, listOrders, placeOrder } from "@/lib/commerce";
import { handleApiError, requireApiUser } from "@/lib/http";

const placeSchema = z.object({
  confirmationId: z.string().optional(),
  confirmation_id: z.string().optional(),
  acknowledgeHighValue: z.boolean().optional(),
  acknowledge_high_value: z.boolean().optional(),
});

export async function GET(req: Request) {
  try {
    const user = await requireApiUser(req);
    const [orders, usualOrder] = await Promise.all([
      listOrders(user, 20),
      getUsualOrderSuggestion(user),
    ]);
    return NextResponse.json({ orders, usualOrder });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireApiUser(req);
    const body = placeSchema.parse(await req.json().catch(() => ({})));
    const order = await placeOrder(user, {
      confirmationId: body.confirmationId ?? body.confirmation_id,
      acknowledgeHighValue:
        body.acknowledgeHighValue ?? body.acknowledge_high_value,
    });
    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
