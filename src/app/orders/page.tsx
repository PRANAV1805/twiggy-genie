"use client";

import Link from "next/link";
import { ArrowLeft, ExternalLink, Package, RotateCcw } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { AppNavbar } from "@/components/AppNavbar";
import { OrderTracker } from "@/components/OrderTracker";

export default function OrdersPage() {
  const { authChecked, user, token, orders, updateOrderInList, cancelOrder } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-[#f8f8fa]">
      <AppNavbar />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 hover:text-[#fc8019]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Storefront
        </Link>

        <div>
          <h1 className="text-2xl font-extrabold text-zinc-900 flex items-center gap-2.5">
            <Package className="w-6 h-6 text-[#1ba672]" />
            Your Orders
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Live SSE tracking across PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED
          </p>
        </div>

        {!authChecked ? (
          <div className="h-48 rounded-3xl bg-zinc-200/70 animate-pulse" />
        ) : !user ? (
          <div className="bg-white rounded-3xl border border-zinc-200 p-12 text-center space-y-3">
            <p className="font-extrabold text-lg text-zinc-900">
              Sign in to view your orders
            </p>
            <Link
              href="/login?next=/orders"
              className="inline-block px-6 py-2.5 rounded-xl bg-[#fc8019] text-white text-sm font-bold"
            >
              Sign In / Instant Demo
            </Link>
          </div>
        ) : orders.length === 0 ? (
          <div className="bg-white rounded-3xl border border-zinc-200 p-12 text-center space-y-3">
            <div className="text-5xl">🛵</div>
            <p className="font-extrabold text-lg text-zinc-900">No orders yet</p>
            <p className="text-xs text-zinc-500">
              Place your first order manually or through Twiggy Genie AI.
            </p>
            <Link
              href="/"
              className="inline-block px-6 py-2.5 rounded-xl bg-[#fc8019] text-white text-xs font-bold"
            >
              Explore Restaurants
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <div
                key={order.id}
                className="bg-white rounded-3xl border border-zinc-200 p-4 space-y-3 shadow-sm"
              >
                <OrderTracker
                  order={order}
                  token={token}
                  onOrderUpdated={updateOrderInList}
                  onCancel={(id) => void cancelOrder(id)}
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 px-1">
                  <span className="truncate">
                    {order.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                  </span>
                  <div className="flex items-center gap-3 shrink-0">
                    <Link
                      href={`/orders/${order.id}`}
                      className="inline-flex items-center gap-1 font-bold text-zinc-700 hover:text-[#fc8019]"
                    >
                      Details <ExternalLink className="w-3 h-3" />
                    </Link>
                    <Link
                      href={`/genie?prompt=${encodeURIComponent(
                        `Reorder from ${order.restaurantName}: ${order.items
                          .map((i) => `${i.quantity} ${i.name}`)
                          .join(", ")}`
                      )}`}
                      className="inline-flex items-center gap-1 font-bold text-[#fc8019] hover:text-[#e06d0c]"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reorder
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
