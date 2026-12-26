import { NextResponse } from "next/server";
import { z } from "zod";
import { addToCart, clearCart, updateCartItem, viewCart } from "@/lib/commerce";
import { handleApiError, requireApiUser } from "@/lib/http";

const addSchema = z.object({
  dishId: z.string().min(1),
  quantity: z.number().int().min(1).max(50).optional().default(1),
  replaceCart: z.boolean().optional().default(false),
});

const patchSchema = z.object({
  dishId: z.string().min(1),
  quantity: z.number().int().min(0).max(50),
});

export async function GET(req: Request) {
  try {
    const user = await requireApiUser(req);
    return NextResponse.json(await viewCart(user));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireApiUser(req);
    const body = addSchema.parse(await req.json());
    return NextResponse.json(await addToCart(user, body));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireApiUser(req);
    const body = patchSchema.parse(await req.json());
    return NextResponse.json(await updateCartItem(user, body));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireApiUser(req);
    return NextResponse.json(await clearCart(user));
  } catch (err) {
    return handleApiError(err);
  }
}
