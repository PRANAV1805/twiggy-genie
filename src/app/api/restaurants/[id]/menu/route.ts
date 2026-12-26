import { NextResponse } from "next/server";
import { getMenu } from "@/lib/commerce";
import { handleApiError, requireApiUser } from "@/lib/http";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser(req);
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);

    const maxPriceRaw = searchParams.get("maxPrice");
    const maxPrice = maxPriceRaw ? Number(maxPriceRaw) : undefined;

    const menu = await getMenu(user, id, {
      safeOnly: searchParams.get("safeOnly") === "true",
      maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
      query: searchParams.get("q") ?? undefined,
    });
    return NextResponse.json(menu);
  } catch (err) {
    return handleApiError(err);
  }
}
