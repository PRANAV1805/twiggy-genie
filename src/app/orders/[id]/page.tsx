"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, MapPin, RotateCcw } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { AppNavbar } from "@/components/AppNavbar";
import { OrderTracker } from "@/components/OrderTracker";
import type { OrderRecord } from "@/components/types";

export default function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { authChecked, user, token, authHeaders, cancelOrder, updateOrderInList } =
    useApp();
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authChecked) return;
    if (!user) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(id)}`, {
          headers: authHeaders,
        });
        const data = await res.json();
        if (!res.ok) {
          if (!cancelled) setError(data?.error?.message ?? "Order not found.");
          return;
        }
        if (!cancelled) setOrder(data.order as OrderRecord);
      } catch {
        if (!cancelled) setError("Could not load order details.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, authChecked, user, authHeaders]);

  return (
    <div className="min-h-screen flex flex-col bg-[#f8f8fa]">
      <AppNavbar />

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500">
          <Link
            href="/orders"
            className="inline-flex items-center gap-1 hover:text-[#fc8019]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Orders
          </Link>
          <span>/</span>
          <span className="font-mono text-zinc-800">{id}</span>
        </div>

        {!authChecked || loading ? (
          <div className="h-56 rounded-3xl bg-zinc-200/70 animate-pulse" />
        ) : !user ? (
          <div className="bg-white rounded-3xl border border-zinc-200 p-12 text-center space-y-3">
            <p className="font-extrabold text-lg text-zinc-900">
              Sign in to track this order
            </p>
            <Link
              href={`/login?next=${encodeURIComponent(`/orders/${id}`)}`}
              className="inline-block px-6 py-2.5 rounded-xl bg-[#fc8019] text-white text-sm font-bold"
            >
              Sign In
            </Link>
          </div>
        ) : !order ? (
          <div className="bg-white rounded-3xl border border-zinc-200 p-12 text-center space-y-3">
            <p className="font-extrabold text-lg text-zinc-900">
              {error ?? "Order not found"}
            </p>
            <Link
              href="/orders"
              className="inline-block px-5 py-2.5 rounded-xl bg-[#fc8019] text-white text-xs font-bold"
            >
              View Your Orders
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            <h1 className="text-2xl font-extrabold text-zinc-900">
              Live Order Tracking
            </h1>

            <OrderTracker
              order={order}
              token={token}
              onOrderUpdated={(updated) => {
                setOrder(updated);
                updateOrderInList(updated);
              }}
              onCancel={async (oid) => {
                const ok = await cancelOrder(oid);
                if (ok) {
                  setOrder((prev) =>
                    prev ? { ...prev, status: "CANCELLED", cancellable: false } : prev
                  );
                }
              }}
            />

            <div className="bg-white rounded-3xl border border-zinc-200 p-5 space-y-3 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-extrabold text-base text-zinc-900">
                    {order.restaurantName}
                  </h2>
                  <p className="text-xs text-zinc-500 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5" />
                    {order.deliveryAddress}
                  </p>
                </div>
                <Link
                  href={`/genie?prompt=${encodeURIComponent(
                    `Reorder from ${order.restaurantName}: ${order.items
                      .map((i) => `${i.quantity} ${i.name}`)
                      .join(", ")}`
                  )}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#fc8019] bg-orange-50 border border-orange-200 px-3 py-1.5 rounded-full hover:bg-orange-100"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reorder
                </Link>
              </div>

              <div className="border-t border-zinc-100 pt-3 space-y-2 text-xs">
                {order.items.map((item) => (
                  <div key={item.dishId} className="flex justify-between text-zinc-700">
                    <span>
                      {item.quantity}× {item.name}
                    </span>
                    <span className="font-bold">₹{item.lineTotal}</span>
                  </div>
                ))}
              </div>

              <div className="border-t border-zinc-100 pt-3 space-y-1 text-xs">
                <div className="flex justify-between text-zinc-500">
                  <span>Subtotal</span>
                  <span>₹{order.subtotal}</span>
                </div>
                <div className="flex justify-between text-zinc-500">
                  <span>Delivery Fee</span>
                  <span>{order.deliveryFee === 0 ? "FREE" : `₹${order.deliveryFee}`}</span>
                </div>
                <div className="flex justify-between font-extrabold text-sm text-zinc-900 pt-1">
                  <span>Total Paid</span>
                  <span>₹{order.total}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
