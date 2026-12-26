"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Clock, PackageCheck, Truck, Utensils, XCircle } from "lucide-react";
import type { OrderRecord } from "./types";

const STEPS = [
  { key: "PLACED", label: "Placed", icon: Clock },
  { key: "ACCEPTED", label: "Accepted", icon: CheckCircle2 },
  { key: "PREPARING", label: "Preparing", icon: Utensils },
  { key: "OUT_FOR_DELIVERY", label: "On the way", icon: Truck },
  { key: "DELIVERED", label: "Delivered", icon: PackageCheck },
] as const;

interface OrderTrackerProps {
  order: OrderRecord;
  token: string;
  onOrderUpdated: (updated: OrderRecord) => void;
  onCancel: (orderId: string) => void;
}

export function OrderTracker({
  order,
  token,
  onOrderUpdated,
  onCancel,
}: OrderTrackerProps) {
  const [liveOrder, setLiveOrder] = useState<OrderRecord>(order);

  useEffect(() => {
    setLiveOrder(order);
  }, [order]);

  // G3: Live SSE order status updates pushed from server
  useEffect(() => {
    if (liveOrder.status === "DELIVERED" || liveOrder.status === "CANCELLED") {
      return;
    }

    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(`/api/orders/${liveOrder.id}/stream`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal: controller.signal,
        });
        if (!res.ok || !res.body) return;

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() ?? "";

          for (const block of blocks) {
            const eventLine = block
              .split("\n")
              .find((l) => l.startsWith("event:"));
            const dataLine = block
              .split("\n")
              .find((l) => l.startsWith("data:"));
            if (!eventLine || !dataLine) continue;
            const eventName = eventLine.slice(6).trim();
            const jsonStr = dataLine.slice(5).trim();
            if (eventName === "status" || eventName === "done") {
              try {
                const updated = JSON.parse(jsonStr) as OrderRecord;
                setLiveOrder(updated);
                onOrderUpdated(updated);
              } catch {
                // Ignore malformed event
              }
            }
          }
        }
      } catch {
        // Stream aborted on unmount
      }
    })();

    return () => controller.abort();
  }, [liveOrder.id, liveOrder.status, token, onOrderUpdated]);

  const isCancelled = liveOrder.status === "CANCELLED";

  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-zinc-900">
            {liveOrder.restaurantName} · ₹{liveOrder.total}
          </p>
          <p className="text-[11px] font-mono text-zinc-500">{liveOrder.id}</p>
        </div>
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
            isCancelled
              ? "bg-red-100 text-red-700"
              : liveOrder.status === "DELIVERED"
                ? "bg-emerald-600 text-white"
                : "bg-orange-100 text-orange-700"
          }`}
        >
          {liveOrder.status.replaceAll("_", " ")}
        </span>
      </div>

      {isCancelled ? (
        <div className="flex items-center gap-2 text-xs text-red-700 bg-red-50 border border-red-100 rounded-xl px-3 py-2">
          <XCircle className="w-4 h-4 shrink-0" />
          Order was cancelled.
        </div>
      ) : (
        <div className="relative pt-1">
          {/* Background track */}
          <div className="absolute top-[18px] left-[10%] right-[10%] h-1 rounded-full bg-zinc-200 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#1ba672] to-emerald-400 transition-all duration-500"
              style={{
                width: `${Math.max(0, Math.min(100, (liveOrder.statusIndex / (STEPS.length - 1)) * 100))}%`,
              }}
            />
          </div>

          <div className="relative grid grid-cols-5 gap-1">
            {STEPS.map((step, idx) => {
              const Icon = step.icon;
              const reached = idx <= liveOrder.statusIndex;
              const isCurrent = idx === liveOrder.statusIndex && liveOrder.status !== "DELIVERED";
              return (
                <div key={step.key} className="flex flex-col items-center text-center">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-all duration-300 ${
                      isCurrent
                        ? "bg-[#1ba672] text-white ring-4 ring-emerald-200 shadow-md scale-105"
                        : reached
                          ? "bg-[#1ba672] text-white shadow-sm"
                          : "bg-white border-2 border-zinc-200 text-zinc-400"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <span
                    className={`text-[10px] mt-1.5 leading-tight ${
                      isCurrent
                        ? "text-emerald-900 font-extrabold"
                        : reached
                          ? "text-emerald-700 font-semibold"
                          : "text-zinc-400 font-medium"
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {liveOrder.cancellable && !isCancelled && (
        <button
          type="button"
          onClick={() => onCancel(liveOrder.id)}
          className="text-[11px] font-medium text-red-600 hover:text-red-700 underline"
        >
          Cancel order
        </button>
      )}
    </div>
  );
}
