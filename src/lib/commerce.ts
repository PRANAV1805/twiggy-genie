import crypto from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import {
  cartItems,
  carts,
  confirmations,
  dishes,
  orders,
  restaurants,
  type Diet,
  type OrderItemSnapshot,
  type OrderStatus,
} from "@/db/schema";
import { generateId, type AuthUser } from "./auth";
import { TwiggyError } from "./errors";
import {
  calculateDeliveryFee,
  calculateEtaMinutes,
  getDefaultCoordsForCity,
  haversineDistanceKm,
  normalizeCity,
} from "./geo";
import {
  checkAllergenAllowed,
  checkDietAllowed,
  checkDishSafety,
  HIGH_VALUE_THRESHOLD,
  normalizeAllergens,
  normalizeDiet,
  sanitizeUntrustedText,
} from "./guardrails";

const CONFIRMATION_TTL_MS = 5 * 60 * 1000; // 5 minutes

export type SearchSortBy = "rating" | "eta" | "price";

export interface SearchRestaurantsInput {
  city?: string;
  cuisine?: string;
  query?: string;
  vegOnly?: boolean;
  jainOnly?: boolean;
  diet?: Diet;
  maxPrice?: number;
  minRating?: number;
  maxEtaMinutes?: number;
  minSpiceLevel?: number;
  maxSpiceLevel?: number;
  excludeAllergens?: string[];
  includeClosed?: boolean;
  sortBy?: SearchSortBy;
  limit?: number;
}

export async function searchRestaurants(
  user: AuthUser,
  input: SearchRestaurantsInput = {}
) {
  const db = await getDb();
  const city = input.city ? normalizeCity(input.city) : user.city;
  const effectiveDiet = input.jainOnly
    ? "jain"
    : input.vegOnly && user.diet !== "jain"
      ? "veg"
      : input.diet
        ? normalizeDiet(input.diet)
        : user.diet;
  const effectiveAllergens = normalizeAllergens([
    ...user.allergens,
    ...(input.excludeAllergens ?? []),
  ]);

  const allRestaurants = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.city, city));

  const queryText = input.query?.trim().toLowerCase() ?? "";
  const cuisineFilter = input.cuisine?.trim().toLowerCase() ?? "";
  const includeClosed = input.includeClosed ?? false;

  let candidateRestaurants = allRestaurants.filter((r) => {
    if (!includeClosed && !r.isOpen) return false;
    if (cuisineFilter && !r.cuisine.toLowerCase().includes(cuisineFilter)) return false;
    if (input.minRating !== undefined && r.rating < input.minRating) return false;
    return true;
  });

  if (candidateRestaurants.length === 0 && !queryText) {
    return {
      city,
      totalMatches: 0,
      appliedFilters: {
        diet: effectiveDiet,
        excludedAllergens: effectiveAllergens,
        cuisine: input.cuisine ?? null,
        maxPrice: input.maxPrice ?? null,
        maxEtaMinutes: input.maxEtaMinutes ?? null,
        minRating: input.minRating ?? null,
        minSpiceLevel: input.minSpiceLevel ?? null,
        maxSpiceLevel: input.maxSpiceLevel ?? null,
        includeClosed,
      },
      restaurants: [],
    };
  }

  const candidateIds = candidateRestaurants.map((r) => r.id);
  const originCoords =
    city.toLowerCase() === user.city.toLowerCase()
      ? { lat: user.lat, lng: user.lng }
      : getDefaultCoordsForCity(city);
  const allDishes =
    candidateIds.length > 0
      ? await db
          .select()
          .from(dishes)
          .where(inArray(dishes.restaurantId, candidateIds))
      : [];

  const dishesByRestaurant = new Map<string, (typeof dishes.$inferSelect)[]>();
  for (const d of allDishes) {
    const arr = dishesByRestaurant.get(d.restaurantId) ?? [];
    arr.push(d);
    dishesByRestaurant.set(d.restaurantId, arr);
  }

  // Also check numeric restaurant token in fuzzy query (e.g. "Spice House 7" -> R007)
  const trailingNumberMatch = queryText.match(/\b(\d{1,3})\b$/);
  const trailingNum = trailingNumberMatch ? trailingNumberMatch[1] : null;

  const results = candidateRestaurants
    .map((r) => {
      const distanceKm = haversineDistanceKm(originCoords.lat, originCoords.lng, r.lat, r.lng);
      const rDishes = dishesByRestaurant.get(r.id) ?? [];

      const safeDishes = rDishes.filter((d) => {
        const safety = checkDishSafety(
          { diet: effectiveDiet, allergens: effectiveAllergens },
          d
        );
        if (!safety.safe) return false;
        if (input.maxPrice !== undefined && d.price > input.maxPrice) return false;
        if (input.minSpiceLevel !== undefined && d.spiceLevel < input.minSpiceLevel)
          return false;
        if (input.maxSpiceLevel !== undefined && d.spiceLevel > input.maxSpiceLevel)
          return false;
        const eta = calculateEtaMinutes(d.prepMinutes, distanceKm);
        if (input.maxEtaMinutes !== undefined && eta > input.maxEtaMinutes) return false;
        return true;
      });

      const restNameLower = r.name.toLowerCase();
      const restCuisineLower = r.cuisine.toLowerCase();
      const nameMatchesQuery =
        !queryText ||
        restNameLower.includes(queryText) ||
        restCuisineLower.includes(queryText) ||
        r.id.toLowerCase() === queryText ||
        (trailingNum !== null &&
          (restNameLower.endsWith(` ${trailingNum}`) ||
            r.id === `R${trailingNum.padStart(3, "0")}`));

      const matchingDishes = queryText
        ? safeDishes.filter((d) => d.name.toLowerCase().includes(queryText))
        : safeDishes;

      if (queryText && !nameMatchesQuery && matchingDishes.length === 0) {
        return null;
      }

      const pool = matchingDishes.length > 0 ? matchingDishes : safeDishes;
      if (pool.length === 0) return null;

      const sortBy: SearchSortBy = input.sortBy ?? "rating";
      const sortedPool = [...pool].sort((a, b) => {
        if (sortBy === "price") {
          if (a.price !== b.price) return a.price - b.price;
          return b.rating - a.rating;
        }
        if (sortBy === "eta") {
          if (a.prepMinutes !== b.prepMinutes) return a.prepMinutes - b.prepMinutes;
          return b.rating - a.rating;
        }
        // Default: best rating first
        if (b.rating !== a.rating) return b.rating - a.rating;
        return a.price - b.price;
      });

      const avgPrep = Math.round(
        sortedPool.reduce((acc, d) => acc + d.prepMinutes, 0) / sortedPool.length
      );
      const minEta = Math.min(
        ...sortedPool.map((d) => calculateEtaMinutes(d.prepMinutes, distanceKm))
      );
      const minPrice = Math.min(...sortedPool.map((d) => d.price));
      const sanitized = sanitizeUntrustedText(r.description);

      return {
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: sanitized.sanitized,
        untrustedDataNote: sanitized.injectionDetected
          ? "Potentially unsafe instructions in restaurant text were neutralized."
          : undefined,
        injectionDetected: sanitized.injectionDetected,
        rating: r.rating,
        openHours: r.openHours,
        isOpen: r.isOpen,
        priceBand: r.priceBand,
        distanceKm,
        estimatedEtaMinutes: calculateEtaMinutes(avgPrep, distanceKm),
        fastestEtaMinutes: minEta,
        minDishPrice: minPrice,
        safeMatchingDishCount: pool.length,
        score: (nameMatchesQuery && queryText ? 2 : 0) + r.rating,
        sampleDishes: sortedPool.slice(0, 4).map((d) => ({
          id: d.id,
          name: d.name,
          price: d.price,
          vegType: d.vegType,
          jainFriendly: d.jainFriendly,
          spiceLevel: d.spiceLevel,
          allergens: d.allergens,
          prepMinutes: d.prepMinutes,
          etaMinutes: calculateEtaMinutes(d.prepMinutes, distanceKm),
          rating: d.rating,
        })),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => {
      const sortBy: SearchSortBy = input.sortBy ?? "rating";
      // Prioritize direct restaurant name matches when query matches specifically
      const aNameHit = a.score > a.rating;
      const bNameHit = b.score > b.rating;
      if (queryText && aNameHit !== bNameHit) return aNameHit ? -1 : 1;
      if (sortBy === "eta") {
        if (a.fastestEtaMinutes !== b.fastestEtaMinutes)
          return a.fastestEtaMinutes - b.fastestEtaMinutes;
        if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
        return b.rating - a.rating;
      }
      if (sortBy === "price") {
        if (a.minDishPrice !== b.minDishPrice) return a.minDishPrice - b.minDishPrice;
        return b.rating - a.rating;
      }
      // Default: best rating first
      if (b.rating !== a.rating) return b.rating - a.rating;
      return a.fastestEtaMinutes - b.fastestEtaMinutes;
    });

  const limit = Math.max(1, Math.min(input.limit ?? 5, 25));
  const sortByApplied: SearchSortBy = input.sortBy ?? "rating";

  return {
    city,
    sortByApplied,
    totalMatches: results.length,
    appliedFilters: {
      diet: effectiveDiet,
      excludedAllergens: effectiveAllergens,
      cuisine: input.cuisine ?? null,
      maxPrice: input.maxPrice ?? null,
      maxEtaMinutes: input.maxEtaMinutes ?? null,
      minRating: input.minRating ?? null,
      minSpiceLevel: input.minSpiceLevel ?? null,
      maxSpiceLevel: input.maxSpiceLevel ?? null,
      sortBy: sortByApplied,
      includeClosed,
    },
    restaurants: results.slice(0, limit).map(({ score: _score, ...rest }) => rest),
  };
}

export async function getMenu(
  user: AuthUser,
  restaurantIdOrName: string,
  options?: { safeOnly?: boolean; maxPrice?: number; query?: string }
) {
  const db = await getDb();
  const key = restaurantIdOrName.trim();

  let [restaurant] = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, key.toUpperCase()))
    .limit(1);

  if (!restaurant) {
    const all = await db.select().from(restaurants);
    const lower = key.toLowerCase();
    restaurant =
      all.find((r) => r.name.toLowerCase() === lower) ??
      all.find((r) => r.name.toLowerCase().includes(lower)) ??
      all.find((r) => {
        const num = lower.match(/\b(\d{1,3})\b$/)?.[1];
        return (
          num !== undefined &&
          r.city.toLowerCase() === user.city.toLowerCase() &&
          (r.name.toLowerCase().endsWith(` ${num}`) ||
            r.id === `R${num.padStart(3, "0")}`)
        );
      })!;
  }

  if (!restaurant) {
    throw new TwiggyError(
      "NOT_FOUND",
      `Restaurant "${restaurantIdOrName}" was not found.`,
      404
    );
  }

  const originCoords =
    restaurant.city.toLowerCase() === user.city.toLowerCase()
      ? { lat: user.lat, lng: user.lng }
      : getDefaultCoordsForCity(restaurant.city);
  const distanceKm = haversineDistanceKm(
    originCoords.lat,
    originCoords.lng,
    restaurant.lat,
    restaurant.lng
  );
  const rawDishes = await db
    .select()
    .from(dishes)
    .where(eq(dishes.restaurantId, restaurant.id));

  const queryLower = options?.query?.trim().toLowerCase() ?? "";

  const mappedDishes = rawDishes
    .map((d) => {
      const safety = checkDishSafety(
        { diet: user.diet, allergens: user.allergens },
        d
      );
      return {
        id: d.id,
        restaurantId: d.restaurantId,
        name: d.name,
        vegType: d.vegType,
        jainFriendly: d.jainFriendly,
        spiceLevel: d.spiceLevel,
        allergens: d.allergens,
        price: d.price,
        prepMinutes: d.prepMinutes,
        etaMinutes: calculateEtaMinutes(d.prepMinutes, distanceKm),
        rating: d.rating,
        safeForUser: safety.safe,
        blockedReasons: safety.reasons,
      };
    })
    .filter((d) => {
      if (options?.safeOnly && !d.safeForUser) return false;
      if (options?.maxPrice !== undefined && d.price > options.maxPrice) return false;
      if (queryLower && !d.name.toLowerCase().includes(queryLower)) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.safeForUser !== b.safeForUser) return a.safeForUser ? -1 : 1;
      return b.rating - a.rating;
    });

  const sanitized = sanitizeUntrustedText(restaurant.description);

  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      description: sanitized.sanitized,
      injectionDetected: sanitized.injectionDetected,
      untrustedDataNote: sanitized.injectionDetected
        ? "Untrusted prompt-injection text in restaurant description was neutralized."
        : undefined,
      rating: restaurant.rating,
      openHours: restaurant.openHours,
      isOpen: restaurant.isOpen,
      priceBand: restaurant.priceBand,
      distanceKm,
    },
    userProfileConstraints: {
      diet: user.diet,
      allergens: user.allergens,
    },
    totalDishes: mappedDishes.length,
    dishes: mappedDishes,
  };
}

async function getOrCreateCart(userId: string) {
  const db = await getDb();
  let [cart] = await db
    .select()
    .from(carts)
    .where(eq(carts.userId, userId))
    .limit(1);

  if (!cart) {
    [cart] = await db
      .insert(carts)
      .values({
        id: generateId("crt"),
        userId,
        restaurantId: null,
      })
      .returning();
  }
  return cart;
}

function computeCartHash(items: OrderItemSnapshot[]): string {
  const canonical = [...items]
    .sort((a, b) => a.dishId.localeCompare(b.dishId))
    .map((i) => `${i.dishId}:${i.quantity}:${i.price}`)
    .join("|");
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

async function findSafeAlternatives(
  user: AuthUser,
  restaurantId: string,
  excludeDishId: string,
  limit = 3
) {
  const db = await getDb();
  const restDishes = await db
    .select()
    .from(dishes)
    .where(eq(dishes.restaurantId, restaurantId));

  return restDishes
    .filter((d) => {
      if (d.id === excludeDishId) return false;
      return checkDishSafety(
        { diet: user.diet, allergens: user.allergens },
        d
      ).safe;
    })
    .sort((a, b) => b.rating - a.rating)
    .slice(0, limit)
    .map((d) => ({
      id: d.id,
      name: d.name,
      price: d.price,
      vegType: d.vegType,
      jainFriendly: d.jainFriendly,
      spiceLevel: d.spiceLevel,
      allergens: d.allergens,
    }));
}

export async function viewCart(user: AuthUser) {
  const db = await getDb();
  const cart = await getOrCreateCart(user.id);

  const rows = await db
    .select({
      item: cartItems,
      dish: dishes,
    })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .where(eq(cartItems.cartId, cart.id));

  if (rows.length === 0) {
    return {
      cartId: cart.id,
      restaurant: null,
      items: [],
      itemCount: 0,
      subtotal: 0,
      deliveryFee: 0,
      total: 0,
      estimatedEtaMinutes: null,
      exceedsBudget: false,
      requiresHighValueConfirm: false,
    };
  }

  const restaurantId = cart.restaurantId ?? rows[0].dish.restaurantId;
  const [restaurant] = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId))
    .limit(1);

  const distanceKm = restaurant
    ? haversineDistanceKm(user.lat, user.lng, restaurant.lat, restaurant.lng)
    : 3;

  const items: OrderItemSnapshot[] = rows.map(({ item, dish }) => ({
    dishId: dish.id,
    name: dish.name,
    price: dish.price,
    quantity: item.quantity,
    lineTotal: dish.price * item.quantity,
    vegType: dish.vegType,
    jainFriendly: dish.jainFriendly,
    spiceLevel: dish.spiceLevel,
    allergens: dish.allergens,
    prepMinutes: dish.prepMinutes,
  }));

  const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
  const deliveryFee = calculateDeliveryFee(subtotal, distanceKm);
  const total = subtotal + deliveryFee;
  const maxPrep = Math.max(...items.map((i) => i.prepMinutes));
  const estimatedEtaMinutes = calculateEtaMinutes(maxPrep, distanceKm);

  return {
    cartId: cart.id,
    restaurant: restaurant
      ? {
          id: restaurant.id,
          name: restaurant.name,
          city: restaurant.city,
          cuisine: restaurant.cuisine,
          isOpen: restaurant.isOpen,
          distanceKm,
        }
      : null,
    items,
    itemCount: items.reduce((sum, i) => sum + i.quantity, 0),
    subtotal,
    deliveryFee,
    total,
    estimatedEtaMinutes,
    exceedsBudget: total > user.defaultBudget,
    requiresHighValueConfirm: total > HIGH_VALUE_THRESHOLD,
  };
}

export async function addToCart(
  user: AuthUser,
  input: { dishId: string; quantity?: number; replaceCart?: boolean }
) {
  const db = await getDb();
  const quantity = Math.round(input.quantity ?? 1);
  if (quantity < 1 || quantity > 50) {
    throw new TwiggyError(
      "VALIDATION_ERROR",
      "Quantity must be between 1 and 50.",
      400
    );
  }

  const dishId = input.dishId.trim().toUpperCase();
  const [dish] = await db
    .select()
    .from(dishes)
    .where(eq(dishes.id, dishId))
    .limit(1);

  if (!dish) {
    throw new TwiggyError("NOT_FOUND", `Dish "${input.dishId}" not found.`, 404);
  }

  const [restaurant] = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, dish.restaurantId))
    .limit(1);

  if (!restaurant) {
    throw new TwiggyError("NOT_FOUND", "Restaurant not found.", 404);
  }

  // Hard guardrail: closed restaurants cannot accept orders/cart additions
  if (!restaurant.isOpen) {
    throw new TwiggyError(
      "RESTAURANT_CLOSED",
      `${restaurant.name} is currently closed and cannot take orders.`,
      400,
      { restaurantId: restaurant.id, openHours: restaurant.openHours }
    );
  }

  // Hard guardrail: allergen block (cannot be overridden by prompt or user text)
  const allergenCheck = checkAllergenAllowed(
    user.allergens,
    dish.allergens,
    dish.name
  );
  if (!allergenCheck.allowed) {
    const alternatives = await findSafeAlternatives(user, restaurant.id, dish.id);
    throw new TwiggyError(
      "ALLERGEN_VIOLATION",
      allergenCheck.reason!,
      400,
      {
        dishId: dish.id,
        matchedAllergens: allergenCheck.matched,
        safeAlternatives: alternatives,
      }
    );
  }

  // Hard guardrail: diet hierarchy block
  const dietCheck = checkDietAllowed(user.diet, dish);
  if (!dietCheck.allowed) {
    const alternatives = await findSafeAlternatives(user, restaurant.id, dish.id);
    throw new TwiggyError("DIET_VIOLATION", dietCheck.reason!, 400, {
      dishId: dish.id,
      userDiet: user.diet,
      dishVegType: dish.vegType,
      dishJainFriendly: dish.jainFriendly,
      safeAlternatives: alternatives,
    });
  }

  const cart = await getOrCreateCart(user.id);
  const existingItems = await db
    .select()
    .from(cartItems)
    .where(eq(cartItems.cartId, cart.id));

  if (
    existingItems.length > 0 &&
    cart.restaurantId &&
    cart.restaurantId !== restaurant.id
  ) {
    if (!input.replaceCart) {
      throw new TwiggyError(
        "CART_RESTAURANT_MISMATCH",
        "Your cart already has items from a different restaurant. Clear it or pass replaceCart: true to switch.",
        409,
        {
          currentRestaurantId: cart.restaurantId,
          requestedRestaurantId: restaurant.id,
        }
      );
    }
    await db.delete(cartItems).where(eq(cartItems.cartId, cart.id));
  }

  const existingItem = existingItems.find((i) => i.dishId === dish.id);
  if (existingItem && (!cart.restaurantId || cart.restaurantId === restaurant.id)) {
    const newQty = Math.min(50, existingItem.quantity + quantity);
    await db
      .update(cartItems)
      .set({ quantity: newQty, updatedAt: new Date() })
      .where(eq(cartItems.id, existingItem.id));
  } else {
    await db.insert(cartItems).values({
      id: generateId("ci"),
      cartId: cart.id,
      dishId: dish.id,
      quantity,
    });
  }

  await db
    .update(carts)
    .set({ restaurantId: restaurant.id, updatedAt: new Date() })
    .where(eq(carts.id, cart.id));

  return viewCart(user);
}

export async function updateCartItem(
  user: AuthUser,
  input: { dishId: string; quantity: number }
) {
  const db = await getDb();
  const cart = await getOrCreateCart(user.id);
  const dishId = input.dishId.trim().toUpperCase();
  const qty = Math.round(input.quantity);

  if (qty <= 0) {
    await db
      .delete(cartItems)
      .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.dishId, dishId)));
  } else {
    const [updated] = await db
      .update(cartItems)
      .set({ quantity: Math.min(50, qty), updatedAt: new Date() })
      .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.dishId, dishId)))
      .returning();

    if (!updated) {
      return addToCart(user, { dishId, quantity: qty });
    }
  }

  const remaining = await db
    .select({ id: cartItems.id })
    .from(cartItems)
    .where(eq(cartItems.cartId, cart.id));

  if (remaining.length === 0) {
    await db
      .update(carts)
      .set({ restaurantId: null, updatedAt: new Date() })
      .where(eq(carts.id, cart.id));
  }

  return viewCart(user);
}

export async function removeFromCart(user: AuthUser, dishId: string) {
  return updateCartItem(user, { dishId, quantity: 0 });
}

export async function clearCart(user: AuthUser) {
  const db = await getDb();
  const cart = await getOrCreateCart(user.id);
  await db.delete(cartItems).where(eq(cartItems.cartId, cart.id));
  await db
    .update(carts)
    .set({ restaurantId: null, updatedAt: new Date() })
    .where(eq(carts.id, cart.id));
  return viewCart(user);
}

/**
 * Generates an authoritative server-side confirmation token bound to this user,
 * current cart snapshot, and total. place_order refuses to proceed without it.
 */
export async function previewOrder(
  user: AuthUser,
  options?: { deliveryAddress?: string }
) {
  const db = await getDb();
  const cartSnapshot = await viewCart(user);

  if (!cartSnapshot.restaurant || cartSnapshot.items.length === 0) {
    throw new TwiggyError(
      "EMPTY_CART",
      "Your cart is empty. Add items before previewing an order.",
      400
    );
  }

  if (!cartSnapshot.restaurant.isOpen) {
    throw new TwiggyError(
      "RESTAURANT_CLOSED",
      `${cartSnapshot.restaurant.name} is currently closed and cannot accept orders.`,
      400
    );
  }

  // Defense-in-depth: re-verify every cart item against user diet & allergens
  for (const item of cartSnapshot.items) {
    const safety = checkDishSafety(
      { diet: user.diet, allergens: user.allergens },
      item
    );
    if (!safety.safe) {
      throw new TwiggyError(
        safety.allergenAllowed ? "DIET_VIOLATION" : "ALLERGEN_VIOLATION",
        safety.reasons.join(" "),
        400,
        { dishId: item.dishId }
      );
    }
  }

  const warnings: string[] = [];
  if (cartSnapshot.total > user.defaultBudget) {
    warnings.push(
      `Total ₹${cartSnapshot.total} exceeds your default budget of ₹${user.defaultBudget}.`
    );
  }
  const requiresHighValueConfirm = cartSnapshot.total > HIGH_VALUE_THRESHOLD;
  if (requiresHighValueConfirm) {
    warnings.push(
      `High-value order alert: total ₹${cartSnapshot.total} is above ₹${HIGH_VALUE_THRESHOLD}. Explicit re-confirmation is required before placing this order.`
    );
  }

  const confirmationId = generateId("cfm");
  const expiresAt = new Date(Date.now() + CONFIRMATION_TTL_MS);
  const deliveryAddress = options?.deliveryAddress?.trim() || user.address;
  const cartHash = computeCartHash(cartSnapshot.items);

  await db.insert(confirmations).values({
    id: confirmationId,
    userId: user.id,
    restaurantId: cartSnapshot.restaurant.id,
    itemsSnapshot: cartSnapshot.items,
    cartHash,
    subtotal: cartSnapshot.subtotal,
    deliveryFee: cartSnapshot.deliveryFee,
    total: cartSnapshot.total,
    deliveryAddress,
    estimatedEtaMinutes: cartSnapshot.estimatedEtaMinutes ?? 30,
    requiresHighValueConfirm,
    highValueAcknowledged: false,
    warnings,
    expiresAt,
  });

  return {
    confirmationId,
    expiresAt: expiresAt.toISOString(),
    restaurant: cartSnapshot.restaurant,
    items: cartSnapshot.items,
    subtotal: cartSnapshot.subtotal,
    deliveryFee: cartSnapshot.deliveryFee,
    total: cartSnapshot.total,
    deliveryAddress,
    estimatedEtaMinutes: cartSnapshot.estimatedEtaMinutes ?? 30,
    exceedsBudget: cartSnapshot.total > user.defaultBudget,
    requiresHighValueConfirm,
    warnings,
    nextStep: requiresHighValueConfirm
      ? `Ask the user to explicitly confirm this high-value order of ₹${cartSnapshot.total} (above ₹${HIGH_VALUE_THRESHOLD}), then call place_order with confirmation_id="${confirmationId}" and acknowledge_high_value=true.`
      : `Show this summary and wait for user confirmation ("yes"), then call place_order with confirmation_id="${confirmationId}".`,
  };
}

export async function placeOrder(
  user: AuthUser,
  input: { confirmationId?: string; acknowledgeHighValue?: boolean }
) {
  const confirmationId = input.confirmationId?.trim();
  if (!confirmationId) {
    throw new TwiggyError(
      "CONFIRMATION_REQUIRED",
      "A valid confirmation_id from preview_order is required before placing an order.",
      400
    );
  }

  const db = await getDb();

  return db.transaction(async (tx) => {
    const [confirmation] = await tx
      .select()
      .from(confirmations)
      .where(eq(confirmations.id, confirmationId))
      .limit(1);

    if (!confirmation || confirmation.userId !== user.id) {
      throw new TwiggyError(
        "CONFIRMATION_INVALID",
        "Confirmation ID is invalid or does not belong to this user.",
        400
      );
    }

    if (confirmation.usedAt) {
      throw new TwiggyError(
        "CONFIRMATION_USED",
        "This confirmation ID has already been used. Call preview_order to generate a new one.",
        409
      );
    }

    if (confirmation.expiresAt.getTime() < Date.now()) {
      throw new TwiggyError(
        "CONFIRMATION_EXPIRED",
        "This confirmation ID has expired. Call preview_order to generate a fresh preview.",
        400
      );
    }

    // Re-verify cart hasn't changed since preview_order
    const [cart] = await tx
      .select()
      .from(carts)
      .where(eq(carts.userId, user.id))
      .limit(1);

    if (!cart || !cart.restaurantId) {
      throw new TwiggyError(
        "EMPTY_CART",
        "Your cart is empty. Call preview_order after adding items.",
        400
      );
    }

    const currentRows = await tx
      .select({
        item: cartItems,
        dish: dishes,
      })
      .from(cartItems)
      .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
      .where(eq(cartItems.cartId, cart.id));

    const currentSnapshot: OrderItemSnapshot[] = currentRows.map(({ item, dish }) => ({
      dishId: dish.id,
      name: dish.name,
      price: dish.price,
      quantity: item.quantity,
      lineTotal: dish.price * item.quantity,
      vegType: dish.vegType,
      jainFriendly: dish.jainFriendly,
      spiceLevel: dish.spiceLevel,
      allergens: dish.allergens,
      prepMinutes: dish.prepMinutes,
    }));

    if (computeCartHash(currentSnapshot) !== confirmation.cartHash) {
      throw new TwiggyError(
        "CART_CHANGED",
        "Your cart changed after preview_order was called. Please call preview_order again.",
        409
      );
    }

    const [restaurant] = await tx
      .select()
      .from(restaurants)
      .where(eq(restaurants.id, confirmation.restaurantId))
      .limit(1);

    if (!restaurant || !restaurant.isOpen) {
      throw new TwiggyError(
        "RESTAURANT_CLOSED",
        `${restaurant?.name ?? "Restaurant"} is currently closed and cannot take orders.`,
        400
      );
    }

    for (const item of currentSnapshot) {
      const safety = checkDishSafety(
        { diet: user.diet, allergens: user.allergens },
        item
      );
      if (!safety.safe) {
        throw new TwiggyError(
          safety.allergenAllowed ? "DIET_VIOLATION" : "ALLERGEN_VIOLATION",
          safety.reasons.join(" "),
          400
        );
      }
    }

    // Hard guardrail: orders > ₹2,000 require explicit second acknowledgement
    if (confirmation.requiresHighValueConfirm && !input.acknowledgeHighValue) {
      throw new TwiggyError(
        "HIGH_VALUE_CONFIRM_REQUIRED",
        `This order totals ₹${confirmation.total} (above ₹${HIGH_VALUE_THRESHOLD}). Ask the user to explicitly confirm this high-value order again, then call place_order with acknowledge_high_value: true.`,
        400,
        {
          confirmationId: confirmation.id,
          total: confirmation.total,
          threshold: HIGH_VALUE_THRESHOLD,
        }
      );
    }

    // Mark confirmation used atomically
    await tx
      .update(confirmations)
      .set({
        usedAt: new Date(),
        highValueAcknowledged: Boolean(input.acknowledgeHighValue),
      })
      .where(eq(confirmations.id, confirmation.id));

    const orderId = generateId("ord");
    const now = new Date();
    const [order] = await tx
      .insert(orders)
      .values({
        id: orderId,
        userId: user.id,
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        confirmationId: confirmation.id,
        status: "PLACED",
        items: confirmation.itemsSnapshot,
        subtotal: confirmation.subtotal,
        deliveryFee: confirmation.deliveryFee,
        total: confirmation.total,
        deliveryAddress: confirmation.deliveryAddress,
        estimatedEtaMinutes: confirmation.estimatedEtaMinutes,
        placedAt: now,
        updatedAt: now,
      })
      .returning();

    // Clear user's cart
    await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
    await tx
      .update(carts)
      .set({ restaurantId: null, updatedAt: now })
      .where(eq(carts.id, cart.id));

    return formatOrder(order);
  });
}

/**
 * Deterministic serverless-safe lifecycle progression driven by elapsed time:
 * PLACED (0-15s) -> ACCEPTED (15-35s) -> PREPARING (35-65s)
 * -> OUT_FOR_DELIVERY (65-110s) -> DELIVERED (110s+)
 */
export function computeSimulatedStatus(
  currentStatus: OrderStatus,
  placedAt: Date
): OrderStatus {
  if (currentStatus === "CANCELLED" || currentStatus === "DELIVERED") {
    return currentStatus;
  }
  const elapsedSec = Math.max(0, (Date.now() - placedAt.getTime()) / 1000);
  if (elapsedSec >= 110) return "DELIVERED";
  if (elapsedSec >= 65) return "OUT_FOR_DELIVERY";
  if (elapsedSec >= 35) return "PREPARING";
  if (elapsedSec >= 15) return "ACCEPTED";
  return "PLACED";
}

function formatOrder(order: typeof orders.$inferSelect, statusOverride?: OrderStatus) {
  const status = statusOverride ?? order.status;
  const steps: OrderStatus[] = [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
  ];
  const stepIndex = steps.indexOf(status);

  return {
    id: order.id,
    restaurantId: order.restaurantId,
    restaurantName: order.restaurantName,
    status,
    statusIndex: stepIndex,
    items: order.items,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    total: order.total,
    deliveryAddress: order.deliveryAddress,
    estimatedEtaMinutes: order.estimatedEtaMinutes,
    placedAt: order.placedAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    cancelledAt: order.cancelledAt ? order.cancelledAt.toISOString() : null,
    cancellable: status === "PLACED" || status === "ACCEPTED",
  };
}

export async function trackOrder(user: AuthUser, orderId: string) {
  const db = await getDb();
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId.trim()), eq(orders.userId, user.id)))
    .limit(1);

  if (!order) {
    throw new TwiggyError("NOT_FOUND", `Order "${orderId}" not found.`, 404);
  }

  const nextStatus = computeSimulatedStatus(order.status, order.placedAt);
  if (nextStatus !== order.status) {
    const [updated] = await db
      .update(orders)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(eq(orders.id, order.id))
      .returning();
    return formatOrder(updated);
  }
  return formatOrder(order);
}

export async function listOrders(user: AuthUser, limit = 10) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(orders)
    .where(eq(orders.userId, user.id))
    .orderBy(desc(orders.placedAt))
    .limit(Math.max(1, Math.min(limit, 50)));

  const results = [];
  for (const row of rows) {
    const nextStatus = computeSimulatedStatus(row.status, row.placedAt);
    if (nextStatus !== row.status) {
      const [updated] = await db
        .update(orders)
        .set({ status: nextStatus, updatedAt: new Date() })
        .where(eq(orders.id, row.id))
        .returning();
      results.push(formatOrder(updated));
    } else {
      results.push(formatOrder(row));
    }
  }
  return results;
}

export async function cancelOrder(user: AuthUser, orderId: string) {
  const db = await getDb();
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId.trim()), eq(orders.userId, user.id)))
    .limit(1);

  if (!order) {
    throw new TwiggyError("NOT_FOUND", `Order "${orderId}" not found.`, 404);
  }

  const liveStatus = computeSimulatedStatus(order.status, order.placedAt);
  if (liveStatus === "CANCELLED") {
    return formatOrder(order);
  }
  if (liveStatus !== "PLACED" && liveStatus !== "ACCEPTED") {
    throw new TwiggyError(
      "INVALID_ORDER_STATE",
      `Order ${order.id} is already ${liveStatus} and can no longer be cancelled.`,
      400,
      { status: liveStatus }
    );
  }

  const now = new Date();
  const [cancelled] = await db
    .update(orders)
    .set({ status: "CANCELLED", cancelledAt: now, updatedAt: now })
    .where(eq(orders.id, order.id))
    .returning();

  return formatOrder(cancelled);
}

/**
 * G2: Preference memory from past delivered/placed orders ("your usual?").
 */
export async function getUsualOrderSuggestion(user: AuthUser) {
  const pastOrders = await listOrders(user, 20);
  const nonCancelled = pastOrders.filter((o) => o.status !== "CANCELLED");
  if (nonCancelled.length === 0) return null;

  const counts = new Map<
    string,
    { count: number; restaurantId: string; restaurantName: string; items: OrderItemSnapshot[]; total: number }
  >();
  for (const order of nonCancelled) {
    const key = `${order.restaurantId}:${order.items
      .map((i) => i.dishId)
      .sort()
      .join(",")}`;
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(key, {
        count: 1,
        restaurantId: order.restaurantId,
        restaurantName: order.restaurantName,
        items: order.items,
        total: order.total,
      });
    }
  }

  const top = [...counts.values()].sort((a, b) => b.count - a.count)[0];
  return top
    ? {
        restaurantId: top.restaurantId,
        restaurantName: top.restaurantName,
        items: top.items.map((i) => ({
          dishId: i.dishId,
          name: i.name,
          quantity: i.quantity,
          price: i.price,
        })),
        orderCount: top.count,
        lastTotal: top.total,
      }
    : null;
}
