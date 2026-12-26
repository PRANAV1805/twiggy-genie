"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { AppNavbar } from "@/components/AppNavbar";

export default function CartPage() {
  const router = useRouter();
  const {
    authChecked,
    user,
    cart,
    preview,
    busyCart,
    updateCartQty,
    clearCart,
    previewOrder,
    confirmOrder,
  } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-[#f8f8fa]">
      <AppNavbar />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 hover:text-[#fc8019]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Continue Browsing
          </Link>
          {user && cart.items.length > 0 && (
            <button
              type="button"
              disabled={busyCart}
              onClick={() => void clearCart()}
              className="text-xs font-semibold text-zinc-500 hover:text-red-600 inline-flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear cart
            </button>
          )}
        </div>

        <h1 className="text-2xl font-extrabold text-zinc-900 flex items-center gap-2.5">
          <ShoppingBag className="w-6 h-6 text-[#fc8019]" />
          Your Cart
        </h1>

        {!authChecked ? (
          <div className="h-48 rounded-3xl bg-zinc-200/70 animate-pulse" />
        ) : !user ? (
          <div className="bg-white rounded-3xl border border-zinc-200 p-12 text-center space-y-3">
            <div className="text-5xl">🔒</div>
            <p className="font-extrabold text-lg text-zinc-900">
              Sign in to view your cart
            </p>
            <p className="text-xs text-zinc-500">
              Every cart is strictly isolated per authenticated user.
            </p>
            <Link
              href="/login?next=/cart"
              className="inline-block mt-2 px-6 py-2.5 rounded-xl bg-[#fc8019] hover:bg-[#e06d0c] text-white text-sm font-bold"
            >
              Sign In / Instant Demo
            </Link>
          </div>
        ) : cart.items.length === 0 ? (
          <div className="bg-white rounded-3xl border border-zinc-200 p-12 text-center space-y-3">
            <div className="text-5xl">🛍️</div>
            <p className="font-extrabold text-lg text-zinc-900">Your cart is empty</p>
            <p className="text-xs text-zinc-500">
              Browse restaurants manually or let Twiggy Genie AI build a safe order for you.
            </p>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <Link
                href="/"
                className="px-5 py-2.5 rounded-xl border border-zinc-300 text-xs font-bold hover:bg-zinc-50"
              >
                Browse Restaurants
              </Link>
              <Link
                href="/genie"
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#fc8019] to-amber-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md"
              >
                <Sparkles className="w-4 h-4" />
                Ask Twiggy Genie AI
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
            {/* Items Column */}
            <div className="space-y-4">
              {cart.restaurant && (
                <Link
                  href={`/restaurants/${cart.restaurant.id}`}
                  className="bg-white rounded-2xl p-4 border border-zinc-200 hover:border-[#fc8019] flex items-center justify-between transition shadow-sm"
                >
                  <div>
                    <p className="font-extrabold text-base text-zinc-900">
                      {cart.restaurant.name}
                    </p>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      {cart.restaurant.cuisine} · {cart.restaurant.city}
                      {cart.estimatedEtaMinutes
                        ? ` · ~${cart.estimatedEtaMinutes} min`
                        : ""}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                      cart.restaurant.isOpen
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {cart.restaurant.isOpen ? "OPEN" : "CLOSED"}
                  </span>
                </Link>
              )}

              <div className="bg-white rounded-3xl border border-zinc-200 divide-y divide-zinc-100 shadow-sm">
                {cart.items.map((item) => (
                  <div
                    key={item.dishId}
                    className="p-4 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            item.vegType === "veg"
                              ? "bg-emerald-600"
                              : item.vegType === "egg"
                                ? "bg-amber-500"
                                : "bg-red-600"
                          }`}
                        />
                        <p className="text-sm font-bold text-zinc-900 truncate">
                          {item.name}
                        </p>
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5 pl-4">
                        ₹{item.price} each · Spice {item.spiceLevel}/5
                        {item.jainFriendly ? " · Jain" : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 border border-emerald-200 rounded-xl px-2 py-1 text-[#1ba672] font-bold text-xs">
                      <button
                        type="button"
                        disabled={busyCart}
                        onClick={() => void updateCartQty(item.dishId, item.quantity - 1)}
                        className="p-0.5 hover:bg-emerald-50 rounded"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-5 text-center">{item.quantity}</span>
                      <button
                        type="button"
                        disabled={busyCart}
                        onClick={() => void updateCartQty(item.dishId, item.quantity + 1)}
                        className="p-0.5 hover:bg-emerald-50 rounded"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="text-sm font-extrabold text-zinc-900 w-16 text-right">
                      ₹{item.lineTotal}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Bill & Checkout Column */}
            <aside className="space-y-4">
              <div className="bg-white rounded-3xl p-5 border border-zinc-200 space-y-2.5 text-sm shadow-sm">
                <p className="font-extrabold text-zinc-900 text-base mb-1">
                  Bill Details
                </p>
                <div className="flex justify-between text-zinc-600 text-xs">
                  <span>Item Total</span>
                  <span>₹{cart.subtotal}</span>
                </div>
                <div className="flex justify-between text-zinc-600 text-xs">
                  <span>Delivery Fee</span>
                  <span
                    className={
                      cart.deliveryFee === 0 ? "text-[#1ba672] font-bold" : ""
                    }
                  >
                    {cart.deliveryFee === 0 ? "FREE" : `₹${cart.deliveryFee}`}
                  </span>
                </div>
                {cart.subtotal < 499 && (
                  <p className="text-[11px] text-[#1ba672] bg-emerald-50 rounded-lg px-2.5 py-1.5">
                    Add ₹{499 - cart.subtotal} more for FREE delivery!
                  </p>
                )}
                <div className="border-t border-zinc-100 pt-3 flex justify-between font-extrabold text-base text-zinc-900">
                  <span>TO PAY</span>
                  <span>₹{cart.total}</span>
                </div>

                {cart.exceedsBudget && (
                  <div className="flex items-start gap-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>Above your default profile budget (₹{user.defaultBudget}).</span>
                  </div>
                )}

                {cart.requiresHighValueConfirm && (
                  <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>High-value guardrail:</strong> Orders above ₹2,000 require explicit second confirmation.
                    </span>
                  </div>
                )}

                {!preview ? (
                  <div className="pt-2 space-y-2">
                    <button
                      type="button"
                      disabled={busyCart}
                      onClick={() => void previewOrder()}
                      className="w-full py-3 rounded-2xl bg-[#fc8019] hover:bg-[#e06d0c] disabled:opacity-60 text-white font-extrabold text-sm shadow-md transition"
                    >
                      {busyCart
                        ? "Checking guardrails..."
                        : `Proceed to Checkout · ₹${cart.total}`}
                    </button>
                    <p className="text-[11px] text-zinc-500 flex items-center justify-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#1ba672]" />
                      Generates verified confirmation ID
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 bg-orange-50 border-2 border-[#fc8019] rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#e06d0c]">
                        <CheckCircle2 className="w-4 h-4" />
                        Confirmation Ready
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-zinc-600">
                        <Clock className="w-3.5 h-3.5" />~{preview.estimatedEtaMinutes} min
                      </span>
                    </div>
                    <p className="text-[11px] font-mono bg-white px-2.5 py-1.5 rounded-lg border border-orange-200 text-zinc-700 break-all">
                      {preview.confirmationId}
                    </p>
                    <p className="text-[11px] text-zinc-600">
                      Delivering to: <strong>{preview.deliveryAddress}</strong>
                    </p>
                    <button
                      type="button"
                      disabled={busyCart}
                      onClick={async () => {
                        const order = await confirmOrder(
                          preview.confirmationId,
                          preview.requiresHighValueConfirm
                        );
                        if (order) {
                          router.push(`/orders/${order.id}`);
                        }
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#1ba672] hover:bg-[#158f61] disabled:opacity-60 text-white font-bold text-sm shadow-md transition"
                    >
                      {preview.requiresHighValueConfirm
                        ? `Re-confirm & Place · ₹${preview.total}`
                        : `Confirm & Place · ₹${preview.total}`}
                    </button>
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
