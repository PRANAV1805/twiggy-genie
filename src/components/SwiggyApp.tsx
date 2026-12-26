"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  Clock,
  Flame,
  LogOut,
  MapPin,
  Package,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  User,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { CartDrawer } from "./CartDrawer";
import { CustomSelect, type SelectOption } from "./CustomSelect";
import {
  CUISINE_LIST,
  getCuisineVisual,
  getRestaurantPromoBadge,
} from "./foodVisuals";
import { GenieDrawer } from "./GenieDrawer";
import { AuthModal, ProfileModal } from "./Modals";
import { OrdersDrawer } from "./OrdersDrawer";
import { OrderTracker } from "./OrderTracker";
import { RestaurantMenuModal } from "./RestaurantMenuModal";
import {
  type CartState,
  type MenuDish,
  type OrderRecord,
  type PreviewData,
  type RestaurantSummary,
  type UserProfile,
  type UsualOrder,
} from "./types";

const CITY_OPTIONS: SelectOption[] = [
  { value: "Bengaluru", label: "Bengaluru", subtitle: "Indiranagar · 20 restaurants", icon: "🌆" },
  { value: "Mumbai", label: "Mumbai", subtitle: "Bandra West · 20 restaurants", icon: "🌊" },
  { value: "Delhi", label: "Delhi", subtitle: "Connaught Place · 20 restaurants", icon: "🏛️" },
  { value: "Hyderabad", label: "Hyderabad", subtitle: "Jubilee Hills · 20 restaurants", icon: "🕌" },
  { value: "Chennai", label: "Chennai", subtitle: "T. Nagar · 20 restaurants", icon: "🌴" },
  { value: "Pune", label: "Pune", subtitle: "Koregaon Park · 20 restaurants", icon: "⛰️" },
];

const SORT_OPTIONS: SelectOption[] = [
  { value: "relevance", label: "Relevance", subtitle: "Best match for you", icon: "✨" },
  { value: "eta", label: "Fastest Delivery", subtitle: "Lowest prep + travel ETA", icon: "⚡" },
  { value: "rating", label: "Rating: High to Low", subtitle: "Top-rated kitchens first", icon: "⭐" },
  { value: "price", label: "Price: Low to High", subtitle: "Budget-friendly picks first", icon: "💰" },
];

const EMPTY_CART: CartState = {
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

type SortMode = "relevance" | "eta" | "rating" | "price";

interface ToastState {
  id: number;
  kind: "success" | "error" | "info";
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface SwiggyAppProps {
  user: UserProfile | null;
  token: string;
  onAuthenticated: (user: UserProfile, token: string) => void;
  onUserUpdated: (user: UserProfile) => void;
  onLogout: () => Promise<void>;
}

export function SwiggyApp({
  user,
  token,
  onAuthenticated,
  onUserUpdated,
  onLogout,
}: SwiggyAppProps) {
  const [city, setCity] = useState<string>(user?.city ?? "Bengaluru");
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
  const [activeRestaurantId, setActiveRestaurantId] = useState<string | null>(null);

  const [cart, setCart] = useState<CartState>(EMPTY_CART);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [usual, setUsual] = useState<UsualOrder | null>(null);
  const [busyCart, setBusyCart] = useState(false);

  const [cartOpen, setCartOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [genieOpen, setGenieOpen] = useState(false);
  const [geniePrompt, setGeniePrompt] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Temporary "Try Twiggy Genie AI" pop-up nudge above the floating button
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
    if (genieOpen || nudgeDismissed) {
      setNudgeVisible(false);
      return;
    }

    let hideTimer: number | undefined;
    let nextTimer: number | undefined;

    const showCycle = (index: number) => {
      setNudgeIdx(index % GENIE_NUDGES.length);
      setNudgeVisible(true);
      // Auto-hide after 7 seconds
      hideTimer = window.setTimeout(() => {
        setNudgeVisible(false);
        // Re-appear with the next tip after 18 seconds (stops cycling after full pass)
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
  }, [genieOpen, nudgeDismissed, GENIE_NUDGES.length]);

  const authHeaders = useMemo(
    () => ({
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [token]
  );

  const showToast = useCallback((t: Omit<ToastState, "id">) => {
    const id = Date.now();
    setToast({ ...t, id });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, t.onAction ? 8000 : 4000);
  }, []);

  useEffect(() => {
    if (user?.city) {
      setCity(user.city);
    }
  }, [user?.city]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(searchInput.trim()), 260);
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

  const refreshCartAndOrders = useCallback(async () => {
    if (!user) {
      setCart(EMPTY_CART);
      setOrders([]);
      setUsual(null);
      setPreview(null);
      return;
    }
    try {
      const [cRes, oRes] = await Promise.all([
        fetch("/api/cart", { headers: authHeaders }),
        fetch("/api/orders", { headers: authHeaders }),
      ]);
      if (cRes.ok) setCart(await cRes.json());
      if (oRes.ok) {
        const data = await oRes.json();
        setOrders(data.orders ?? []);
        setUsual(data.usualOrder ?? null);
      }
    } catch {
      // Ignore transient poll errors
    }
  }, [user, authHeaders]);

  useEffect(() => {
    void refreshCartAndOrders();
  }, [refreshCartAndOrders]);

  const sortedRestaurants = useMemo(() => {
    const copy = [...restaurants];
    copy.sort((a, b) => {
      // Keep open restaurants above closed restaurants in default views
      if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
      if (sortMode === "eta") return a.fastestEtaMinutes - b.fastestEtaMinutes;
      if (sortMode === "rating") return b.rating - a.rating;
      if (sortMode === "price") return a.minDishPrice - b.minDishPrice;
      return b.rating - a.rating;
    });
    return copy;
  }, [restaurants, sortMode]);

  const activeRestaurantName = useMemo(() => {
    if (!activeRestaurantId) return null;
    return restaurants.find((r) => r.id === activeRestaurantId)?.name ?? null;
  }, [activeRestaurantId, restaurants]);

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

  function openGenieWithPrompt(prompt?: string) {
    setGeniePrompt(prompt ?? null);
    setGenieOpen(true);
  }

  async function handleAddDish(
    dish: MenuDish,
    restaurantName: string,
    replaceCart = false
  ) {
    if (!user) {
      setAuthOpen(true);
      showToast({
        kind: "info",
        title: "Sign in to order",
        message: "Use Instant Demo or create an account to add items with safety guardrails.",
      });
      return;
    }

    setBusyCart(true);
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ dishId: dish.id, quantity: 1, replaceCart }),
      });
      const data = await res.json();
      if (!res.ok) {
        const code = data?.error?.code;
        if (code === "CART_RESTAURANT_MISMATCH") {
          showToast({
            kind: "error",
            title: "Different restaurant in cart",
            message: `Replace items from ${cart.restaurant?.name ?? "another restaurant"} with ${restaurantName}?`,
            actionLabel: "Replace Cart",
            onAction: () => {
              void handleAddDish(dish, restaurantName, true);
            },
          });
          return;
        }
        showToast({
          kind: "error",
          title:
            code === "ALLERGEN_VIOLATION"
              ? "Blocked by Allergen Guardrail"
              : code === "DIET_VIOLATION"
                ? "Blocked by Diet Guardrail"
                : code === "RESTAURANT_CLOSED"
                  ? "Restaurant Closed"
                  : "Could not add dish",
          message: data?.error?.message ?? "Please choose a safe alternative.",
        });
        return;
      }

      setCart(data as CartState);
      setPreview(null);
      showToast({
        kind: "success",
        title: `Added ${dish.name}`,
        message: `From ${restaurantName} · ₹${dish.price}`,
      });
    } finally {
      setBusyCart(false);
    }
  }

  async function handleUpdateQty(dishId: string, qty: number) {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    setBusyCart(true);
    try {
      const res = await fetch("/api/cart", {
        method: "PATCH",
        headers: authHeaders,
        body: JSON.stringify({ dishId, quantity: qty }),
      });
      if (res.ok) {
        setCart(await res.json());
        setPreview(null);
      }
    } finally {
      setBusyCart(false);
    }
  }

  async function handleClearCart() {
    if (!user) return;
    setBusyCart(true);
    try {
      const res = await fetch("/api/cart", {
        method: "DELETE",
        headers: authHeaders,
      });
      if (res.ok) {
        setCart(await res.json());
        setPreview(null);
      }
    } finally {
      setBusyCart(false);
    }
  }

  async function handlePreviewOrder() {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    setBusyCart(true);
    try {
      const res = await fetch("/api/orders/preview", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast({
          kind: "error",
          title: "Cannot preview order",
          message: data?.error?.message ?? "Check your cart items.",
        });
        return;
      }
      setPreview(data as PreviewData);
    } finally {
      setBusyCart(false);
    }
  }

  async function handleConfirmOrder(
    confirmationId: string,
    acknowledgeHighValue: boolean
  ) {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    setBusyCart(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ confirmationId, acknowledgeHighValue }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast({
          kind: "error",
          title: "Order blocked",
          message: data?.error?.message ?? "Could not place order.",
        });
        return;
      }
      setPreview(null);
      setCartOpen(false);
      await refreshCartAndOrders();
      showToast({
        kind: "success",
        title: `Order Placed!`,
        message: `${data.order.restaurantName} · ₹${data.order.total}`,
        actionLabel: "Track Live",
        onAction: () => setOrdersOpen(true),
      });
    } finally {
      setBusyCart(false);
    }
  }

  async function handleCancelOrder(orderId: string) {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: "DELETE",
      headers: authHeaders,
    });
    if (res.ok) {
      await refreshCartAndOrders();
      showToast({
        kind: "info",
        title: "Order cancelled",
        message: `Order ${orderId} has been cancelled.`,
      });
    }
  }

  async function handleSaveProfile(patch: Partial<UserProfile>) {
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: authHeaders,
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      onUserUpdated(data.user);
      if (data.user.city) setCity(data.user.city);
      showToast({
        kind: "success",
        title: "Profile updated",
        message: `Guardrails active for ${data.user.diet} in ${data.user.city}.`,
      });
    }
  }

  const handleOrderUpdated = useCallback((updated: OrderRecord) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#f8f8fa]">
      {/* Sticky Swiggy-Style Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-zinc-200/80 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3 sm:gap-5">
          {/* Logo */}
          <button
            type="button"
            onClick={clearAllFilters}
            className="flex items-center gap-2 shrink-0 group"
          >
            <div className="w-10 h-10 rounded-2xl bg-[#fc8019] text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div className="text-left hidden sm:block">
              <span className="text-lg font-extrabold tracking-tight text-zinc-900 leading-none block">
                Twiggy
              </span>
              <span className="text-[10px] font-bold text-[#fc8019] tracking-wide uppercase">
                + Genie AI
              </span>
            </div>
          </button>

          {/* Custom Location Dropdown */}
          <div className="border-r border-zinc-200/80 pr-2 sm:pr-3 shrink-0">
            <CustomSelect
              value={city}
              onChange={setCity}
              options={CITY_OPTIONS}
              variant="header"
              eyebrow="Deliver to"
              menuTitle="Choose your city"
              leadingIcon={
                <span className="w-8 h-8 rounded-xl bg-orange-50 text-[#fc8019] flex items-center justify-center">
                  <MapPin className="w-4 h-4" />
                </span>
              }
            />
          </div>

          {/* Search Input */}
          <div className="relative flex-1 max-w-md hidden lg:block">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search for restaurants, biryani, dosa..."
              className="w-full pl-10 pr-8 py-2 text-sm rounded-xl bg-zinc-100 border border-transparent focus:bg-white focus:border-[#fc8019] focus:outline-none transition"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Right Actions */}
          <div className="ml-auto flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Navbar Twiggy Genie AI CTA */}
            <button
              type="button"
              onClick={() => openGenieWithPrompt()}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-full bg-gradient-to-r from-[#fc8019] to-amber-500 hover:from-[#e06d0c] hover:to-amber-600 text-white text-xs sm:text-sm font-extrabold shadow-md transition"
            >
              <Sparkles className="w-4 h-4" />
              <span className="hidden sm:inline">Twiggy Genie AI</span>
              <span className="sm:hidden">Genie</span>
            </button>

            {user && (
              <button
                type="button"
                onClick={() => setOrdersOpen(true)}
                className="relative p-2 sm:px-3 sm:py-2 rounded-xl text-zinc-700 hover:bg-zinc-100 text-xs font-bold inline-flex items-center gap-1.5 transition"
                title="Orders"
              >
                <Package className="w-4 h-4" />
                <span className="hidden lg:inline">Orders</span>
                {activeOrders.length > 0 && (
                  <span className="w-2 h-2 rounded-full bg-[#1ba672] animate-ping absolute top-1.5 right-1.5" />
                )}
              </button>
            )}

            {user ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  className="p-2 sm:px-3 sm:py-2 rounded-xl text-zinc-700 hover:bg-zinc-100 text-xs font-bold inline-flex items-center gap-1.5 transition"
                  title="Edit diet & allergen profile"
                >
                  <User className="w-4 h-4" />
                  <span className="hidden lg:inline max-w-[90px] truncate">
                    {user.name.split(" ")[0]}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void onLogout()}
                  className="p-2 rounded-xl text-zinc-400 hover:text-red-500 hover:bg-red-50 transition"
                  title="Log out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="px-3 py-2 rounded-xl border border-zinc-200 hover:border-[#fc8019] text-xs font-bold text-zinc-800 inline-flex items-center gap-1.5 transition"
              >
                <User className="w-4 h-4" />
                <span className="hidden sm:inline">Sign In</span>
              </button>
            )}

            {/* Cart Button */}
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className={`px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition ${
                cart.itemCount > 0
                  ? "bg-[#1ba672] hover:bg-[#158f61] text-white shadow-md"
                  : "bg-zinc-100 hover:bg-zinc-200 text-zinc-800"
              }`}
            >
              <ShoppingBag className="w-4 h-4" />
              <span>{cart.itemCount > 0 ? `${cart.itemCount} · ₹${cart.total}` : "Cart"}</span>
            </button>
          </div>
        </div>

        {/* Mobile & Tablet Search Bar */}
        <div className="px-4 pb-3 lg:hidden">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search restaurants or dishes..."
              className="w-full pl-9 pr-4 py-2 text-sm rounded-xl bg-zinc-100 focus:bg-white focus:ring-2 focus:ring-[#fc8019] focus:outline-none"
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-8">
        {/* Compact Hero Banner + Genie Callout */}
        <section className="rounded-3xl bg-gradient-to-br from-[#18181b] via-[#271b14] to-[#421f08] text-white p-6 sm:p-9 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-[0_20px_50px_-20px_rgba(252,128,25,0.35)] overflow-hidden relative border border-white/10">
          {/* Ambient radial glow */}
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
              Browse manually like your favourite delivery app — or tap{" "}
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
            <button
              type="button"
              onClick={() => openGenieWithPrompt()}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-[#fc8019] to-amber-500 hover:from-[#e06d0c] hover:to-amber-600 text-white font-extrabold text-sm shadow-lg shadow-orange-950/40 transition"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              Ask Twiggy Genie AI
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm border border-white/20 backdrop-blur-sm transition"
              >
                Sign In / Instant Demo
              </button>
            )}
          </div>
          <div className="pointer-events-none select-none hidden lg:block text-[120px] opacity-20 absolute -right-2 -bottom-6 rotate-6">
            🍛
          </div>
        </section>

        {/* Live SSE Active Order Strip (G3) */}
        {activeOrders.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-zinc-900">
                Live Order Status
              </h2>
              <button
                type="button"
                onClick={() => setOrdersOpen(true)}
                className="text-xs font-bold text-[#fc8019] hover:underline"
              >
                View all orders
              </button>
            </div>
            <div className="grid md:grid-cols-2 gap-3">
              {activeOrders.slice(0, 2).map((o) => (
                <OrderTracker
                  key={o.id}
                  order={o}
                  token={token}
                  onOrderUpdated={handleOrderUpdated}
                  onCancel={handleCancelOrder}
                />
              ))}
            </div>
          </section>
        )}

        {/* G2 Preference Memory Card */}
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
            <button
              type="button"
              onClick={() =>
                openGenieWithPrompt(
                  `Reorder my usual from ${usual.restaurantName}: ${usual.items
                    .map((i) => `${i.quantity} ${i.name}`)
                    .join(", ")}`
                )
              }
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shrink-0 transition"
            >
              Reorder via Genie AI
            </button>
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

        {/* Swiggy-Style Filter Chips */}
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

          {/* Restaurant Grid */}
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
                <button
                  type="button"
                  onClick={() =>
                    openGenieWithPrompt(
                      `Find me the best safe food option in ${city}${
                        debouncedQuery ? ` similar to ${debouncedQuery}` : ""
                      }`
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-[#fc8019] text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Ask Genie AI
                </button>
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
                  <button
                    key={rest.id}
                    type="button"
                    onClick={() => setActiveRestaurantId(rest.id)}
                    className={`text-left group focus:outline-none transition duration-200 hover:-translate-y-1 ${
                      !rest.isOpen ? "opacity-80" : ""
                    }`}
                  >
                    {/* Card Artwork */}
                    <div
                      className={`relative h-44 rounded-3xl overflow-hidden bg-gradient-to-br ${visual.gradient} ring-1 ring-black/5 shadow-sm group-hover:shadow-[0_16px_32px_-12px_rgba(0,0,0,0.28)] transition ${
                        !rest.isOpen ? "grayscale" : ""
                      }`}
                    >
                      <div className="pointer-events-none absolute -top-8 -right-8 w-28 h-28 rounded-full bg-white/15 blur-xl" />
                      <div className="absolute inset-0 flex items-center justify-center text-7xl drop-shadow-lg group-hover:scale-110 transition duration-300">
                        {visual.emoji}
                      </div>

                      {/* Subtle dark bottom scrim for promo ribbon */}
                      <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />

                      {/* Top pills */}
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

                      {/* Promo / Closed label */}
                      <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2">
                        <span className="text-white font-black text-sm tracking-tight drop-shadow">
                          {rest.isOpen ? promo : "CURRENTLY CLOSED"}
                        </span>
                      </div>
                    </div>

                    {/* Details */}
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
                  </button>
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
              120 restaurants · 3,000 dishes · Streamable HTTP MCP server at{" "}
              <code className="text-orange-400">/mcp</code> · Eval token API at{" "}
              <code className="text-orange-400">POST /api/eval/token</code>
            </p>
          </div>
          <button
            type="button"
            onClick={() => openGenieWithPrompt()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#fc8019] hover:bg-[#e06d0c] text-white font-bold text-xs transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Launch Twiggy Genie AI
          </button>
        </div>
      </footer>

      {/* Floating Glowing Bottom-Right "Twiggy Genie AI" Button + Temporary Pop-up Nudge */}
      {!genieOpen && (
        <div className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-2.5">
          {nudgeVisible && (
            <div className="animate-pop-in-up relative max-w-[270px] rounded-2xl bg-white border border-orange-200 shadow-2xl p-3 pr-8 text-left">
              <button
                type="button"
                aria-label="Dismiss tip"
                onClick={(e) => {
                  e.stopPropagation();
                  setNudgeVisible(false);
                  setNudgeDismissed(true);
                }}
                className="absolute top-2 right-2 w-5 h-5 rounded-full text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 flex items-center justify-center transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const chosen = GENIE_NUDGES[nudgeIdx];
                  setNudgeVisible(false);
                  setNudgeDismissed(true);
                  openGenieWithPrompt(chosen.prompt);
                }}
                className="text-left w-full group"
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
              </button>
              {/* Little speech-bubble pointer toward the FAB */}
              <div className="w-3 h-3 bg-white border-r border-b border-orange-200 rotate-45 absolute -bottom-1.5 right-8" />
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setNudgeVisible(false);
              openGenieWithPrompt();
            }}
            className="group flex items-center gap-2.5 pl-4 pr-5 py-3.5 rounded-full bg-gradient-to-r from-[#fc8019] via-orange-500 to-amber-500 text-white font-extrabold text-sm animate-genie-glow animate-float-slow hover:scale-105 transition"
            aria-label="Open Twiggy Genie AI"
          >
            <span className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </span>
            <span>Twiggy Genie AI</span>
          </button>
        </div>
      )}

      {/* Toast Notification (positioned cleanly below navbar so it never covers the FAB or auth modal buttons) */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[70] max-w-md w-[calc(100%-2rem)]">
          <div
            className={`rounded-2xl px-4 py-3 shadow-2xl border flex items-start justify-between gap-3 ${
              toast.kind === "error"
                ? "bg-red-950 text-white border-red-700"
                : toast.kind === "success"
                  ? "bg-zinc-900 text-white border-emerald-500/60"
                  : "bg-zinc-900 text-white border-orange-400/60"
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {toast.kind === "error" ? (
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#fc8019] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-extrabold">{toast.title}</p>
                <p className="text-[11px] text-zinc-300 mt-0.5">{toast.message}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    const fn = toast.onAction!;
                    setToast(null);
                    fn();
                  }}
                  className="text-[11px] font-extrabold bg-[#fc8019] hover:bg-[#e06d0c] text-white px-3 py-1 rounded-lg"
                >
                  {toast.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Restaurant Menu Modal */}
      {activeRestaurantId && (
        <RestaurantMenuModal
          restaurantId={activeRestaurantId}
          city={city}
          user={user}
          token={token}
          cart={cart}
          busyCart={busyCart}
          onClose={() => setActiveRestaurantId(null)}
          onAddDish={handleAddDish}
          onUpdateQty={handleUpdateQty}
          onOpenCart={() => {
            setActiveRestaurantId(null);
            setCartOpen(true);
          }}
          onAskGenieAboutRestaurant={(name) => {
            setActiveRestaurantId(null);
            openGenieWithPrompt(
              `Check the menu of ${name} and suggest the best safe dishes for me`
            );
          }}
        />
      )}

      {/* Slide-over Cart Drawer */}
      <CartDrawer
        open={cartOpen}
        cart={cart}
        preview={preview}
        busy={busyCart}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onClearCart={handleClearCart}
        onPreview={handlePreviewOrder}
        onConfirmOrder={handleConfirmOrder}
        onOpenGenie={() => openGenieWithPrompt()}
      />

      {/* Slide-over Orders Drawer */}
      <OrdersDrawer
        open={ordersOpen}
        orders={orders}
        token={token}
        onClose={() => setOrdersOpen(false)}
        onOrderUpdated={handleOrderUpdated}
        onCancelOrder={handleCancelOrder}
        onReorderViaGenie={(order) =>
          openGenieWithPrompt(
            `Reorder from ${order.restaurantName}: ${order.items
              .map((i) => `${i.quantity} ${i.name}`)
              .join(", ")}`
          )
        }
      />

      {/* Slide-over Twiggy Genie AI Chat Drawer */}
      <GenieDrawer
        open={genieOpen}
        initialPrompt={geniePrompt}
        activeRestaurantName={activeRestaurantName}
        user={user}
        token={token}
        usual={usual}
        onClose={() => {
          setGenieOpen(false);
          setGeniePrompt(null);
        }}
        onNeedAuth={() => setAuthOpen(true)}
        onCartUpdated={setCart}
        onPreviewUpdated={setPreview}
        onOrderPlaced={() => {
          void refreshCartAndOrders();
        }}
        onOrderUpdated={handleOrderUpdated}
        onCancelOrder={handleCancelOrder}
        onConfirmPreview={(id, ack) => void handleConfirmOrder(id, ack)}
        onOpenRestaurantMenu={(restaurantId) => {
          setGenieOpen(false);
          setActiveRestaurantId(restaurantId);
        }}
        onQuickAddDish={async (dishId, dishName, restaurantName, price) => {
          await handleAddDish(
            {
              id: dishId,
              restaurantId: "",
              name: dishName,
              price,
              vegType: "veg",
              jainFriendly: false,
              spiceLevel: 3,
              allergens: [],
              prepMinutes: 15,
              etaMinutes: 25,
              rating: 4.0,
              safeForUser: true,
              blockedReasons: [],
            },
            restaurantName
          );
        }}
      />

      {/* Sign In / Instant Demo Modal */}
      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(u, t) => {
          onAuthenticated(u, t);
          setCity(u.city);
          showToast({
            kind: "success",
            title: `Welcome, ${u.name}!`,
            message: `Safety profile active: ${u.diet} · ${u.city}.`,
          });
        }}
      />

      {/* Profile Settings Modal */}
      {user && (
        <ProfileModal
          open={profileOpen}
          user={user}
          onClose={() => setProfileOpen(false)}
          onSave={handleSaveProfile}
        />
      )}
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
