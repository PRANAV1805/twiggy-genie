"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpDown,
  Clock,
  Flame,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { AppNavbar } from "@/components/AppNavbar";
import { CustomSelect, type SelectOption } from "@/components/CustomSelect";
import {
  CUISINE_LIST,
  getCuisineVisual,
  getRestaurantPromoBadge,
} from "@/components/foodVisuals";
import { OrderTracker } from "@/components/OrderTracker";
import type { RestaurantSummary } from "@/components/types";

type SortMode = "relevance" | "eta" | "rating" | "price";

const SORT_OPTIONS: SelectOption[] = [
  { value: "relevance", label: "Relevance", subtitle: "Best match for you", icon: "✨" },
  { value: "eta", label: "Fastest Delivery", subtitle: "Lowest prep + travel ETA", icon: "⚡" },
  { value: "rating", label: "Rating: High to Low", subtitle: "Top-rated kitchens first", icon: "⭐" },
  { value: "price", label: "Price: Low to High", subtitle: "Budget-friendly picks first", icon: "💰" },
];

export default function HomePage() {
  const {
    user,
    token,
    city,
    orders,
    usual,
    updateOrderInList,
    cancelOrder,
    showToast,
  } = useApp();

  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedCuisine, setSelectedCuisine] = useState<string | null>(null);
  const [fastDelivery, setFastDelivery] = useState(false);
  const [minRating4, setMinRating4] = useState(false);
  const [vegOnly, setVegOnly] = useState(false);
  const [jainOnly, setJainOnly] = useState(false);
  const [under250, setUnder250] = useState(false);
  const [spicyOnly, setSpicyOnly] = useState(false);
  const [showClosed, setShowClosed] = useState(true);
  const [applyProfile, setApplyProfile] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("relevance");

  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  // Temporary "Try Twiggy Genie AI" pop-up nudge above floating button
  const GENIE_NUDGES = useMemo(
    () => [
      {
        title: "Try Twiggy Genie AI ✨",
        subtitle: "Order spicy veg under ₹300 in seconds!",
        prompt: "Order something spicy under ₹300 that arrives in 30 minutes",
      },
      {
        title: "Speak or type in Hinglish 🎙️",
        subtitle: "“Kuch chatpata veg batao under 300”",
        prompt: "Kuch spicy aur tasty veg batao under 300, jaldi aaye",
      },
      {
        title: "Allergy-Safe Ordering 🛡️",
        subtitle: "Every diet & allergen rule is enforced in code.",
        prompt: undefined,
      },
    ],
    []
  );
  const [nudgeVisible, setNudgeVisible] = useState(false);
  const [nudgeIdx, setNudgeIdx] = useState(0);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);

  useEffect(() => {
    if (nudgeDismissed) {
      setNudgeVisible(false);
      return;
    }
    let hideTimer: number | undefined;
    let nextTimer: number | undefined;

    const showCycle = (index: number) => {
      setNudgeIdx(index % GENIE_NUDGES.length);
      setNudgeVisible(true);
      hideTimer = window.setTimeout(() => {
        setNudgeVisible(false);
        if (index + 1 < GENIE_NUDGES.length) {
          nextTimer = window.setTimeout(() => showCycle(index + 1), 18_000);
        }
      }, 7_000);
    };

    const initialTimer = window.setTimeout(() => showCycle(0), 2_200);
    return () => {
      window.clearTimeout(initialTimer);
      if (hideTimer) window.clearTimeout(hideTimer);
      if (nextTimer) window.clearTimeout(nextTimer);
    };
  }, [nudgeDismissed, GENIE_NUDGES.length]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(searchInput.trim()), 240);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const params = new URLSearchParams();
      params.set("city", city);
      params.set("limit", "25");
      if (debouncedQuery) params.set("q", debouncedQuery);
      if (selectedCuisine) params.set("cuisine", selectedCuisine);
      if (fastDelivery) params.set("maxEta", "30");
      if (minRating4) params.set("minRating", "4");
      if (vegOnly) params.set("veg", "true");
      if (jainOnly) params.set("jain", "true");
      if (under250) params.set("maxPrice", "250");
      if (spicyOnly) params.set("minSpice", "4");
      if (showClosed) params.set("includeClosed", "true");
      if (applyProfile && user) params.set("applyProfile", "true");

      const res = await fetch(`/api/catalog?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setRestaurants((data.restaurants ?? []) as RestaurantSummary[]);
      }
    } catch {
      showToast({
        kind: "error",
        title: "Catalog unavailable",
        message: "Could not load restaurants right now.",
      });
    } finally {
      setLoadingCatalog(false);
    }
  }, [
    city,
    debouncedQuery,
    selectedCuisine,
    fastDelivery,
    minRating4,
    vegOnly,
    jainOnly,
    under250,
    spicyOnly,
    showClosed,
    applyProfile,
    user,
    token,
    showToast,
  ]);

  useEffect(() => {
    void fetchCatalog();
  }, [fetchCatalog]);

  const sortedRestaurants = useMemo(() => {
    const copy = [...restaurants];
    copy.sort((a, b) => {
      if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
      if (sortMode === "eta") return a.fastestEtaMinutes - b.fastestEtaMinutes;
      if (sortMode === "rating") return b.rating - a.rating;
      if (sortMode === "price") return a.minDishPrice - b.minDishPrice;
      return b.rating - a.rating;
    });
    return copy;
  }, [restaurants, sortMode]);

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== "DELIVERED" && o.status !== "CANCELLED"),
    [orders]
  );

  const activeFilterCount =
    (selectedCuisine ? 1 : 0) +
    (fastDelivery ? 1 : 0) +
    (minRating4 ? 1 : 0) +
    (vegOnly ? 1 : 0) +
    (jainOnly ? 1 : 0) +
    (under250 ? 1 : 0) +
    (spicyOnly ? 1 : 0) +
    (applyProfile ? 1 : 0);

  function clearAllFilters() {
    setSearchInput("");
    setDebouncedQuery("");
    setSelectedCuisine(null);
    setFastDelivery(false);
    setMinRating4(false);
    setVegOnly(false);
    setJainOnly(false);
    setUnder250(false);
    setSpicyOnly(false);
    setApplyProfile(false);
    setSortMode("relevance");
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#f8f8fa]">
      <AppNavbar
        showSearch
        searchValue={searchInput}
        onSearchChange={setSearchInput}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-8">
        {/* Hero Banner */}
        <section className="rounded-3xl bg-gradient-to-br from-[#18181b] via-[#271b14] to-[#421f08] text-white p-6 sm:p-9 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-[0_20px_50px_-20px_rgba(252,128,25,0.35)] overflow-hidden relative border border-white/10">
          <div className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[#fc8019]/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 w-72 h-72 rounded-full bg-amber-500/15 blur-3xl" />

          <div className="relative z-10 max-w-xl">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-[#fc8019]/20 text-orange-200 border border-[#fc8019]/40 px-3 py-1 rounded-full mb-3.5 backdrop-blur-sm">
              <ShieldCheck className="w-3.5 h-3.5 text-orange-300" />
              {user
                ? `Guardrails Active: ${user.diet.toUpperCase()}${user.allergens.length ? ` · No ${user.allergens.join(", ")}` : ""} · Budget ₹${user.defaultBudget}`
                : "120 Restaurants · 3,000 Dishes · 6 Cities · MCP Powered"}
            </span>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-[1.15]">
              Craving something great in{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#fc8019] to-amber-300">
                {city}
              </span>
              ?
            </h1>
            <p className="text-sm text-zinc-300 mt-2.5 leading-relaxed">
              Browse manually like your favourite delivery app — or open{" "}
              <strong className="text-white">Twiggy Genie AI</strong> to order safely in
              English, Hinglish, or voice.
            </p>
            <div className="flex flex-wrap gap-2 mt-4">
              {["Diet-safe in code", "Allergen hard-block", "Live SSE tracking"].map((tag) => (
                <span
                  key={tag}
                  className="text-[11px] font-semibold text-zinc-200 bg-white/10 border border-white/10 px-2.5 py-1 rounded-full backdrop-blur-sm"
                >
                  ✓ {tag}
                </span>
              ))}
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap gap-2.5 shrink-0">
            <Link
              href="/genie"
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-[#fc8019] to-amber-500 hover:from-[#e06d0c] hover:to-amber-600 text-white font-extrabold text-sm shadow-lg shadow-orange-950/40 transition"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              Ask Twiggy Genie AI
            </Link>
            {!user && (
              <Link
                href="/login?next=/"
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm border border-white/20 backdrop-blur-sm transition"
              >
                Sign In / Instant Demo
              </Link>
            )}
          </div>
          <div className="pointer-events-none select-none hidden lg:block text-[120px] opacity-20 absolute -right-2 -bottom-6 rotate-6">
            🍛
          </div>
        </section>

        {/* Live SSE Active Orders (G3) */}
        {activeOrders.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-zinc-900">
                Live Order Status
              </h2>
              <Link
                href="/orders"
                className="text-xs font-bold text-[#fc8019] hover:underline"
              >
                View all orders
              </Link>
            </div>
            <div className="grid md:grid-cols-2 gap-3">
              {activeOrders.slice(0, 2).map((o) => (
                <div key={o.id} className="space-y-1">
                  <OrderTracker
                    order={o}
                    token={token}
                    onOrderUpdated={updateOrderInList}
                    onCancel={(id) => void cancelOrder(id)}
                  />
                  <div className="text-right pr-1">
                    <Link
                      href={`/orders/${o.id}`}
                      className="text-[11px] font-bold text-[#fc8019] hover:underline"
                    >
                      Open tracking page →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* G2 Preference Memory Banner */}
        {usual && user && (
          <section className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-200/70 text-amber-800 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-amber-950">
                  Order your usual from {usual.restaurantName}?
                </p>
                <p className="text-xs text-amber-800">
                  {usual.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")} · Last total ₹{usual.lastTotal}
                </p>
              </div>
            </div>
            <Link
              href={`/genie?prompt=${encodeURIComponent(
                `Reorder my usual from ${usual.restaurantName}: ${usual.items
                  .map((i) => `${i.quantity} ${i.name}`)
                  .join(", ")}`
              )}`}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shrink-0 transition text-center"
            >
              Reorder via Genie AI
            </Link>
          </section>
        )}

        {/* "What's on your mind?" Cuisine Carousel */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg sm:text-xl font-extrabold text-zinc-900">
              What&apos;s on your mind?
            </h2>
            {selectedCuisine && (
              <button
                type="button"
                onClick={() => setSelectedCuisine(null)}
                className="text-xs font-bold text-[#fc8019] hover:underline"
              >
                Show all cuisines
              </button>
            )}
          </div>
          <div className="flex gap-3 sm:gap-5 overflow-x-auto no-scrollbar pb-2">
            {CUISINE_LIST.map((c) => {
              const active = selectedCuisine === c.name;
              return (
                <button
                  key={c.name}
                  type="button"
                  onClick={() =>
                    setSelectedCuisine((prev) => (prev === c.name ? null : c.name))
                  }
                  className="flex flex-col items-center gap-2 shrink-0 group focus:outline-none"
                >
                  <div
                    className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br ${c.gradient} flex items-center justify-center text-4xl sm:text-5xl shadow-md transition duration-200 group-hover:scale-105 ${
                      active
                        ? "ring-4 ring-[#fc8019] ring-offset-2 scale-105"
                        : "opacity-95"
                    }`}
                  >
                    <span>{c.emoji}</span>
                  </div>
                  <span
                    className={`text-xs font-bold whitespace-nowrap ${
                      active ? "text-[#fc8019]" : "text-zinc-700"
                    }`}
                  >
                    {c.name}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Filters + Restaurant Grid */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-zinc-900">
                Restaurants with online food delivery in {city}
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Showing {sortedRestaurants.length} restaurant
                {sortedRestaurants.length === 1 ? "" : "s"}
                {selectedCuisine ? ` · ${selectedCuisine}` : ""}
                {debouncedQuery ? ` · "${debouncedQuery}"` : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-zinc-500">Sort by</span>
              <CustomSelect
                value={sortMode}
                onChange={(v) => setSortMode(v as SortMode)}
                options={SORT_OPTIONS}
                variant="pill"
                align="right"
                menuTitle="Sort restaurants"
                leadingIcon={<ArrowUpDown className="w-3.5 h-3.5 text-[#fc8019]" />}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pb-1">
            {user && (
              <FilterChip
                active={applyProfile}
                onClick={() => setApplyProfile((v) => !v)}
                accent="orange"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                My Safe Profile ({user.diet})
              </FilterChip>
            )}
            <FilterChip
              active={fastDelivery}
              onClick={() => setFastDelivery((v) => !v)}
            >
              Fast Delivery (&lt;30m)
            </FilterChip>
            <FilterChip
              active={minRating4}
              onClick={() => setMinRating4((v) => !v)}
            >
              Ratings 4.0+
            </FilterChip>
            <FilterChip
              active={vegOnly}
              onClick={() => setVegOnly((v) => !v)}
              accent="green"
            >
              Pure Veg
            </FilterChip>
            <FilterChip
              active={jainOnly}
              onClick={() => setJainOnly((v) => !v)}
              accent="green"
            >
              Jain Friendly
            </FilterChip>
            <FilterChip
              active={under250}
              onClick={() => setUnder250((v) => !v)}
            >
              Under ₹250
            </FilterChip>
            <FilterChip
              active={spicyOnly}
              onClick={() => setSpicyOnly((v) => !v)}
            >
              <Flame className="w-3.5 h-3.5 text-orange-500" />
              Spicy (4+)
            </FilterChip>
            <FilterChip
              active={showClosed}
              onClick={() => setShowClosed((v) => !v)}
            >
              Show Closed
            </FilterChip>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="whitespace-nowrap px-3.5 py-1.5 rounded-full text-xs font-bold text-[#fc8019] hover:bg-orange-50 transition shrink-0"
              >
                Clear All ({activeFilterCount})
              </button>
            )}
          </div>

          {loadingCatalog ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                <div key={i} className="space-y-3">
                  <div className="h-44 rounded-3xl bg-zinc-200/80 animate-pulse" />
                  <div className="h-4 w-2/3 bg-zinc-200/80 rounded animate-pulse" />
                  <div className="h-3 w-1/2 bg-zinc-200/80 rounded animate-pulse" />
                </div>
              ))}
            </div>
          ) : sortedRestaurants.length === 0 ? (
            <div className="bg-white rounded-3xl border border-zinc-200 p-12 text-center">
              <div className="text-5xl mb-3">🔍</div>
              <h3 className="font-extrabold text-base text-zinc-900">
                No matching restaurants found
              </h3>
              <p className="text-xs text-zinc-500 mt-1">
                Try relaxing a filter or ask Twiggy Genie AI for the closest safe option.
              </p>
              <div className="flex justify-center gap-2 mt-4">
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="px-4 py-2 rounded-xl border border-zinc-300 text-xs font-bold hover:bg-zinc-50"
                >
                  Reset Filters
                </button>
                <Link
                  href={`/genie?prompt=${encodeURIComponent(
                    `Find me the best safe food option in ${city}${
                      debouncedQuery ? ` similar to ${debouncedQuery}` : ""
                    }`
                  )}`}
                  className="px-4 py-2 rounded-xl bg-[#fc8019] text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Ask Genie AI
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {sortedRestaurants.map((rest) => {
                const visual = getCuisineVisual(rest.cuisine);
                const promo = getRestaurantPromoBadge(
                  rest.id,
                  rest.minDishPrice,
                  rest.rating
                );

                return (
                  <Link
                    key={rest.id}
                    href={`/restaurants/${rest.id}`}
                    className={`block group focus:outline-none transition duration-200 hover:-translate-y-1 ${
                      !rest.isOpen ? "opacity-80" : ""
                    }`}
                  >
                    <div
                      className={`relative h-44 rounded-3xl overflow-hidden bg-gradient-to-br ${visual.gradient} ring-1 ring-black/5 shadow-sm group-hover:shadow-[0_16px_32px_-12px_rgba(0,0,0,0.28)] transition ${
                        !rest.isOpen ? "grayscale" : ""
                      }`}
                    >
                      <div className="pointer-events-none absolute -top-8 -right-8 w-28 h-28 rounded-full bg-white/15 blur-xl" />
                      <div className="absolute inset-0 flex items-center justify-center text-7xl drop-shadow-lg group-hover:scale-110 transition duration-300">
                        {visual.emoji}
                      </div>
                      <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
                      <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
                        <span className="text-[10px] font-bold bg-white/95 backdrop-blur-sm text-zinc-800 px-2.5 py-0.5 rounded-full shadow-sm">
                          {rest.safeMatchingDishCount} dishes
                        </span>
                        {rest.injectionDetected && (
                          <span
                            className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-300 text-amber-950 px-2 py-0.5 rounded-full shadow-sm"
                            title="Prompt injection in dataset description neutralized server-side"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            Shielded
                          </span>
                        )}
                      </div>
                      <div className="absolute bottom-3 left-3.5 right-3.5">
                        <span className="text-white font-black text-sm tracking-tight drop-shadow">
                          {rest.isOpen ? promo : "CURRENTLY CLOSED"}
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 px-1 space-y-1">
                      <h3 className="font-extrabold text-[15px] text-zinc-900 truncate group-hover:text-[#fc8019] transition">
                        {rest.name}
                      </h3>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-800">
                        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#1ba672] text-white">
                          <Star className="w-3 h-3 fill-white" />
                        </span>
                        <span>{rest.rating.toFixed(1)}</span>
                        <span className="text-zinc-300">•</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-zinc-500" />
                          {rest.fastestEtaMinutes}–{rest.estimatedEtaMinutes} mins
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 truncate">
                        {rest.cuisine} · {rest.city} · {"₹".repeat(rest.priceBand)}
                      </p>
                      {rest.sampleDishes.length > 0 && (
                        <p className="text-[11px] text-zinc-400 truncate">
                          Try: {rest.sampleDishes.slice(0, 2).map((d) => d.name).join(", ")}
                        </p>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-zinc-900 text-zinc-400 text-xs py-8 px-4 sm:px-6 mt-12">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <p className="text-white font-extrabold text-sm">
              Twiggy Genie · India AI Open Round 2
            </p>
            <p className="mt-1">
              Routes: <code className="text-orange-400">/</code> ·{" "}
              <code className="text-orange-400">/restaurants/[id]</code> ·{" "}
              <code className="text-orange-400">/genie</code> ·{" "}
              <code className="text-orange-400">/cart</code> ·{" "}
              <code className="text-orange-400">/orders</code> ·{" "}
              <code className="text-orange-400">/profile</code> ·{" "}
              <code className="text-orange-400">/mcp</code>
            </p>
          </div>
          <Link
            href="/genie"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#fc8019] hover:bg-[#e06d0c] text-white font-bold text-xs transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Launch Twiggy Genie AI
          </Link>
        </div>
      </footer>

      {/* Floating Glowing Bottom-Right Button + Temporary Pop-up Nudge */}
      <div className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-2.5">
        {nudgeVisible && (
          <div className="animate-pop-in-up relative max-w-[270px] rounded-2xl bg-white border border-orange-200 shadow-2xl p-3 pr-8 text-left">
            <button
              type="button"
              aria-label="Dismiss tip"
              onClick={() => {
                setNudgeVisible(false);
                setNudgeDismissed(true);
              }}
              className="absolute top-2 right-2 w-5 h-5 rounded-full text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 flex items-center justify-center transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            <Link
              href={
                GENIE_NUDGES[nudgeIdx].prompt
                  ? `/genie?prompt=${encodeURIComponent(GENIE_NUDGES[nudgeIdx].prompt!)}`
                  : "/genie"
              }
              onClick={() => {
                setNudgeVisible(false);
                setNudgeDismissed(true);
              }}
              className="block group"
            >
              <p className="text-xs font-extrabold text-zinc-900 group-hover:text-[#fc8019] transition">
                {GENIE_NUDGES[nudgeIdx].title}
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                {GENIE_NUDGES[nudgeIdx].subtitle}
              </p>
              <span className="inline-block mt-1.5 text-[10px] font-bold text-[#fc8019]">
                Tap to try →
              </span>
            </Link>
            <div className="w-3 h-3 bg-white border-r border-b border-orange-200 rotate-45 absolute -bottom-1.5 right-8" />
          </div>
        )}

        <Link
          href="/genie"
          className="group flex items-center gap-2.5 pl-4 pr-5 py-3.5 rounded-full bg-gradient-to-r from-[#fc8019] via-orange-500 to-amber-500 text-white font-extrabold text-sm animate-genie-glow animate-float-slow hover:scale-105 transition"
          aria-label="Open Twiggy Genie AI"
        >
          <span className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </span>
          <span>Twiggy Genie AI</span>
        </Link>
      </div>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
  accent,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  accent?: "orange" | "green";
}) {
  const activeStyle =
    accent === "green"
      ? "bg-[#1ba672] text-white border-[#1ba672] shadow-sm"
      : accent === "orange"
        ? "bg-[#fc8019] text-white border-[#fc8019] shadow-sm"
        : "bg-zinc-900 text-white border-zinc-900 shadow-sm";

  return (
    <button
      type="button"
      onClick={onClick}
      className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
        active
          ? activeStyle
          : "bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
      }`}
    >
      {children}
    </button>
  );
}
