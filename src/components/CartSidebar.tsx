"use client";

import { AlertTriangle, CheckCircle2, Clock, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import type { CartState, PreviewData } from "./types";

interface CartSidebarProps {
  cart: CartState;
  preview: PreviewData | null;
  busy: boolean;
  onUpdateQty: (dishId: string, qty: number) => void;
  onClearCart: () => void;
  onPreview: () => void;
  onConfirmOrder: (confirmationId: string, acknowledgeHighValue: boolean) => void;
}

export function CartSidebar({
  cart,
  preview,
  busy,
  onUpdateQty,
  onClearCart,
  onPreview,
  onConfirmOrder,
}: CartSidebarProps) {
  return (
    <aside className="bg-white border-l border-zinc-200 flex flex-col h-full">
      <div className="p-4 border-b border-zinc-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShoppingBag className="w-4 h-4 text-orange-500" />
          <h2 className="font-semibold text-sm text-zinc-900">Live Cart</h2>
          {cart.itemCount > 0 && (
            <span className="text-[11px] font-semibold bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full">
              {cart.itemCount}
            </span>
          )}
        </div>
        {cart.items.length > 0 && (
          <button
            type="button"
            onClick={onClearCart}
            disabled={busy}
            className="text-xs text-zinc-400 hover:text-red-500 inline-flex items-center gap-1 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {cart.items.length === 0 ? (
          <div className="text-center py-12 text-zinc-400">
            <ShoppingBag className="w-10 h-10 mx-auto mb-2 opacity-30" />
            <p className="text-sm font-medium text-zinc-500">Your cart is empty</p>
            <p className="text-xs mt-1">
              Ask Genie to find dishes matching your diet &amp; budget.
            </p>
          </div>
        ) : (
          <>
            {cart.restaurant && (
              <div className="bg-orange-50/70 border border-orange-100 rounded-xl p-3">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-xs text-zinc-900">
                    {cart.restaurant.name}
                  </p>
                  <span
                    className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${
                      cart.restaurant.isOpen
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {cart.restaurant.isOpen ? "OPEN" : "CLOSED"}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  {cart.restaurant.cuisine} · {cart.restaurant.city}
                  {cart.estimatedEtaMinutes
                    ? ` · ~${cart.estimatedEtaMinutes} min`
                    : ""}
                </p>
              </div>
            )}

            <div className="space-y-2.5">
              {cart.items.map((item) => (
                <div
                  key={item.dishId}
                  className="p-3 rounded-xl border border-zinc-100 bg-zinc-50/50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                        <span
                          className={`inline-block w-2 h-2 rounded-full ${
                            item.vegType === "veg"
                              ? "bg-emerald-500"
                              : item.vegType === "egg"
                                ? "bg-amber-500"
                                : "bg-red-500"
                          }`}
                        />
                        {item.name}
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        ₹{item.price} each · Spice {item.spiceLevel}/5
                        {item.jainFriendly ? " · Jain" : ""}
                      </p>
                    </div>
                    <p className="text-xs font-semibold text-zinc-900">
                      ₹{item.lineTotal}
                    </p>
                  </div>
                  <div className="flex items-center justify-end gap-2 mt-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onUpdateQty(item.dishId, item.quantity - 1)}
                      className="w-6 h-6 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 flex items-center justify-center"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-semibold w-5 text-center">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onUpdateQty(item.dishId, item.quantity + 1)}
                      className="w-6 h-6 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 flex items-center justify-center"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-zinc-100 pt-3 space-y-1.5 text-xs">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span>₹{cart.subtotal}</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Delivery fee</span>
                <span>{cart.deliveryFee === 0 ? "FREE" : `₹${cart.deliveryFee}`}</span>
              </div>
              <div className="flex justify-between font-bold text-sm text-zinc-900 pt-1 border-t border-zinc-100">
                <span>Total</span>
                <span>₹{cart.total}</span>
              </div>
            </div>

            {cart.exceedsBudget && (
              <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>Above your default budget.</span>
              </div>
            )}

            {cart.requiresHighValueConfirm && (
              <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  High-value order (&gt; ₹2,000). Explicit re-confirmation required.
                </span>
              </div>
            )}
          </>
        )}

        {preview && (
          <div className="p-3 rounded-2xl border-2 border-orange-300 bg-orange-50/70 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-orange-800">
              <CheckCircle2 className="w-4 h-4" />
              Preview Ready
            </div>
            <p className="text-[11px] text-zinc-600 font-mono break-all">
              id: {preview.confirmationId}
            </p>
            <p className="text-[11px] text-zinc-600 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              ETA ~{preview.estimatedEtaMinutes} min · ₹{preview.total}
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
              className="w-full py-2 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition"
            >
              {preview.requiresHighValueConfirm
                ? `Re-confirm & Place ₹${preview.total}`
                : `Confirm & Place ₹${preview.total}`}
            </button>
          </div>
        )}
      </div>

      {cart.items.length > 0 && (
        <div className="p-4 border-t border-zinc-100">
          <button
            type="button"
            disabled={busy}
            onClick={onPreview}
            className="w-full py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white text-xs font-semibold rounded-xl transition"
          >
            Preview Order (Get Confirmation ID)
          </button>
        </div>
      )}
    </aside>
  );
}
