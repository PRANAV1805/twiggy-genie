import { NextResponse } from "next/server";
import { cancelOrder, trackOrder } from "@/lib/commerce";
import { handleApiError, requireApiUser } from "@/lib/http";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser(req);
    const { id } = await context.params;
    return NextResponse.json({ order: await trackOrder(user, id) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser(req);
    const { id } = await context.params;
    return NextResponse.json({ order: await cancelOrder(user, id) });
  } catch (err) {
    return handleApiError(err);
  }
}
