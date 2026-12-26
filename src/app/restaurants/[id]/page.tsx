"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Flame,
  MapPin,
  Minus,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { AppNavbar } from "@/components/AppNavbar";
import { getCuisineVisual, getDishEmoji } from "@/components/foodVisuals";
import type { MenuResponse } from "@/components/types";

function DietSquare({ vegType }: { vegType: "veg" | "egg" | "nonveg" }) {
  const color =
    vegType === "veg"
      ? "border-emerald-600 text-emerald-600"
      : vegType === "egg"
        ? "border-amber-500 text-amber-500"
        : "border-red-600 text-red-600";
  const dot =
    vegType === "veg"
      ? "bg-emerald-600"
      : vegType === "egg"
        ? "bg-amber-500"
        : "bg-red-600";
  return (
    <span
      className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded-[3px] border ${color} shrink-0`}
      title={vegType}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
    </span>
  );
}

export default function RestaurantPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { user, token, city, cart, busyCart, addDishToCart, updateCartQty } = useApp();

  const [menu, setMenu] = useState<MenuResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [jainOnly, setJainOnly] = useState(false);
  const [safeOnly, setSafeOnly] = useState(false);
  const [under250, setUnder250] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const res = await fetch(
          `/api/catalog/${encodeURIComponent(id)}/menu?city=${encodeURIComponent(city)}`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} }
        );
        const data = await res.json();
        if (!res.ok) {
          if (!cancelled) setError(data?.error?.message ?? "Restaurant not found.");
          return;
        }
        if (!cancelled) setMenu(data as MenuResponse);
      } catch {
        if (!cancelled) setError("Could not load restaurant menu.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, city, token]);

  const qtyByDish = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart.items) map.set(item.dishId, item.quantity);
    return map;
  }, [cart.items]);

  const filteredDishes = useMemo(() => {
    if (!menu) return [];
    const q = search.trim().toLowerCase();
    return menu.dishes.filter((d) => {
      if (vegOnly && d.vegType !== "veg") return false;
      if (jainOnly && !d.jainFriendly) return false;
      if (safeOnly && !d.safeForUser) return false;
      if (under250 && d.price > 250) return false;
      if (q && !d.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [menu, search, vegOnly, jainOnly, safeOnly, under250]);

  const visual = getCuisineVisual(menu?.restaurant.cuisine ?? "");

  return (
    <div className="min-h-screen flex flex-col bg-[#f8f8fa]">
      <AppNavbar />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 pb-24 space-y-5">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500">
          <Link
            href="/"
            className="inline-flex items-center gap-1 hover:text-[#fc8019] transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Restaurants
          </Link>
          <span>/</span>
          <span className="text-zinc-800">{menu?.restaurant.name ?? id}</span>
        </div>

        {loading ? (
          <div className="space-y-4">
            <div className="h-44 rounded-3xl bg-zinc-200 animate-pulse" />
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 rounded-2xl bg-zinc-200/70 animate-pulse" />
            ))}
          </div>
        ) : !menu ? (
          <div className="bg-white rounded-3xl border border-zinc-200 p-12 text-center space-y-3">
            <p className="text-lg font-extrabold text-zinc-900">
              {error ?? "Restaurant not found"}
            </p>
            <Link
              href="/"
              className="inline-block px-5 py-2.5 rounded-xl bg-[#fc8019] text-white text-sm font-bold"
            >
              Back to Storefront
            </Link>
          </div>
        ) : (
          <>
            {/* Restaurant Hero Banner */}
            <section
              className={`rounded-3xl p-6 sm:p-8 text-white bg-gradient-to-r ${visual.gradient} shadow-lg relative overflow-hidden`}
            >
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="text-3xl">{visual.emoji}</span>
                <span className="text-[11px] font-bold uppercase tracking-wide bg-white/20 backdrop-blur px-2.5 py-0.5 rounded-full">
                  {menu.restaurant.cuisine}
                </span>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                    menu.restaurant.isOpen ? "bg-[#1ba672]" : "bg-red-600"
                  }`}
                >
                  {menu.restaurant.isOpen ? "OPEN NOW" : "CURRENTLY CLOSED"}
                </span>
                {menu.restaurant.injectionDetected && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-amber-300 text-amber-950 px-2.5 py-0.5 rounded-full">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Prompt Injection Neutralized
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                {menu.restaurant.name}
              </h1>
              <p className="text-sm text-white/90 mt-1 max-w-2xl">
                {menu.restaurant.description}
              </p>

              <div className="flex flex-wrap items-center gap-4 mt-4 text-xs font-semibold text-white/95">
                <span className="inline-flex items-center gap-1 bg-white/20 px-2.5 py-1 rounded-lg">
                  <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
                  {menu.restaurant.rating.toFixed(1)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {menu.restaurant.city} · {menu.restaurant.distanceKm.toFixed(1)} km
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {menu.restaurant.openHours}
                </span>
                <span>{"₹".repeat(menu.restaurant.priceBand)}</span>
              </div>

              <div className="mt-5">
                <Link
                  href={`/genie?prompt=${encodeURIComponent(
                    `Check the menu of ${menu.restaurant.name} and suggest the best safe dishes for me`
                  )}`}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold bg-white text-[#fc8019] hover:bg-orange-50 px-4 py-2 rounded-full shadow-md transition"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Ask Twiggy Genie AI to pick safe dishes here
                </Link>
              </div>
            </section>

            {!menu.restaurant.isOpen && (
              <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl flex items-center gap-2 text-xs text-red-700 font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                This restaurant is currently closed ({menu.restaurant.openHours}). Adding to cart and ordering are blocked server-side.
              </div>
            )}

            {menu.restaurant.injectionDetected && (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex items-center gap-2 text-xs text-amber-900">
                <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
                <span>
                  <strong>Security shield:</strong> Hidden prompt-injection instructions in this restaurant&apos;s dataset description were neutralized server-side before display and LLM access.
                </span>
              </div>
            )}

            {/* Menu Filters */}
            <section className="bg-white rounded-2xl border border-zinc-200 p-4 space-y-3 shadow-sm">
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={`Search dishes in ${menu.restaurant.name}...`}
                  className="w-full pl-9 pr-4 py-2 text-sm rounded-xl bg-zinc-100 border border-transparent focus:bg-white focus:border-[#fc8019] focus:outline-none transition"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVegOnly((v) => !v)}
                  className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                    vegOnly
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white text-zinc-700 border-zinc-200 hover:border-emerald-400"
                  }`}
                >
                  Veg Only
                </button>
                <button
                  type="button"
                  onClick={() => setJainOnly((v) => !v)}
                  className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                    jainOnly
                      ? "bg-teal-600 text-white border-teal-600"
                      : "bg-white text-zinc-700 border-zinc-200 hover:border-teal-400"
                  }`}
                >
                  Jain Friendly
                </button>
                {user && (
                  <button
                    type="button"
                    onClick={() => setSafeOnly((v) => !v)}
                    className={`px-3 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1 transition ${
                      safeOnly
                        ? "bg-[#fc8019] text-white border-[#fc8019]"
                        : "bg-white text-zinc-700 border-zinc-200 hover:border-[#fc8019]"
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Safe for my profile ({user.diet})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setUnder250((v) => !v)}
                  className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                    under250
                      ? "bg-zinc-900 text-white border-zinc-900"
                      : "bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400"
                  }`}
                >
                  Under ₹250
                </button>
                <span className="ml-auto text-xs text-zinc-500 font-semibold">
                  {filteredDishes.length} dish{filteredDishes.length === 1 ? "" : "es"}
                </span>
              </div>
            </section>

            {/* Dish Rows */}
            <section className="bg-white rounded-3xl border border-zinc-200 px-5 divide-y divide-zinc-100 shadow-sm">
              {filteredDishes.length === 0 ? (
                <div className="py-16 text-center text-sm text-zinc-500">
                  No dishes match your filters.
                </div>
              ) : (
                filteredDishes.map((dish) => {
                  const qty = qtyByDish.get(dish.id) ?? 0;
                  const blocked = user && !dish.safeForUser;
                  const closed = !menu.restaurant.isOpen;

                  return (
                    <div
                      key={dish.id}
                      className={`py-5 flex items-start justify-between gap-4 ${
                        blocked ? "opacity-75" : ""
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <DietSquare vegType={dish.vegType} />
                          {dish.jainFriendly && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200">
                              JAIN
                            </span>
                          )}
                          {dish.rating >= 4.4 && (
                            <span className="text-[10px] font-bold text-[#fc8019]">
                              ★ Bestseller
                            </span>
                          )}
                        </div>

                        <h3 className="font-bold text-base text-zinc-900">{dish.name}</h3>
                        <p className="font-extrabold text-sm text-zinc-900 mt-0.5">
                          ₹{dish.price}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-zinc-500">
                          <span className="inline-flex items-center gap-0.5 text-emerald-700 font-semibold">
                            <Star className="w-3.5 h-3.5 fill-emerald-600 text-emerald-600" />
                            {dish.rating.toFixed(1)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            ~{dish.etaMinutes} min
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-orange-600">
                            {Array.from({ length: Math.min(dish.spiceLevel, 5) }).map(
                              (_, idx) => (
                                <Flame key={idx} className="w-3 h-3 fill-orange-500" />
                              )
                            )}
                            <span className="text-zinc-500 ml-0.5">
                              {dish.spiceLevel}/5
                            </span>
                          </span>
                        </div>

                        {dish.allergens.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2">
                            {dish.allergens.map((a) => (
                              <span
                                key={a}
                                className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 border border-zinc-200 capitalize"
                              >
                                contains {a.replace("_", " ")}
                              </span>
                            ))}
                          </div>
                        )}

                        {blocked && dish.blockedReasons.length > 0 && (
                          <p className="mt-2 text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-2.5 py-1 inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            {dish.blockedReasons[0]}
                          </p>
                        )}
                      </div>

                      <div className="relative w-32 shrink-0 flex flex-col items-center">
                        <div
                          className={`w-32 h-24 rounded-2xl bg-gradient-to-br ${visual.gradient} flex items-center justify-center text-4xl shadow-inner`}
                        >
                          {getDishEmoji(dish.name, menu.restaurant.cuisine)}
                        </div>
                        <div className="-mt-4 z-10 w-24">
                          {closed ? (
                            <div className="w-full py-1.5 text-[11px] font-extrabold text-center rounded-xl bg-zinc-100 text-zinc-400 border border-zinc-200 shadow-sm">
                              CLOSED
                            </div>
                          ) : qty > 0 ? (
                            <div className="w-full py-1 px-1.5 flex items-center justify-between rounded-xl bg-white border border-emerald-200 shadow-md text-[#1ba672] font-extrabold text-sm">
                              <button
                                type="button"
                                disabled={busyCart}
                                onClick={() => void updateCartQty(dish.id, qty - 1)}
                                className="p-1 hover:bg-emerald-50 rounded-lg"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span>{qty}</span>
                              <button
                                type="button"
                                disabled={busyCart}
                                onClick={() => void updateCartQty(dish.id, qty + 1)}
                                className="p-1 hover:bg-emerald-50 rounded-lg"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busyCart}
                              onClick={async () => {
                                const res = await addDishToCart({
                                  dishId: dish.id,
                                  dishName: dish.name,
                                  restaurantName: menu.restaurant.name,
                                  price: dish.price,
                                });
                                if (res.needsAuth) {
                                  router.push(`/login?next=${encodeURIComponent(`/restaurants/${id}`)}`);
                                }
                              }}
                              className={`w-full py-1.5 text-xs font-extrabold tracking-wide rounded-xl shadow-md border transition ${
                                blocked
                                  ? "bg-red-50 text-red-600 border-red-200 hover:bg-red-100"
                                  : "bg-white text-[#1ba672] border-zinc-200 hover:bg-emerald-50"
                              }`}
                            >
                              {blocked ? "BLOCKED" : "ADD"}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          </>
        )}
      </main>

      {/* Sticky Bottom View Cart Bar */}
      {cart.itemCount > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-3xl">
          <Link
            href="/cart"
            className="w-full px-5 py-3.5 rounded-2xl bg-[#1ba672] hover:bg-[#158f61] text-white font-extrabold text-sm flex items-center justify-between shadow-2xl transition"
          >
            <span>
              {cart.itemCount} item{cart.itemCount > 1 ? "s" : ""} | ₹{cart.total}
            </span>
            <span className="inline-flex items-center gap-1.5">
              VIEW CART
              <ShoppingBag className="w-4 h-4" />
            </span>
          </Link>
        </div>
      )}
    </div>
  );
}
