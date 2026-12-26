import { NextResponse } from "next/server";
import { z } from "zod";
import { previewOrder } from "@/lib/commerce";
import { handleApiError, requireApiUser } from "@/lib/http";

const previewSchema = z.object({
  deliveryAddress: z.string().min(3).max(240).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireApiUser(req);
    const raw = await req.json().catch(() => ({}));
    const body = previewSchema.parse(raw);
    return NextResponse.json(await previewOrder(user, body));
  } catch (err) {
    return handleApiError(err);
  }
}
