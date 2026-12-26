"use client";

import { Package, RotateCcw, X } from "lucide-react";
import { OrderTracker } from "./OrderTracker";
import type { OrderRecord } from "./types";

interface OrdersDrawerProps {
  open: boolean;
  orders: OrderRecord[];
  token: string;
  onClose: () => void;
  onOrderUpdated: (updated: OrderRecord) => void;
  onCancelOrder: (orderId: string) => void;
  onReorderViaGenie: (order: OrderRecord) => void;
}

export function OrdersDrawer({
  open,
  orders,
  token,
  onClose,
  onOrderUpdated,
  onCancelOrder,
  onReorderViaGenie,
}: OrdersDrawerProps) {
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
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#1ba672] flex items-center justify-center">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-base text-zinc-900 leading-none">
                Orders
              </h2>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Live SSE tracking &amp; history
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-zinc-100 text-zinc-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#f8f8fa]">
          {orders.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-3xl border border-zinc-200">
              <div className="text-4xl mb-2">🛵</div>
              <p className="font-bold text-sm text-zinc-900">No orders yet</p>
              <p className="text-xs text-zinc-500 mt-1">
                Place your first order manually or via Twiggy Genie AI.
              </p>
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="bg-white rounded-2xl border border-zinc-200 p-3 space-y-2.5"
              >
                <OrderTracker
                  order={order}
                  token={token}
                  onOrderUpdated={onOrderUpdated}
                  onCancel={onCancelOrder}
                />
                <div className="flex items-center justify-between text-[11px] text-zinc-600 px-1">
                  <span className="truncate">
                    {order.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onReorderViaGenie(order);
                    }}
                    className="ml-2 inline-flex items-center gap-1 font-bold text-[#fc8019] hover:text-[#e06d0c] shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reorder
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
