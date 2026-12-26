"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AlertTriangle, Sparkles, X } from "lucide-react";
import type {
  CartState,
  OrderRecord,
  PreviewData,
  UserProfile,
  UsualOrder,
} from "./types";

const TOKEN_STORAGE_KEY = "twiggy_genie_token";

export const EMPTY_CART: CartState = {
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

export interface ToastState {
  id: number;
  kind: "success" | "error" | "info";
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface AppContextValue {
  mounted: boolean;
  authChecked: boolean;
  user: UserProfile | null;
  token: string;
  city: string;
  setCity: (city: string) => void;
  cart: CartState;
  setCart: (cart: CartState) => void;
  preview: PreviewData | null;
  setPreview: (p: PreviewData | null) => void;
  orders: OrderRecord[];
  usual: UsualOrder | null;
  busyCart: boolean;
  authHeaders: Record<string, string>;
  refreshCartAndOrders: () => Promise<void>;
  handleAuthenticated: (user: UserProfile, token: string) => void;
  handleUserUpdated: (user: UserProfile) => void;
  handleLogout: () => Promise<void>;
  addDishToCart: (input: {
    dishId: string;
    dishName: string;
    restaurantName: string;
    price: number;
    replaceCart?: boolean;
  }) => Promise<{ ok: boolean; needsAuth?: boolean }>;
  updateCartQty: (dishId: string, qty: number) => Promise<void>;
  clearCart: () => Promise<void>;
  previewOrder: () => Promise<PreviewData | null>;
  confirmOrder: (
    confirmationId: string,
    acknowledgeHighValue: boolean
  ) => Promise<OrderRecord | null>;
  cancelOrder: (orderId: string) => Promise<boolean>;
  updateOrderInList: (updated: OrderRecord) => void;
  saveProfile: (patch: Partial<UserProfile>) => Promise<boolean>;
  showToast: (t: Omit<ToastState, "id">) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string>("");
  const [city, setCity] = useState<string>("Bengaluru");
  const [cart, setCart] = useState<CartState>(EMPTY_CART);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [usual, setUsual] = useState<UsualOrder | null>(null);
  const [busyCart, setBusyCart] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const authHeaders = useMemo<Record<string, string>>(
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

  // Hydrate auth on mount
  useEffect(() => {
    setMounted(true);
    const saved =
      typeof window !== "undefined"
        ? window.localStorage.getItem(TOKEN_STORAGE_KEY) ?? ""
        : "";
    (async () => {
      try {
        const res = await fetch("/api/auth/me", {
          headers: saved ? { Authorization: `Bearer ${saved}` } : {},
        });
        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
          setToken(saved);
          if (data.user?.city) setCity(data.user.city);
        } else if (saved) {
          window.localStorage.removeItem(TOKEN_STORAGE_KEY);
        }
      } catch {
        // Stay guest
      } finally {
        setAuthChecked(true);
      }
    })();
  }, []);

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
      // Ignore transient errors
    }
  }, [user, authHeaders]);

  useEffect(() => {
    void refreshCartAndOrders();
  }, [refreshCartAndOrders]);

  const handleAuthenticated = useCallback(
    (u: UserProfile, t: string) => {
      setUser(u);
      setToken(t);
      if (u.city) setCity(u.city);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(TOKEN_STORAGE_KEY, t);
      }
      showToast({
        kind: "success",
        title: `Welcome, ${u.name}!`,
        message: `Guardrails active: ${u.diet} · ${u.city}.`,
      });
    },
    [showToast]
  );

  const handleUserUpdated = useCallback((u: UserProfile) => {
    setUser(u);
    if (u.city) setCity(u.city);
  }, []);

  const handleLogout = useCallback(async () => {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).catch(() => {});
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
    setUser(null);
    setToken("");
    setCart(EMPTY_CART);
    setOrders([]);
    setUsual(null);
    setPreview(null);
    showToast({
      kind: "info",
      title: "Signed out",
      message: "You can keep browsing restaurants as a guest.",
    });
  }, [token, showToast]);

  const addDishToCart = useCallback(
    async (input: {
      dishId: string;
      dishName: string;
      restaurantName: string;
      price: number;
      replaceCart?: boolean;
    }): Promise<{ ok: boolean; needsAuth?: boolean }> => {
      if (!user) {
        showToast({
          kind: "info",
          title: "Sign in to order",
          message: "Log in or click Try Instant Demo to add dishes with safety guardrails.",
        });
        return { ok: false, needsAuth: true };
      }

      setBusyCart(true);
      try {
        const res = await fetch("/api/cart", {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({
            dishId: input.dishId,
            quantity: 1,
            replaceCart: Boolean(input.replaceCart),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          const code = data?.error?.code;
          if (code === "CART_RESTAURANT_MISMATCH") {
            showToast({
              kind: "error",
              title: "Different restaurant in cart",
              message: `Replace items from ${cart.restaurant?.name ?? "another restaurant"} with ${input.restaurantName}?`,
              actionLabel: "Replace Cart",
              onAction: () => {
                void addDishToCart({ ...input, replaceCart: true });
              },
            });
            return { ok: false };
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
          return { ok: false };
        }

        setCart(data as CartState);
        setPreview(null);
        showToast({
          kind: "success",
          title: `Added ${input.dishName}`,
          message: `From ${input.restaurantName} · ₹${input.price}`,
        });
        return { ok: true };
      } finally {
        setBusyCart(false);
      }
    },
    [user, authHeaders, cart.restaurant?.name, showToast]
  );

  const updateCartQty = useCallback(
    async (dishId: string, qty: number) => {
      if (!user) return;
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
    },
    [user, authHeaders]
  );

  const clearCart = useCallback(async () => {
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
  }, [user, authHeaders]);

  const previewOrder = useCallback(async (): Promise<PreviewData | null> => {
    if (!user) return null;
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
        return null;
      }
      setPreview(data as PreviewData);
      return data as PreviewData;
    } finally {
      setBusyCart(false);
    }
  }, [user, authHeaders, showToast]);

  const confirmOrder = useCallback(
    async (
      confirmationId: string,
      acknowledgeHighValue: boolean
    ): Promise<OrderRecord | null> => {
      if (!user) return null;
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
          return null;
        }
        setPreview(null);
        await refreshCartAndOrders();
        showToast({
          kind: "success",
          title: "Order Placed!",
          message: `${data.order.restaurantName} · ₹${data.order.total}`,
        });
        return data.order as OrderRecord;
      } finally {
        setBusyCart(false);
      }
    },
    [user, authHeaders, refreshCartAndOrders, showToast]
  );

  const cancelOrder = useCallback(
    async (orderId: string): Promise<boolean> => {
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
        return true;
      }
      return false;
    },
    [authHeaders, refreshCartAndOrders, showToast]
  );

  const updateOrderInList = useCallback((updated: OrderRecord) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
  }, []);

  const saveProfile = useCallback(
    async (patch: Partial<UserProfile>): Promise<boolean> => {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: authHeaders,
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        if (data.user.city) setCity(data.user.city);
        showToast({
          kind: "success",
          title: "Profile updated",
          message: `Guardrails active for ${data.user.diet} in ${data.user.city}.`,
        });
        return true;
      }
      return false;
    },
    [authHeaders, showToast]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      mounted,
      authChecked,
      user,
      token,
      city,
      setCity,
      cart,
      setCart,
      preview,
      setPreview,
      orders,
      usual,
      busyCart,
      authHeaders,
      refreshCartAndOrders,
      handleAuthenticated,
      handleUserUpdated,
      handleLogout,
      addDishToCart,
      updateCartQty,
      clearCart,
      previewOrder,
      confirmOrder,
      cancelOrder,
      updateOrderInList,
      saveProfile,
      showToast,
    }),
    [
      mounted,
      authChecked,
      user,
      token,
      city,
      cart,
      preview,
      orders,
      usual,
      busyCart,
      authHeaders,
      refreshCartAndOrders,
      handleAuthenticated,
      handleUserUpdated,
      handleLogout,
      addDishToCart,
      updateCartQty,
      clearCart,
      previewOrder,
      confirmOrder,
      cancelOrder,
      updateOrderInList,
      saveProfile,
      showToast,
    ]
  );

  // Prevent browser-extension hydration mismatches (`fdprocessedid`) across every page
  if (!mounted) {
    return (
      <div className="min-h-screen bg-[#f8f8fa] flex flex-col">
        <div className="h-16 bg-white border-b border-zinc-200/80" />
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
          <div className="h-44 rounded-3xl bg-zinc-200/70 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <AppContext.Provider value={value}>
      {children}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[80] max-w-md w-[calc(100%-2rem)]">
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
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
