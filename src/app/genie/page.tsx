"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/components/AppContext";
import { GenieDrawer } from "@/components/GenieDrawer";

function GeniePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialPrompt = searchParams.get("prompt");
  const {
    user,
    token,
    usual,
    setCart,
    setPreview,
    refreshCartAndOrders,
    updateOrderInList,
    cancelOrder,
    confirmOrder,
    addDishToCart,
  } = useApp();

  return (
    <GenieDrawer
      open
      initialPrompt={initialPrompt}
      user={user}
      token={token}
      usual={usual}
      onClose={() => router.push("/")}
      onNeedAuth={() => router.push("/login?next=/genie")}
      onCartUpdated={setCart}
      onPreviewUpdated={setPreview}
      onOrderPlaced={() => {
        void refreshCartAndOrders();
      }}
      onOrderUpdated={updateOrderInList}
      onCancelOrder={(orderId) => void cancelOrder(orderId)}
      onConfirmPreview={async (id, ack) => {
        const order = await confirmOrder(id, ack);
        if (order) {
          router.push(`/orders/${order.id}`);
        }
      }}
      onOpenRestaurantMenu={(restaurantId) =>
        router.push(`/restaurants/${restaurantId}`)
      }
      onQuickAddDish={async (dishId, dishName, restaurantName, price) => {
        const res = await addDishToCart({
          dishId,
          dishName,
          restaurantName,
          price,
        });
        if (res.needsAuth) {
          router.push("/login?next=/genie");
        }
      }}
    />
  );
}

export default function GeniePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f8f8fa] flex items-center justify-center text-sm text-zinc-500">
          Loading Twiggy Genie AI...
        </div>
      }
    >
      <GeniePageContent />
    </Suspense>
  );
}
