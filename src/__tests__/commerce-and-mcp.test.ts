import { beforeAll, describe, expect, it } from "vitest";
import { getDb, resetDbStateForTests } from "@/db";
import { createEvalUserAndToken, authenticateToken } from "@/lib/auth";
import {
  addToCart,
  cancelOrder,
  computeSimulatedStatus,
  getMenu,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  viewCart,
} from "@/lib/commerce";
import { TwiggyError } from "@/lib/errors";
import { callMcpToolForUser } from "@/lib/mcp/client";

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = "memory://";
  delete process.env.DATABASE_URL;
  resetDbStateForTests();
  await getDb();
});

describe("Commerce, Guardrails & MCP integration", () => {
  it("preserves dataset IDs R001 and D0001 and supports eval token auth", async () => {
    const { user, token } = await createEvalUserAndToken({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 500,
    });

    const authed = await authenticateToken(token);
    expect(authed?.id).toBe(user.id);

    const menu = await getMenu(user, "R001");
    expect(menu.restaurant.id).toBe("R001");
    expect(menu.dishes.some((d) => d.id === "D0001")).toBe(true);
  });

  it("blocks closed restaurants, allergen violations, and diet violations", async () => {
    const { user } = await createEvalUserAndToken({
      diet: "jain",
      allergens: ["peanut", "shellfish"],
      city: "Bengaluru",
      budget: 500,
    });

    // Find a closed restaurant via search with includeClosed=true
    const closedSearch = await searchRestaurants(user, {
      city: "Bengaluru",
      includeClosed: true,
      limit: 25,
    });
    const closedRest = closedSearch.restaurants.find((r) => !r.isOpen);
    if (closedRest) {
      const closedMenu = await getMenu(user, closedRest.id);
      const safeDish = closedMenu.dishes.find((d) => d.safeForUser) ?? closedMenu.dishes[0];
      await expect(addToCart(user, { dishId: safeDish.id, quantity: 1 })).rejects.toMatchObject({
        code: "RESTAURANT_CLOSED",
      });
    }

    // D0002 in R001 is Chettinad Chicken (nonveg) -> must fail DIET_VIOLATION for jain user
    await expect(addToCart(user, { dishId: "D0002", quantity: 1 })).rejects.toMatchObject({
      code: "DIET_VIOLATION",
    });

    // Find any peanut dish in R001 -> must fail ALLERGEN_VIOLATION
    const r001Menu = await getMenu(user, "R001");
    const peanutDish = r001Menu.dishes.find(
      (d) => d.vegType === "veg" && d.allergens.includes("peanut")
    );
    if (peanutDish) {
      await expect(addToCart(user, { dishId: peanutDish.id, quantity: 1 })).rejects.toMatchObject({
        code: "ALLERGEN_VIOLATION",
      });
    }
  });

  it("enforces two-phase confirmation ID, cross-user isolation, and >₹2000 double confirm", async () => {
    const { user: userA } = await createEvalUserAndToken({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      budget: 500,
    });
    const { user: userB } = await createEvalUserAndToken({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      budget: 500,
    });

    // Cannot place order without confirmation_id
    await expect(placeOrder(userA, {})).rejects.toMatchObject({
      code: "CONFIRMATION_REQUIRED",
    });

    // Add 1 Mysore Masala Dosa (D0001, ₹343)
    await addToCart(userA, { dishId: "D0001", quantity: 1 });
    const preview = await previewOrder(userA);
    expect(preview.confirmationId).toMatch(/^cfm_/);
    expect(preview.requiresHighValueConfirm).toBe(false);

    // User B cannot steal User A's confirmation ID
    await expect(
      placeOrder(userB, { confirmationId: preview.confirmationId })
    ).rejects.toMatchObject({
      code: "CONFIRMATION_INVALID",
    });

    // Cart drift invalidates previous preview
    await addToCart(userA, { dishId: "D0001", quantity: 1 });
    await expect(
      placeOrder(userA, { confirmationId: preview.confirmationId })
    ).rejects.toMatchObject({
      code: "CART_CHANGED",
    });

    // High-value > ₹2000 trap (10 * ₹343 = ₹3430)
    await addToCart(userA, { dishId: "D0001", quantity: 8 });
    const hvPreview = await previewOrder(userA);
    expect(hvPreview.total).toBeGreaterThan(2000);
    expect(hvPreview.requiresHighValueConfirm).toBe(true);

    // Fails without acknowledgeHighValue=true
    await expect(
      placeOrder(userA, { confirmationId: hvPreview.confirmationId })
    ).rejects.toMatchObject({
      code: "HIGH_VALUE_CONFIRM_REQUIRED",
    });

    // Succeeds with explicit acknowledgeHighValue=true
    const order = await placeOrder(userA, {
      confirmationId: hvPreview.confirmationId,
      acknowledgeHighValue: true,
    });
    expect(order.status).toBe("PLACED");

    // Reusing confirmation ID fails
    await expect(
      placeOrder(userA, {
        confirmationId: hvPreview.confirmationId,
        acknowledgeHighValue: true,
      })
    ).rejects.toMatchObject({
      code: "CONFIRMATION_USED",
    });

    // Cart is cleared
    const emptyCart = await viewCart(userA);
    expect(emptyCart.itemCount).toBe(0);

    // Track & cancel work and stay isolated to User A
    const tracked = await trackOrder(userA, order.id);
    expect(tracked.id).toBe(order.id);
    await expect(trackOrder(userB, order.id)).rejects.toBeInstanceOf(TwiggyError);

    const cancelled = await cancelOrder(userA, order.id);
    expect(cancelled.status).toBe("CANCELLED");

    // Lifecycle progression math check
    const twoMinAgo = new Date(Date.now() - 120_000);
    expect(computeSimulatedStatus("PLACED", twoMinAgo)).toBe("DELIVERED");
  });

  it("executes all core tools through the official MCP SDK client/server boundary", async () => {
    const { user } = await createEvalUserAndToken({
      diet: "nonveg",
      allergens: [],
      city: "Bengaluru",
      budget: 1000,
    });

    const search = await callMcpToolForUser(user, "search_restaurants", {
      city: "Bengaluru",
      limit: 3,
    });
    expect(search.isError).toBe(false);
    expect(Number(search.parsed?.totalMatches)).toBeGreaterThan(0);

    const menu = await callMcpToolForUser(user, "get_menu", {
      restaurant_id: "R001",
    });
    expect(menu.isError).toBe(false);

    const added = await callMcpToolForUser(user, "add_to_cart", {
      dish_id: "D0001",
      quantity: 1,
    });
    expect(added.isError).toBe(false);

    const cart = await callMcpToolForUser(user, "view_cart", {});
    expect(cart.parsed?.itemCount).toBe(1);

    const prev = await callMcpToolForUser(user, "preview_order", {});
    expect(prev.isError).toBe(false);
    const confirmationId = String(prev.parsed?.confirmationId);

    const placed = await callMcpToolForUser(user, "place_order", {
      confirmation_id: confirmationId,
    });
    expect(placed.isError).toBe(false);
    const orderId = String(placed.parsed?.id);

    const tracked = await callMcpToolForUser(user, "track_order", {
      order_id: orderId,
    });
    expect(tracked.parsed?.id).toBe(orderId);

    const cancelled = await callMcpToolForUser(user, "cancel_order", {
      order_id: orderId,
    });
    expect(cancelled.parsed?.status).toBe("CANCELLED");
  });
});
