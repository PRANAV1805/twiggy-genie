import { NextResponse } from "next/server";
import { searchRestaurants } from "@/lib/commerce";
import { handleApiError, requireApiUser } from "@/lib/http";

export async function GET(req: Request) {
  try {
    const user = await requireApiUser(req);
    const { searchParams } = new URL(req.url);

    const numParam = (k: string) => {
      const v = searchParams.get(k);
      if (!v) return undefined;
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    };

    const result = await searchRestaurants(user, {
      city: searchParams.get("city") ?? undefined,
      cuisine: searchParams.get("cuisine") ?? undefined,
      query: searchParams.get("q") ?? searchParams.get("query") ?? undefined,
      vegOnly: searchParams.get("veg") === "true",
      jainOnly: searchParams.get("jain") === "true",
      maxPrice: numParam("maxPrice"),
      minRating: numParam("minRating"),
      maxEtaMinutes: numParam("maxEta"),
      minSpiceLevel: numParam("minSpice"),
      maxSpiceLevel: numParam("maxSpice"),
      excludeAllergens: searchParams.get("excludeAllergens")
        ? searchParams
            .get("excludeAllergens")!
            .split(",")
            .map((a) => a.trim())
            .filter(Boolean)
        : undefined,
      includeClosed: searchParams.get("includeClosed") === "true",
      limit: numParam("limit"),
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
