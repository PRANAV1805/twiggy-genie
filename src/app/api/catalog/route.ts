import { NextResponse } from "next/server";
import { authenticateToken, extractBearerToken, type AuthUser } from "@/lib/auth";
import { searchRestaurants } from "@/lib/commerce";
import { getDefaultCoordsForCity, normalizeCity } from "@/lib/geo";
import { getSessionCookie, handleApiError } from "@/lib/http";
import { normalizeAllergens, normalizeDiet } from "@/lib/guardrails";

function buildGuestUser(cityParam?: string | null): AuthUser {
  const city = normalizeCity(cityParam ?? "Bengaluru");
  const coords = getDefaultCoordsForCity(city);
  return {
    id: "guest",
    email: "guest@twiggy.local",
    name: "Guest",
    address: coords.defaultAddress,
    city,
    lat: coords.lat,
    lng: coords.lng,
    diet: "nonveg",
    allergens: [],
    defaultBudget: 1000,
    isEvalUser: false,
  };
}

/**
 * Public read-only catalog browse endpoint for the Swiggy-style storefront.
 * Strict mutations (/api/cart, /api/orders, /api/chat, /mcp) and /api/restaurants*
 * remain strictly authenticated.
 */
export async function GET(req: Request) {
  try {
    const cookieToken = await getSessionCookie();
    const token = extractBearerToken(req.headers.get("authorization"), cookieToken);
    const authedUser = await authenticateToken(token);

    const { searchParams } = new URL(req.url);
    const requestedCity = searchParams.get("city");
    const effectiveUser: AuthUser = authedUser ?? buildGuestUser(requestedCity);

    const numParam = (k: string) => {
      const v = searchParams.get(k);
      if (!v) return undefined;
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    };

    const dietParam = searchParams.get("diet");
    const applyProfileFilters = searchParams.get("applyProfile") === "true" && authedUser;

    // For storefront browsing, default to showing all open dishes unless the user toggles
    // diet/allergen filtering or is signed in with applyProfile=true
    const browseUser: AuthUser = applyProfileFilters
      ? effectiveUser
      : {
          ...effectiveUser,
          diet: dietParam ? normalizeDiet(dietParam) : "nonveg",
          allergens: searchParams.get("excludeAllergens")
            ? normalizeAllergens(searchParams.get("excludeAllergens")!.split(","))
            : [],
        };

    const result = await searchRestaurants(browseUser, {
      city: requestedCity ?? effectiveUser.city,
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
      limit: numParam("limit") ?? 25,
    });

    return NextResponse.json({
      ...result,
      isAuthenticated: Boolean(authedUser),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
