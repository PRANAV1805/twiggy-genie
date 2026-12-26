import { NextResponse } from "next/server";
import { authenticateToken, extractBearerToken, type AuthUser } from "@/lib/auth";
import { getMenu } from "@/lib/commerce";
import { getDefaultCoordsForCity, normalizeCity } from "@/lib/geo";
import { getSessionCookie, handleApiError } from "@/lib/http";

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
 * Public read-only menu view for the Swiggy-style restaurant modal.
 * If authenticated, marks each dish's safeForUser/blockedReasons against the user's real profile.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const cookieToken = await getSessionCookie();
    const token = extractBearerToken(req.headers.get("authorization"), cookieToken);
    const authedUser = await authenticateToken(token);

    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const effectiveUser = authedUser ?? buildGuestUser(searchParams.get("city"));

    const maxPriceRaw = searchParams.get("maxPrice");
    const maxPrice = maxPriceRaw ? Number(maxPriceRaw) : undefined;

    const menu = await getMenu(effectiveUser, id, {
      safeOnly: searchParams.get("safeOnly") === "true",
      maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
      query: searchParams.get("q") ?? undefined,
    });

    return NextResponse.json({
      ...menu,
      isAuthenticated: Boolean(authedUser),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
