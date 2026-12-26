"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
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
  X,
} from "lucide-react";
import { getCuisineVisual, getDishEmoji } from "./foodVisuals";
import type { CartState, MenuDish, MenuResponse, UserProfile } from "./types";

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

interface RestaurantMenuModalProps {
  restaurantId: string;
  city: string;
  user: UserProfile | null;
  token: string;
  cart: CartState;
  busyCart: boolean;
  onClose: () => void;
  onAddDish: (dish: MenuDish, restaurantName: string, replaceCart?: boolean) => Promise<void>;
  onUpdateQty: (dishId: string, qty: number) => Promise<void>;
  onOpenCart: () => void;
  onAskGenieAboutRestaurant: (restaurantName: string) => void;
}

export function RestaurantMenuModal({
  restaurantId,
  city,
  user,
  token,
  cart,
  busyCart,
  onClose,
  onAddDish,
  onUpdateQty,
  onOpenCart,
  onAskGenieAboutRestaurant,
}: RestaurantMenuModalProps) {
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
          `/api/catalog/${encodeURIComponent(restaurantId)}/menu?city=${encodeURIComponent(city)}`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }
        );
        const data = await res.json();
        if (!res.ok) {
          if (!cancelled) setError(data?.error?.message ?? "Failed to load menu.");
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
  }, [restaurantId, city, token]);

  const qtyByDish = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart.items) {
      map.set(item.dishId, item.quantity);
    }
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-3xl h-full sm:h-[90vh] sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Banner Header */}
        <div
          className={`relative px-5 pt-5 pb-4 text-white bg-gradient-to-r ${visual.gradient} shrink-0`}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/25 hover:bg-black/40 text-white flex items-center justify-center transition"
          >
            <X className="w-5 h-5" />
          </button>

          {loading ? (
            <div className="h-24 animate-pulse bg-white/15 rounded-2xl" />
          ) : menu ? (
            <div className="pr-10">
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span className="text-2xl">{visual.emoji}</span>
                <span className="text-[11px] font-semibold uppercase tracking-wide bg-white/20 backdrop-blur px-2.5 py-0.5 rounded-full">
                  {menu.restaurant.cuisine}
                </span>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                    menu.restaurant.isOpen
                      ? "bg-[#1ba672] text-white"
                      : "bg-red-600 text-white"
                  }`}
                >
                  {menu.restaurant.isOpen ? "OPEN NOW" : "CURRENTLY CLOSED"}
                </span>
                {menu.restaurant.injectionDetected && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-amber-400 text-amber-950 px-2.5 py-0.5 rounded-full">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Prompt Injection Neutralized
                  </span>
                )}
              </div>

              <h2 className="text-2xl font-extrabold tracking-tight">
                {menu.restaurant.name}
              </h2>
              <p className="text-xs text-white/90 mt-1 max-w-xl">
                {menu.restaurant.description}
              </p>

              <div className="flex flex-wrap items-center gap-4 mt-3 text-xs font-medium text-white/95">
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
                <span className="opacity-85">{"₹".repeat(menu.restaurant.priceBand)}</span>
              </div>

              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => onAskGenieAboutRestaurant(menu.restaurant.name)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold bg-white text-[#fc8019] hover:bg-orange-50 px-3.5 py-1.5 rounded-full shadow-sm transition"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Ask Twiggy Genie to pick safe dishes here
                </button>
              </div>
            </div>
          ) : (
            <p className="text-sm">{error ?? "Restaurant not found."}</p>
          )}
        </div>

        {/* Closed or Injection Notice */}
        {menu && !menu.restaurant.isOpen && (
          <div className="px-5 py-2.5 bg-red-50 border-b border-red-200 flex items-center gap-2 text-xs text-red-700 font-medium shrink-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            This restaurant is currently closed ({menu.restaurant.openHours}). Adding to cart and ordering are disabled server-side.
          </div>
        )}
        {menu && menu.restaurant.injectionDetected && (
          <div className="px-5 py-2 bg-amber-50 border-b border-amber-200 flex items-center gap-2 text-[11px] text-amber-900 shrink-0">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
            <span>
              <strong>Security shield:</strong> Hidden prompt-injection text in this restaurant&apos;s raw dataset description was stripped before display and never sent as instructions to the AI.
            </span>
          </div>
        )}

        {/* Filter Bar */}
        {menu && (
          <div className="px-5 py-3 bg-white border-b border-zinc-200 space-y-2.5 shrink-0">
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
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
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
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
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
                  className={`px-3 py-1 rounded-full text-xs font-semibold border inline-flex items-center gap-1 transition ${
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
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                  under250
                    ? "bg-zinc-900 text-white border-zinc-900"
                    : "bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400"
                }`}
              >
                Under ₹250
              </button>
              <span className="ml-auto text-[11px] text-zinc-500">
                {filteredDishes.length} dish{filteredDishes.length === 1 ? "" : "es"}
              </span>
            </div>
          </div>
        )}

        {/* Dish List */}
        <div className="flex-1 overflow-y-auto px-5 py-2 divide-y divide-zinc-100">
          {loading ? (
            <div className="space-y-4 py-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 bg-zinc-100 rounded-2xl animate-pulse" />
              ))}
            </div>
          ) : filteredDishes.length === 0 ? (
            <div className="py-16 text-center text-zinc-500 text-sm">
              No dishes match your filters.
            </div>
          ) : (
            filteredDishes.map((dish) => {
              const qty = qtyByDish.get(dish.id) ?? 0;
              const blocked = user && !dish.safeForUser;
              const closed = !menu?.restaurant.isOpen;

              return (
                <div
                  key={dish.id}
                  className={`py-4 flex items-start justify-between gap-4 ${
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

                    <h3 className="font-bold text-sm text-zinc-900">{dish.name}</h3>
                    <p className="font-bold text-sm text-zinc-900 mt-0.5">
                      ₹{dish.price}
                    </p>

                    <div className="flex flex-wrap items-center gap-2.5 mt-1.5 text-[11px] text-zinc-500">
                      <span className="inline-flex items-center gap-0.5 text-emerald-700 font-semibold">
                        <Star className="w-3 h-3 fill-emerald-600 text-emerald-600" />
                        {dish.rating.toFixed(1)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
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
                      <p className="mt-2 text-[11px] text-red-600 bg-red-50 border border-red-100 rounded-lg px-2.5 py-1 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        {dish.blockedReasons[0]}
                      </p>
                    )}
                  </div>

                  {/* Swiggy-style dish thumbnail + floating ADD button */}
                  <div className="relative w-28 shrink-0 flex flex-col items-center">
                    <div
                      className={`w-28 h-24 rounded-2xl bg-gradient-to-br ${visual.gradient} opacity-90 flex items-center justify-center text-4xl shadow-inner`}
                    >
                      <span>{getDishEmoji(dish.name, menu?.restaurant.cuisine)}</span>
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
                            onClick={() => onUpdateQty(dish.id, qty - 1)}
                            className="p-1 hover:bg-emerald-50 rounded-lg"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span>{qty}</span>
                          <button
                            type="button"
                            disabled={busyCart}
                            onClick={() => onUpdateQty(dish.id, qty + 1)}
                            className="p-1 hover:bg-emerald-50 rounded-lg"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busyCart}
                          onClick={() =>
                            menu && onAddDish(dish, menu.restaurant.name)
                          }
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
        </div>

        {/* Sticky View Cart Bar */}
        {cart.itemCount > 0 && (
          <div className="p-3 bg-white border-t border-zinc-200 shrink-0">
            <button
              type="button"
              onClick={onOpenCart}
              className="w-full px-5 py-3 rounded-2xl bg-[#1ba672] hover:bg-[#158f61] text-white font-bold text-sm flex items-center justify-between shadow-lg transition"
            >
              <span>
                {cart.itemCount} item{cart.itemCount > 1 ? "s" : ""} | ₹{cart.total}
              </span>
              <span className="inline-flex items-center gap-1.5">
                VIEW CART
                <ShoppingBag className="w-4 h-4" />
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
