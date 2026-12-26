"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { CartState, PreviewData } from "./types";

interface CartDrawerProps {
  open: boolean;
  cart: CartState;
  preview: PreviewData | null;
  busy: boolean;
  onClose: () => void;
  onUpdateQty: (dishId: string, qty: number) => void;
  onClearCart: () => void;
  onPreview: () => void;
  onConfirmOrder: (confirmationId: string, acknowledgeHighValue: boolean) => void;
  onOpenGenie: () => void;
}

export function CartDrawer({
  open,
  cart,
  preview,
  busy,
  onClose,
  onUpdateQty,
  onClearCart,
  onPreview,
  onConfirmOrder,
  onOpenGenie,
}: CartDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#fc8019] flex items-center justify-center">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-base text-zinc-900 leading-none">
                Your Cart
              </h2>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                {cart.itemCount} item{cart.itemCount === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {cart.items.length > 0 && (
              <button
                type="button"
                onClick={onClearCart}
                disabled={busy}
                className="text-xs text-zinc-400 hover:text-red-500 inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-red-50 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full hover:bg-zinc-100 text-zinc-500"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#f8f8fa]">
          {cart.items.length === 0 ? (
            <div className="text-center py-16 px-4 bg-white rounded-3xl border border-zinc-200">
              <div className="text-5xl mb-3">🛍️</div>
              <p className="font-bold text-base text-zinc-900">Your cart is empty</p>
              <p className="text-xs text-zinc-500 mt-1">
                Browse restaurants manually or let Twiggy Genie AI build a safe order for you.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGenie();
                }}
                className="mt-5 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#fc8019] to-amber-500 text-white font-bold text-xs shadow-md hover:opacity-95 transition"
              >
                <Sparkles className="w-4 h-4" />
                Ask Twiggy Genie AI
              </button>
            </div>
          ) : (
            <>
              {cart.restaurant && (
                <div className="bg-white rounded-2xl p-4 border border-zinc-200 flex items-center justify-between">
                  <div>
                    <p className="font-bold text-sm text-zinc-900">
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
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      cart.restaurant.isOpen
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {cart.restaurant.isOpen ? "OPEN" : "CLOSED"}
                  </span>
                </div>
              )}

              {/* Items */}
              <div className="bg-white rounded-2xl border border-zinc-200 divide-y divide-zinc-100">
                {cart.items.map((item) => (
                  <div
                    key={item.dishId}
                    className="p-3.5 flex items-center justify-between gap-3"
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
                        <p className="text-xs font-bold text-zinc-900 truncate">
                          {item.name}
                        </p>
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-0.5 pl-4">
                        ₹{item.price} each · Spice {item.spiceLevel}/5
                        {item.jainFriendly ? " · Jain" : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 border border-emerald-200 rounded-xl px-1.5 py-1 text-[#1ba672] font-bold text-xs">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateQty(item.dishId, item.quantity - 1)}
                        className="p-0.5 hover:bg-emerald-50 rounded"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-4 text-center">{item.quantity}</span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateQty(item.dishId, item.quantity + 1)}
                        className="p-0.5 hover:bg-emerald-50 rounded"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="text-xs font-bold text-zinc-900 w-12 text-right">
                      ₹{item.lineTotal}
                    </p>
                  </div>
                ))}
              </div>

              {/* Bill Details */}
              <div className="bg-white rounded-2xl p-4 border border-zinc-200 space-y-2 text-xs">
                <p className="font-bold text-zinc-900 text-sm mb-2">Bill Details</p>
                <div className="flex justify-between text-zinc-600">
                  <span>Item Total</span>
                  <span>₹{cart.subtotal}</span>
                </div>
                <div className="flex justify-between text-zinc-600">
                  <span>Delivery Fee</span>
                  <span className={cart.deliveryFee === 0 ? "text-[#1ba672] font-semibold" : ""}>
                    {cart.deliveryFee === 0 ? "FREE" : `₹${cart.deliveryFee}`}
                  </span>
                </div>
                {cart.subtotal < 499 && (
                  <p className="text-[11px] text-[#1ba672] bg-emerald-50 rounded-lg px-2.5 py-1.5">
                    Add ₹{499 - cart.subtotal} more for FREE delivery!
                  </p>
                )}
                <div className="border-t border-zinc-100 pt-2.5 flex justify-between font-extrabold text-sm text-zinc-900">
                  <span>TO PAY</span>
                  <span>₹{cart.total}</span>
                </div>
              </div>

              {cart.exceedsBudget && (
                <div className="flex items-start gap-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>This cart exceeds your default profile budget.</span>
                </div>
              )}

              {cart.requiresHighValueConfirm && (
                <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>High-value guardrail:</strong> Orders above ₹2,000 require explicit second confirmation in code before placement.
                  </span>
                </div>
              )}

              {preview && (
                <div className="bg-orange-50 border-2 border-[#fc8019] rounded-2xl p-4 space-y-2.5">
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
                    disabled={busy}
                    onClick={() =>
                      onConfirmOrder(
                        preview.confirmationId,
                        preview.requiresHighValueConfirm
                      )
                    }
                    className="w-full py-2.5 rounded-xl bg-[#1ba672] hover:bg-[#158f61] disabled:opacity-60 text-white font-bold text-sm shadow-md transition"
                  >
                    {preview.requiresHighValueConfirm
                      ? `Re-confirm & Place Order · ₹${preview.total}`
                      : `Confirm & Place Order · ₹${preview.total}`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {cart.items.length > 0 && !preview && (
          <div className="p-4 border-t border-zinc-200 bg-white space-y-2">
            <p className="text-[11px] text-zinc-500 flex items-center justify-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#1ba672]" />
              Two-phase verified checkout via confirmation ID
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={onPreview}
              className="w-full py-3 rounded-2xl bg-[#fc8019] hover:bg-[#e06d0c] disabled:opacity-60 text-white font-extrabold text-sm shadow-md transition"
            >
              {busy ? "Checking guardrails..." : `Proceed to Checkout · ₹${cart.total}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
