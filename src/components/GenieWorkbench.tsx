"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  LogOut,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Wrench,
} from "lucide-react";
import { CartSidebar } from "./CartSidebar";
import { OrderTracker } from "./OrderTracker";
import {
  ALLERGENS,
  CITIES,
  type CartState,
  type ChatMessage,
  type Diet,
  type OrderRecord,
  type PreviewData,
  type ToolTraceEntry,
  type UserProfile,
  type UsualOrder,
} from "./types";

interface GenieWorkbenchProps {
  initialUser: UserProfile;
  token: string;
  onLogout: () => void;
  onUserUpdated: (user: UserProfile) => void;
}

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

function getTimeOfDayChips(): { label: string; prompt: string }[] {
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 11) {
    return [
      { label: "Breakfast under ₹250", prompt: "Suggest a tasty breakfast under ₹250" },
      { label: "South Indian fast", prompt: "Order something South Indian arriving in 30 minutes" },
      { label: "Hinglish snack", prompt: "Kuch halka nashta batao under 200" },
    ];
  }
  if (hour >= 11 && hour < 16) {
    return [
      { label: "Quick Lunch <30m", prompt: "Find a quick lunch under ₹300 arriving in 30 minutes" },
      { label: "Spicy Biryani", prompt: "Something spicy biryani under ₹350" },
      { label: "Hinglish Lunch", prompt: "Kuch spicy lunch chahiye under 300" },
    ];
  }
  if (hour >= 16 && hour < 19) {
    return [
      { label: "Evening Chaat", prompt: "Street food snacks under ₹200" },
      { label: "Dessert <₹150", prompt: "A dessert under ₹150" },
      { label: "Hinglish Chai-time", prompt: "Shaam ke liye kuch chatpata batao under 200" },
    ];
  }
  return [
    { label: "Dinner <₹350", prompt: "Suggest a great dinner under ₹350" },
    { label: "Spicy & Fast", prompt: "Order something spicy under ₹300 that arrives in 30 minutes" },
    { label: "Hinglish Dinner", prompt: "Raat ke liye kuch spicy batao under 350" },
  ];
}

export function GenieWorkbench({
  initialUser,
  token,
  onLogout,
  onUserUpdated,
}: GenieWorkbenchProps) {
  const [user, setUser] = useState<UserProfile>(initialUser);
  const [cart, setCart] = useState<CartState>(EMPTY_CART);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [usual, setUsual] = useState<UsualOrder | null>(null);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content: `Hi ${initialUser.name}! I'm **Genie**. I'll keep every order strictly safe for your **${initialUser.diet}** diet${
        initialUser.allergens.length > 0
          ? ` and free from **${initialUser.allergens.join(", ")}**`
          : ""
      } in **${initialUser.city}** (default budget ₹${initialUser.defaultBudget}). What are you craving?`,
      toolTrace: [],
    },
  ]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [liveTools, setLiveTools] = useState<ToolTraceEntry[]>([]);
  const [expandedTraceIds, setExpandedTraceIds] = useState<Record<string, boolean>>({});
  const [showProfile, setShowProfile] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [listening, setListening] = useState(false);
  const [busyCart, setBusyCart] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const authHeaders = useMemo(
    () => ({
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [token]
  );

  const chips = useMemo(() => getTimeOfDayChips(), []);

  const refreshCartAndOrders = useCallback(async () => {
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
  }, [authHeaders]);

  useEffect(() => {
    refreshCartAndOrders();
  }, [refreshCartAndOrders]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, liveTools, streaming]);

  function speakText(text: string) {
    if (!voiceEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const plain = text.replace(/\*\*/g, "").replace(/`/g, "").slice(0, 320);
      const utter = new SpeechSynthesisUtterance(plain);
      utter.lang = "en-IN";
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech errors
    }
  }

  function toggleVoiceInput() {
    if (typeof window === "undefined") return;
    type SpeechRecInstance = {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((event: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const SpeechRec = w.SpeechRecognition ?? w.webkitSpeechRecognition;

    if (!SpeechRec) {
      alert("Voice input requires Chrome or Edge (Web Speech API).");
      return;
    }

    if (listening) {
      setListening(false);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListening(true);

    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? "";
      if (transcript) {
        setInput(transcript);
      }
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  async function sendMessage(textToSend?: string) {
    const content = (textToSend ?? input).trim();
    if (!content || streaming) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content,
      toolTrace: [],
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setStreaming(true);
    setLiveTools([]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          message: content,
          conversationId,
        }),
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({}));
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: "assistant",
            content: err?.error?.message ?? "Sorry, something went wrong.",
            toolTrace: [],
          },
        ]);
        return;
      }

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
          const eventLine = block.split("\n").find((l) => l.startsWith("event:"));
          const dataLine = block.split("\n").find((l) => l.startsWith("data:"));
          if (!eventLine || !dataLine) continue;

          const eventName = eventLine.slice(6).trim();
          const data = JSON.parse(dataLine.slice(5).trim());

          if (eventName === "meta" && data.conversationId) {
            setConversationId(data.conversationId);
          } else if (eventName === "tool_result") {
            setLiveTools((prev) => [...prev, data as ToolTraceEntry]);
          } else if (eventName === "preview") {
            setPreview(data as PreviewData);
          } else if (eventName === "order_placed") {
            setPreview(null);
            refreshCartAndOrders();
          } else if (eventName === "done") {
            if (data.cart) setCart(data.cart as CartState);
            if (data.previewData) setPreview(data.previewData as PreviewData);
            if (data.placedOrder) setPreview(null);

            const assistantMsg: ChatMessage = {
              id: `a_${Date.now()}`,
              role: "assistant",
              content: data.reply,
              toolTrace: data.toolTrace ?? [],
              previewData: data.previewData ?? null,
              placedOrder: data.placedOrder ?? null,
            };
            setMessages((prev) => [...prev, assistantMsg]);
            speakText(data.reply);
            if (data.placedOrder) {
              refreshCartAndOrders();
            }
          } else if (eventName === "error") {
            setMessages((prev) => [
              ...prev,
              {
                id: `err_${Date.now()}`,
                role: "assistant",
                content: `⚠️ ${data.message ?? "Error running Genie."}`,
                toolTrace: [],
              },
            ]);
          }
        }
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: "assistant",
          content: "Network error reaching Genie. Please try again.",
          toolTrace: [],
        },
      ]);
    } finally {
      setStreaming(false);
      setLiveTools([]);
    }
  }

  async function handleUpdateQty(dishId: string, qty: number) {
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
    setBusyCart(true);
    try {
      const res = await fetch("/api/orders/preview", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok) {
        setPreview(data);
        setMessages((prev) => [
          ...prev,
          {
            id: `prv_${Date.now()}`,
            role: "assistant",
            content: `Order preview ready from **${data.restaurant.name}** — Total **₹${data.total}** (ETA ~${data.estimatedEtaMinutes} min). ${
              data.requiresHighValueConfirm
                ? "Because this exceeds ₹2,000, please re-confirm explicitly."
                : 'Reply **"yes"** or click Confirm in the cart to place it.'
            }`,
            toolTrace: [],
            previewData: data,
          },
        ]);
      } else {
        alert(data?.error?.message ?? "Could not preview order.");
      }
    } finally {
      setBusyCart(false);
    }
  }

  async function handleConfirmOrder(
    confirmationId: string,
    acknowledgeHighValue: boolean
  ) {
    setBusyCart(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          confirmationId,
          acknowledgeHighValue,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setPreview(null);
        await refreshCartAndOrders();
        setMessages((prev) => [
          ...prev,
          {
            id: `ord_${Date.now()}`,
            role: "assistant",
            content: `Order **${data.order.id}** placed with **${data.order.restaurantName}** for **₹${data.order.total}**! Live tracking is active below.`,
            toolTrace: [],
            placedOrder: data.order,
          },
        ]);
      } else {
        alert(data?.error?.message ?? "Could not place order.");
      }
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
      refreshCartAndOrders();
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
      setUser(data.user);
      onUserUpdated(data.user);
      setShowProfile(false);
    }
  }

  const handleOrderUpdated = useCallback((updated: OrderRecord) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
  }, []);

  return (
    <div className="h-screen flex flex-col bg-[#faf9f7]">
      {/* Header */}
      <header className="h-14 bg-white border-b border-zinc-200 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-orange-500 text-white flex items-center justify-center">
            <UtensilsCrossed className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-zinc-900 leading-none">
              Twiggy Genie
            </h1>
            <p className="text-[10px] text-zinc-500 mt-0.5 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-600" />
              MCP Guardrails Active
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] bg-zinc-100 px-2.5 py-1 rounded-full text-zinc-700">
            <span className="font-semibold capitalize">{user.diet}</span>
            <span>·</span>
            <span>{user.city}</span>
            <span>·</span>
            <span>₹{user.defaultBudget}</span>
            {user.allergens.length > 0 && (
              <>
                <span>·</span>
                <span className="text-red-600 font-medium">
                  No {user.allergens.join(", ")}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            title="Toggle spoken replies"
            className={`p-2 rounded-lg border transition ${
              voiceEnabled
                ? "bg-orange-50 border-orange-200 text-orange-600"
                : "border-zinc-200 text-zinc-500 hover:text-zinc-800"
            }`}
          >
            {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowProfile((p) => !p)}
            title="Edit profile & guardrails"
            className="p-2 rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-50 transition"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onLogout}
            title="Log out"
            className="p-2 rounded-lg border border-zinc-200 text-zinc-600 hover:text-red-600 hover:border-red-200 transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Profile Drawer */}
      {showProfile && (
        <ProfileEditor
          user={user}
          onSave={handleSaveProfile}
          onClose={() => setShowProfile(false)}
        />
      )}

      {/* Main Layout */}
      <div className="flex-1 grid lg:grid-cols-[1fr_340px] min-h-0">
        {/* Chat Column */}
        <section className="flex flex-col min-h-0">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {/* G2 Preference Memory Banner */}
            {usual && (
              <div className="max-w-3xl mx-auto p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-amber-900">
                  <RotateCcw className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    Reorder your usual from <strong>{usual.restaurantName}</strong> (
                    {usual.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")})?
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    sendMessage(
                      `Reorder my usual from ${usual.restaurantName}: ${usual.items
                        .map((i) => `${i.quantity} ${i.name}`)
                        .join(", ")}`
                    )
                  }
                  className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-amber-500 text-white hover:bg-amber-600 shrink-0 transition"
                >
                  Order Again
                </button>
              </div>
            )}

            {/* Active Orders Live Tracking (G3) */}
            {orders.filter((o) => o.status !== "DELIVERED" && o.status !== "CANCELLED")
              .length > 0 && (
              <div className="max-w-3xl mx-auto space-y-2">
                {orders
                  .filter((o) => o.status !== "DELIVERED" && o.status !== "CANCELLED")
                  .slice(0, 2)
                  .map((o) => (
                    <OrderTracker
                      key={o.id}
                      order={o}
                      token={token}
                      onOrderUpdated={handleOrderUpdated}
                      onCancel={handleCancelOrder}
                    />
                  ))}
              </div>
            )}

            <div className="max-w-3xl mx-auto space-y-4">
              {messages.map((msg) => {
                const isUser = msg.role === "user";
                const traceOpen = expandedTraceIds[msg.id] ?? false;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                  >
                    {!isUser && msg.toolTrace.length > 0 && (
                      <div className="mb-1.5 w-full max-w-2xl">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTraceIds((prev) => ({
                              ...prev,
                              [msg.id]: !traceOpen,
                            }))
                          }
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 hover:text-zinc-800 bg-white border border-zinc-200 px-2.5 py-1 rounded-full transition"
                        >
                          <Wrench className="w-3 h-3 text-orange-500" />
                          {msg.toolTrace.length} MCP tool call
                          {msg.toolTrace.length > 1 ? "s" : ""}
                          {traceOpen ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>
                        {traceOpen && (
                          <div className="mt-1.5 space-y-1.5 bg-zinc-900 text-zinc-100 rounded-xl p-3 text-[11px] font-mono">
                            {msg.toolTrace.map((t, idx) => (
                              <div
                                key={`${msg.id}_t_${idx}`}
                                className="flex items-start gap-2 border-b border-zinc-800 last:border-0 pb-1.5 last:pb-0"
                              >
                                {t.ok ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                                ) : (
                                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                                )}
                                <div className="min-w-0">
                                  <div>
                                    <span className="text-orange-300 font-semibold">
                                      {t.name}
                                    </span>{" "}
                                    <span className="text-zinc-500">
                                      ({t.durationMs}ms)
                                    </span>
                                  </div>
                                  <div className="text-zinc-300 break-words">
                                    {t.resultSummary}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div
                      className={`max-w-2xl rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap shadow-sm ${
                        isUser
                          ? "bg-orange-500 text-white rounded-br-sm"
                          : "bg-white border border-zinc-200 text-zinc-800 rounded-bl-sm"
                      }`}
                    >
                      {msg.content}
                    </div>
                  </div>
                );
              })}

              {/* Live Streaming Tool Trace (G1) */}
              {streaming && (
                <div className="flex flex-col items-start space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-xs text-orange-700 bg-orange-50 border border-orange-200 px-3 py-1.5 rounded-full">
                    <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                    Genie is thinking...
                  </div>
                  {liveTools.map((t, i) => (
                    <div
                      key={`live_${i}`}
                      className="text-[11px] font-mono bg-zinc-900 text-zinc-200 px-3 py-1.5 rounded-lg flex items-center gap-2"
                    >
                      {t.ok ? (
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <AlertTriangle className="w-3 h-3 text-amber-400" />
                      )}
                      <span className="text-orange-300">{t.name}</span>
                      <span className="text-zinc-400">— {t.resultSummary}</span>
                    </div>
                  ))}
                </div>
              )}

              <div ref={endRef} />
            </div>
          </div>

          {/* Suggestion Chips + Composer */}
          <div className="p-4 bg-white border-t border-zinc-200">
            <div className="max-w-3xl mx-auto space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {chips.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    disabled={streaming}
                    onClick={() => sendMessage(c.prompt)}
                    className="text-xs px-3 py-1 rounded-full bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100 transition disabled:opacity-50"
                  >
                    {c.label}
                  </button>
                ))}
                {preview && (
                  <button
                    type="button"
                    disabled={streaming}
                    onClick={() =>
                      sendMessage(
                        preview.requiresHighValueConfirm
                          ? "Yes, I explicitly confirm this high-value order above ₹2000. Please place it now."
                          : "Yes, confirm and place the order."
                      )
                    }
                    className="text-xs px-3 py-1 rounded-full bg-emerald-600 text-white hover:bg-emerald-700 font-semibold transition"
                  >
                    Yes, Place Order ₹{preview.total}
                  </button>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage();
                }}
                className="flex items-center gap-2"
              >
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  title="Voice order (Web Speech)"
                  className={`p-2.5 rounded-xl border transition ${
                    listening
                      ? "bg-red-500 border-red-500 text-white animate-pulse"
                      : "border-zinc-200 text-zinc-600 hover:bg-zinc-50"
                  }`}
                >
                  {listening ? (
                    <MicOff className="w-4 h-4" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                </button>
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={streaming}
                  placeholder='Ask Genie: "something spicy under ₹300 in 30 mins, no peanuts"...'
                  className="flex-1 px-4 py-2.5 text-sm rounded-xl border border-zinc-200 focus:outline-none focus:ring-2 focus:ring-orange-400 bg-zinc-50"
                />
                <button
                  type="submit"
                  disabled={streaming || !input.trim()}
                  className="px-4 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl inline-flex items-center gap-1.5 text-sm font-semibold transition"
                >
                  <Send className="w-4 h-4" />
                  Send
                </button>
              </form>
            </div>
          </div>
        </section>

        {/* Live Cart Panel */}
        <div className="hidden lg:block h-full min-h-0">
          <CartSidebar
            cart={cart}
            preview={preview}
            busy={busyCart || streaming}
            onUpdateQty={handleUpdateQty}
            onClearCart={handleClearCart}
            onPreview={handlePreviewOrder}
            onConfirmOrder={handleConfirmOrder}
          />
        </div>
      </div>
    </div>
  );
}

function ProfileEditor({
  user,
  onSave,
  onClose,
}: {
  user: UserProfile;
  onSave: (patch: Partial<UserProfile>) => Promise<void>;
  onClose: () => void;
}) {
  const [city, setCity] = useState(user.city);
  const [address, setAddress] = useState(user.address);
  const [diet, setDiet] = useState<Diet>(user.diet);
  const [allergens, setAllergens] = useState<string[]>(user.allergens);
  const [defaultBudget, setDefaultBudget] = useState(user.defaultBudget);
  const [saving, setSaving] = useState(false);

  const toggle = (a: string) =>
    setAllergens((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );

  return (
    <div className="bg-orange-50 border-b border-orange-200 px-4 py-3">
      <div className="max-w-5xl mx-auto grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
        <div>
          <label className="block text-[10px] font-semibold text-zinc-600 mb-1">
            City
          </label>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 bg-white"
          >
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-zinc-600 mb-1">
            Diet
          </label>
          <select
            value={diet}
            onChange={(e) => setDiet(e.target.value as Diet)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 bg-white"
          >
            {(["jain", "veg", "eggetarian", "nonveg"] as Diet[]).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-zinc-600 mb-1">
            Default Budget (₹)
          </label>
          <input
            type="number"
            value={defaultBudget}
            onChange={(e) => setDefaultBudget(Number(e.target.value))}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 bg-white"
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-1">
          <label className="block text-[10px] font-semibold text-zinc-600 mb-1">
            Address
          </label>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 bg-white"
          />
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              await onSave({ city, address, diet, allergens, defaultBudget });
              setSaving(false);
            }}
            className="flex-1 py-1.5 text-xs font-semibold rounded-lg bg-orange-500 text-white hover:bg-orange-600"
          >
            {saving ? "Saving..." : "Save"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs rounded-lg border border-zinc-300 bg-white"
          >
            Close
          </button>
        </div>
        <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold text-zinc-600 mr-1">
            Allergens:
          </span>
          {ALLERGENS.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => toggle(a)}
              className={`px-2 py-0.5 text-[11px] rounded-full border ${
                allergens.includes(a)
                  ? "bg-red-500 text-white border-red-500"
                  : "bg-white text-zinc-600 border-zinc-200"
              }`}
            >
              {a.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
