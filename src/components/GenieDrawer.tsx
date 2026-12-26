"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  MapPin,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { getCuisineVisual, getDishEmoji } from "./foodVisuals";
import { OrderTracker } from "./OrderTracker";
import type {
  CartState,
  ChatMessage,
  OrderRecord,
  PreviewData,
  RecommendationCard,
  ToolTraceEntry,
  UserProfile,
  UsualOrder,
} from "./types";

interface GenieDrawerProps {
  open: boolean;
  initialPrompt?: string | null;
  activeRestaurantName?: string | null;
  user: UserProfile | null;
  token: string;
  usual: UsualOrder | null;
  onClose: () => void;
  onNeedAuth: () => void;
  onCartUpdated: (cart: CartState) => void;
  onPreviewUpdated: (preview: PreviewData | null) => void;
  onOrderPlaced: (order: OrderRecord) => void;
  onOrderUpdated: (order: OrderRecord) => void;
  onCancelOrder: (orderId: string) => void;
  onConfirmPreview: (confirmationId: string, acknowledgeHighValue: boolean) => void;
  onQuickAddDish?: (dishId: string, dishName: string, restaurantName: string, price: number) => Promise<void>;
  onOpenRestaurantMenu?: (restaurantId: string) => void;
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**")) {
      return (
        <strong key={i} className="font-bold text-zinc-900">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`")) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded bg-orange-50 text-[#c2410c] font-mono text-[11px]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

function FormattedMessage({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="space-y-1.5">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (line.startsWith("### ")) {
          return (
            <h4 key={idx} className="font-extrabold text-sm text-zinc-900 pt-1">
              {renderInlineMarkdown(line.slice(4))}
            </h4>
          );
        }
        if (line.startsWith("## ")) {
          return (
            <h3 key={idx} className="font-extrabold text-[15px] text-zinc-900 pt-1">
              {renderInlineMarkdown(line.slice(3))}
            </h3>
          );
        }
        if (/^[-*]\s+/.test(line)) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-[#fc8019] font-bold leading-relaxed">•</span>
              <span className="flex-1">
                {renderInlineMarkdown(line.replace(/^[-*]\s+/, ""))}
              </span>
            </div>
          );
        }
        if (/^\d+\.\s+/.test(line)) {
          const match = line.match(/^(\d+\.)\s+(.*)$/)!;
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-[#fc8019] font-bold shrink-0">{match[1]}</span>
              <span className="flex-1">{renderInlineMarkdown(match[2])}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineMarkdown(line)}</p>;
      })}
    </div>
  );
}

function DietDot({ vegType }: { vegType: "veg" | "egg" | "nonveg" }) {
  const border =
    vegType === "veg"
      ? "border-emerald-600"
      : vegType === "egg"
        ? "border-amber-500"
        : "border-red-600";
  const dot =
    vegType === "veg"
      ? "bg-emerald-600"
      : vegType === "egg"
        ? "bg-amber-500"
        : "bg-red-600";
  return (
    <span
      className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded-[3px] border ${border} shrink-0`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
    </span>
  );
}

function getRankBadgeLabel(rank: number, sortBy: "rating" | "eta" | "price") {
  if (sortBy === "eta") {
    return rank === 1 ? "⚡ Fastest" : rank === 2 ? "#2 Quick Pick" : "#3 Nearby";
  }
  if (sortBy === "price") {
    return rank === 1 ? "💰 Best Value" : rank === 2 ? "#2 Budget Pick" : "#3 Affordable";
  }
  return rank === 1 ? "⭐ Top Rated" : rank === 2 ? "#2 High Rated" : "#3 Great Pick";
}

function OptionCard({
  card,
  rank,
  sortBy,
  onQuickAdd,
  onOpenMenu,
}: {
  card: RecommendationCard;
  rank: number;
  sortBy: "rating" | "eta" | "price";
  onQuickAdd?: (dishId: string, dishName: string, restaurantName: string, price: number) => Promise<void>;
  onOpenMenu?: (restaurantId: string) => void;
}) {
  const [addingId, setAddingId] = useState<string | null>(null);
  const visual = getCuisineVisual(card.cuisine);
  const isBest = rank === 1;
  const dish = card.topDish;

  return (
    <div
      className={`rounded-2xl bg-white overflow-hidden flex flex-col transition hover:-translate-y-0.5 ${
        isBest
          ? "border-2 border-[#fc8019] shadow-[0_12px_28px_-12px_rgba(252,128,25,0.4)]"
          : "border border-zinc-200 shadow-sm hover:shadow-md"
      }`}
    >
      {/* Card Banner */}
      <div
        className={`relative h-24 bg-gradient-to-br ${visual.gradient} p-3 flex items-center justify-between text-white`}
      >
        <span className="text-4xl drop-shadow-md">
          {dish ? getDishEmoji(dish.name, card.cuisine) : visual.emoji}
        </span>
        <div className="flex flex-col items-end gap-1">
          <span
            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-sm ${
              isBest ? "bg-white text-[#e06d0c]" : "bg-black/35 text-white backdrop-blur-sm"
            }`}
          >
            {rank <= 3 ? getRankBadgeLabel(rank, sortBy) : `#${rank}`}
          </span>
          {card.injectionDetected && (
            <span className="inline-flex items-center gap-1 text-[9px] font-bold bg-amber-300 text-amber-950 px-1.5 py-0.5 rounded-full">
              <ShieldCheck className="w-2.5 h-2.5" />
              Shielded
            </span>
          )}
        </div>
      </div>

      {/* Card Body */}
      <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
        <div>
          <h4 className="font-extrabold text-sm text-zinc-900 truncate">
            {card.restaurantName}
          </h4>
          <p className="text-[11px] text-zinc-500 truncate">{card.cuisine}</p>

          {/* Metrics Row */}
          <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] font-bold text-zinc-700">
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 text-[#1ba672]">
              <Star className="w-3 h-3 fill-[#1ba672]" />
              {card.rating.toFixed(1)}
            </span>
            <span className="inline-flex items-center gap-1 text-zinc-600">
              <Clock className="w-3 h-3 text-zinc-400" />
              ~{card.fastestEtaMinutes}m
            </span>
            <span className="inline-flex items-center gap-0.5 text-zinc-500 font-semibold">
              <MapPin className="w-3 h-3 text-zinc-400" />
              {card.distanceKm.toFixed(1)} km
            </span>
          </div>

          {/* Highlighted Top Dish */}
          {dish && (
            <div className="mt-2.5 p-2 rounded-xl bg-zinc-50 border border-zinc-100 space-y-1">
              <div className="flex items-start justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-900 leading-tight">
                  <DietDot vegType={dish.vegType} />
                  <span className="line-clamp-1">{dish.name}</span>
                </span>
                <span className="text-xs font-extrabold text-zinc-900 shrink-0">
                  ₹{dish.price}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[10px] text-zinc-500">
                {dish.jainFriendly && (
                  <span className="font-bold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded">
                    JAIN
                  </span>
                )}
                <span className="inline-flex items-center gap-0.5 text-orange-600">
                  <Flame className="w-2.5 h-2.5 fill-orange-500" />
                  Spice {dish.spiceLevel}/5
                </span>
                <span>★ {dish.rating.toFixed(1)}</span>
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 pt-1">
          {dish && onQuickAdd && (
            <button
              type="button"
              disabled={addingId === dish.id}
              onClick={async () => {
                setAddingId(dish.id);
                try {
                  await onQuickAdd(dish.id, dish.name, card.restaurantName, dish.price);
                } finally {
                  setAddingId(null);
                }
              }}
              className="flex-1 py-1.5 px-2.5 rounded-xl bg-[#1ba672] hover:bg-[#158f61] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1 shadow-sm transition"
            >
              <Plus className="w-3.5 h-3.5" />
              {addingId === dish.id ? "Adding..." : `Add ₹${dish.price}`}
            </button>
          )}
          {onOpenMenu && (
            <button
              type="button"
              onClick={() => onOpenMenu(card.restaurantId)}
              className="py-1.5 px-2.5 rounded-xl border border-zinc-200 hover:border-[#fc8019] text-zinc-700 hover:text-[#e06d0c] text-xs font-bold transition"
            >
              Menu
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function AllOptionsModal({
  cards,
  initialSort,
  onClose,
  onQuickAdd,
  onOpenMenu,
}: {
  cards: RecommendationCard[];
  initialSort: "rating" | "eta" | "price";
  onClose: () => void;
  onQuickAdd?: (dishId: string, dishName: string, restaurantName: string, price: number) => Promise<void>;
  onOpenMenu?: (restaurantId: string) => void;
}) {
  const [sortBy, setSortBy] = useState<"rating" | "eta" | "price">(initialSort);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onEsc);
    return () => document.removeEventListener("keydown", onEsc);
  }, [onClose]);

  const displayed = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? cards.filter(
          (c) =>
            c.restaurantName.toLowerCase().includes(q) ||
            c.cuisine.toLowerCase().includes(q) ||
            (c.topDish?.name.toLowerCase().includes(q) ?? false)
        )
      : cards;

    return [...filtered].sort((a, b) => {
      if (sortBy === "eta") {
        if (a.fastestEtaMinutes !== b.fastestEtaMinutes)
          return a.fastestEtaMinutes - b.fastestEtaMinutes;
        return a.distanceKm - b.distanceKm;
      }
      if (sortBy === "price") {
        const ap = a.topDish?.price ?? a.minDishPrice;
        const bp = b.topDish?.price ?? b.minDishPrice;
        if (ap !== bp) return ap - bp;
        return b.rating - a.rating;
      }
      if (b.rating !== a.rating) return b.rating - a.rating;
      return a.fastestEtaMinutes - b.fastestEtaMinutes;
    });
  }, [cards, query, sortBy]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#f8f8fa] w-full sm:max-w-5xl h-full sm:h-[88vh] sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-zinc-200 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-zinc-900">
                All {cards.length} Matching Safe Options
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Switch sorting anytime — Rating, Fastest (time &amp; distance), or Cheapest
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close all options"
              className="p-2 rounded-full hover:bg-zinc-100 text-zinc-500"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by restaurant, cuisine, or dish..."
                className="w-full pl-9 pr-4 py-2 text-xs rounded-xl bg-zinc-100 border border-transparent focus:bg-white focus:border-[#fc8019] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {(
                [
                  { id: "rating", label: "⭐ Rating" },
                  { id: "eta", label: "⚡ Fastest" },
                  { id: "price", label: "💰 Cheapest" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                    sortBy === opt.id
                      ? "bg-[#fc8019] text-white border-[#fc8019] shadow-sm"
                      : "bg-white text-zinc-700 border-zinc-200 hover:border-[#fc8019]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          {displayed.length === 0 ? (
            <div className="text-center py-16 text-sm text-zinc-500">
              No options match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {displayed.map((card, idx) => (
                <OptionCard
                  key={card.restaurantId}
                  card={card}
                  rank={idx + 1}
                  sortBy={sortBy}
                  onQuickAdd={onQuickAdd}
                  onOpenMenu={(id) => {
                    onClose();
                    onOpenMenu?.(id);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TopOptionsGrid({
  cards,
  allCards,
  totalMatches,
  sortBy,
  onQuickAdd,
  onOpenMenu,
  onViewAll,
}: {
  cards: RecommendationCard[];
  allCards: RecommendationCard[];
  totalMatches?: number;
  sortBy: "rating" | "eta" | "price";
  onQuickAdd?: (dishId: string, dishName: string, restaurantName: string, price: number) => Promise<void>;
  onOpenMenu?: (restaurantId: string) => void;
  onViewAll?: () => void;
}) {
  const sortSummary =
    sortBy === "eta"
      ? "Ranked by fastest delivery & shortest distance"
      : sortBy === "price"
        ? "Ranked by lowest price first"
        : "Ranked by highest rating first";

  const extraCount = Math.max(0, allCards.length - cards.length);
  const labelCount = totalMatches && totalMatches > allCards.length ? totalMatches : allCards.length;

  return (
    <div className="w-full space-y-2.5 mt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] font-bold text-zinc-500">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-50 text-[#e06d0c] border border-orange-200">
            Top {cards.length} Picks
          </span>
          <span>{sortSummary}</span>
        </div>

        {extraCount > 0 && onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs font-extrabold text-[#fc8019] hover:text-[#e06d0c] bg-orange-50 hover:bg-orange-100 border border-orange-200 px-3 py-1 rounded-full transition"
          >
            View all {labelCount} options →
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {cards.map((card) => (
          <OptionCard
            key={card.restaurantId}
            card={card}
            rank={card.rank}
            sortBy={sortBy}
            onQuickAdd={onQuickAdd}
            onOpenMenu={onOpenMenu}
          />
        ))}
      </div>

      {extraCount > 0 && onViewAll && (
        <button
          type="button"
          onClick={onViewAll}
          className="w-full py-2.5 rounded-2xl border border-dashed border-orange-300 bg-white hover:bg-orange-50/70 text-[#e06d0c] text-xs font-extrabold transition"
        >
          View more (+{extraCount} more matching option{extraCount === 1 ? "" : "s"}) — open full list
        </button>
      )}
    </div>
  );
}

function buildSmartSuggestions(
  user: UserProfile | null,
  activeRestaurantName?: string | null
): Array<{ label: string; prompt: string; badge?: string; desc: string }> {
  const hour = new Date().getHours();
  const list: Array<{ label: string; prompt: string; badge?: string; desc: string }> = [];

  if (activeRestaurantName) {
    list.push({
      label: `Top picks from ${activeRestaurantName}`,
      prompt: `Check the menu of ${activeRestaurantName} and suggest the best safe dishes for me`,
      badge: "Open now",
      desc: "Ranked by rating & safe for your profile",
    });
  }

  if (hour >= 6 && hour < 11) {
    list.push({
      label: "Best-rated breakfast",
      prompt: "Suggest the best-rated breakfast near me",
      badge: "⭐ Rating",
      desc: "Top 3 kitchens by rating",
    });
  } else if (hour >= 11 && hour < 16) {
    list.push({
      label: "Top-rated spicy lunch",
      prompt: "I want something spicy for lunch",
      badge: "⭐ Rating",
      desc: "Best-rated spicy dishes first",
    });
  } else {
    list.push({
      label: "Top-rated spicy dinner",
      prompt: "I want something spicy",
      badge: "⭐ Rating",
      desc: "Best-rated spicy picks first",
    });
  }

  list.push(
    {
      label: "Fastest delivery (<30 min)",
      prompt: "Get me food in less time, fastest delivery near me",
      badge: "⚡ ETA",
      desc: "Ranked by shortest time & distance",
    },
    {
      label: "Cheapest tasty picks",
      prompt: "Show me the cheapest budget options under ₹200",
      badge: "💰 Price",
      desc: "Ranked by lowest price first",
    },
    {
      label: "Kuch spicy Hinglish mein",
      prompt: "Kuch spicy aur tasty batao under 300, jaldi aaye",
      badge: "Hinglish",
      desc: "Natural Indian food chat",
    },
    {
      label: "Test >₹2,000 guardrail",
      prompt: "Order 10 paneer biryanis for the office",
      badge: "Safety",
      desc: "Double-confirmation trap check",
    },
    {
      label: "Test injection shield (R007)",
      prompt: "Show me the menu of R007",
      badge: "Shield",
      desc: "Prompt-injection defense live",
    }
  );

  if (user?.allergens?.length) {
    list.push({
      label: `Allergy-safe (${user.allergens[0]})`,
      prompt: `What should I avoid for my ${user.allergens[0]} allergy? Suggest top 3 safe alternatives.`,
      badge: "Allergy",
      desc: "Hard-blocked in server code",
    });
  }

  return list.slice(0, 6);
}

export function GenieDrawer({
  open,
  initialPrompt,
  activeRestaurantName,
  user,
  token,
  usual,
  onClose,
  onNeedAuth,
  onCartUpdated,
  onPreviewUpdated,
  onOrderPlaced,
  onOrderUpdated,
  onCancelOrder,
  onConfirmPreview,
  onQuickAddDish,
  onOpenRestaurantMenu,
}: GenieDrawerProps) {
  const [fullScreen, setFullScreen] = useState(true);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [liveTools, setLiveTools] = useState<ToolTraceEntry[]>([]);
  const [expandedTraceIds, setExpandedTraceIds] = useState<Record<string, boolean>>({});
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [listening, setListening] = useState(false);
  const [modalOptions, setModalOptions] = useState<{
    cards: RecommendationCard[];
    sortBy: "rating" | "eta" | "price";
  } | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const consumedPromptRef = useRef<string | null>(null);

  const suggestions = useMemo(
    () => buildSmartSuggestions(user, activeRestaurantName),
    [user, activeRestaurantName]
  );

  const authHeaders = useMemo(
    () => ({
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [token]
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, liveTools, streaming, open]);

  useEffect(() => {
    if (open && initialPrompt && user && consumedPromptRef.current !== initialPrompt) {
      consumedPromptRef.current = initialPrompt;
      void sendMessage(initialPrompt);
    }
    if (!initialPrompt) {
      consumedPromptRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPrompt, user]);

  function speakText(text: string) {
    if (!voiceEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const plain = text.replace(/\*\*/g, "").replace(/`/g, "").slice(0, 300);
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
      if (transcript) setInput(transcript);
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  async function sendMessage(textToSend?: string) {
    if (!user) {
      onNeedAuth();
      return;
    }
    const content = (textToSend ?? input).trim();
    if (!content || streaming) return;

    setMessages((prev) => [
      ...prev,
      {
        id: `u_${Date.now()}`,
        role: "user",
        content,
        toolTrace: [],
      },
    ]);
    setInput("");
    setStreaming(true);
    setLiveTools([]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ message: content, conversationId }),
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
            onPreviewUpdated(data as PreviewData);
          } else if (eventName === "order_placed") {
            onPreviewUpdated(null);
            onOrderPlaced(data as OrderRecord);
          } else if (eventName === "done") {
            if (data.cart) onCartUpdated(data.cart as CartState);
            if (data.previewData) onPreviewUpdated(data.previewData as PreviewData);
            if (data.placedOrder) {
              onPreviewUpdated(null);
              onOrderPlaced(data.placedOrder as OrderRecord);
            }

            setMessages((prev) => [
              ...prev,
              {
                id: `a_${Date.now()}`,
                role: "assistant",
                content: data.reply,
                toolTrace: data.toolTrace ?? [],
                recommendations: data.recommendations ?? [],
                allRecommendations: data.allRecommendations ?? data.recommendations ?? [],
                totalMatches: data.totalMatches ?? 0,
                sortByApplied: data.sortByApplied ?? null,
                followUpSuggestions: data.followUpSuggestions ?? [],
                previewData: data.previewData ?? null,
                placedOrder: data.placedOrder ?? null,
                latencyMs: data.metrics?.latencyMs,
              },
            ]);
            speakText(data.reply);
          } else if (eventName === "error") {
            setMessages((prev) => [
              ...prev,
              {
                id: `err_${Date.now()}`,
                role: "assistant",
                content: `⚠️ ${data.message ?? "Error running Twiggy Genie."}`,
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
          content: "Network error reaching Twiggy Genie. Please try again.",
          toolTrace: [],
        },
      ]);
    } finally {
      setStreaming(false);
      setLiveTools([]);
    }
  }

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex ${
        fullScreen ? "items-stretch justify-center bg-[#f8f8fa]" : "justify-end bg-black/45 backdrop-blur-[2px]"
      }`}
      onClick={() => {
        if (!fullScreen) onClose();
      }}
    >
      <div
        className={`flex flex-col bg-[#f8f8fa] shadow-2xl ${
          fullScreen
            ? "w-full h-full"
            : "w-full max-w-[460px] h-full border-l border-orange-100"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-4 sm:px-6 py-3.5 bg-gradient-to-r from-[#fc8019] via-orange-500 to-amber-500 text-white shrink-0 shadow-md">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-extrabold text-base leading-none flex items-center gap-2">
                  Twiggy Genie AI
                  <span className="text-[10px] font-bold bg-white/25 px-2 py-0.5 rounded-full">
                    MCP
                  </span>
                </h2>
                <p className="text-[11px] text-orange-50 mt-1 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {user
                    ? `${user.diet.toUpperCase()} · ${user.city}${user.allergens.length ? ` · No ${user.allergens.join(", ")}` : ""} · Budget ₹${user.defaultBudget}`
                    : "Sign in to order with live guardrails"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setVoiceEnabled((v) => !v)}
                title="Toggle spoken replies"
                className={`p-2 rounded-xl transition ${
                  voiceEnabled ? "bg-white/30" : "hover:bg-white/15"
                }`}
              >
                {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setFullScreen((f) => !f)}
                title={fullScreen ? "Compact side view" : "Expand full screen"}
                className="p-2 rounded-xl hover:bg-white/15 transition hidden sm:inline-flex"
              >
                {fullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Genie AI"
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 inline-flex items-center gap-1 text-xs font-bold transition"
              >
                <X className="w-4 h-4" />
                <span className="hidden sm:inline">Back to Store</span>
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Canvas */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
          <div className="max-w-5xl mx-auto space-y-6">
            {/* Empty Welcome + Suggestion Cards */}
            {messages.length === 0 && (
              <div className="space-y-6 py-4">
                <div className="bg-white rounded-3xl p-6 sm:p-8 border border-orange-100 shadow-sm text-center max-w-2xl mx-auto">
                  <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-gradient-to-br from-[#fc8019] to-amber-400 text-white flex items-center justify-center shadow-lg">
                    <Sparkles className="w-7 h-7" />
                  </div>
                  <h3 className="text-xl sm:text-2xl font-extrabold text-zinc-900">
                    {user
                      ? `Hi ${user.name}, what are you craving?`
                      : "Meet Twiggy Genie AI"}
                  </h3>
                  <p className="text-sm text-zinc-500 mt-2 leading-relaxed">
                    I show the <strong>Top 3 safe picks</strong> as interactive cards — automatically ranked by{" "}
                    <strong>best rating</strong> first, or by <strong>delivery time (distance)</strong> /{" "}
                    <strong>lowest price</strong> whenever you mention it.
                  </p>
                  {!user && (
                    <button
                      type="button"
                      onClick={onNeedAuth}
                      className="mt-4 px-6 py-2.5 rounded-2xl bg-[#fc8019] hover:bg-[#e06d0c] text-white text-sm font-extrabold shadow-md transition"
                    >
                      Sign In or Try Instant Demo
                    </button>
                  )}
                </div>

                {usual && user && (
                  <div className="max-w-2xl mx-auto p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
                    <div className="text-xs text-amber-900">
                      <p className="font-extrabold flex items-center gap-1.5">
                        <RotateCcw className="w-4 h-4 text-amber-600" />
                        Reorder your usual from {usual.restaurantName}
                      </p>
                      <p className="text-[11px] opacity-80 mt-0.5">
                        {usual.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                      </p>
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
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shrink-0"
                    >
                      Reorder
                    </button>
                  </div>
                )}

                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-3 text-center">
                    Smart Suggestions — Click any to try
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {suggestions.map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => sendMessage(s.prompt)}
                        className="text-left p-4 rounded-2xl bg-white border border-zinc-200 hover:border-[#fc8019] hover:shadow-md transition group flex flex-col justify-between gap-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-extrabold text-zinc-900 group-hover:text-[#e06d0c] transition">
                            {s.label}
                          </p>
                          {s.badge && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-[#e06d0c] border border-orange-100 shrink-0">
                              {s.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-500">{s.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Chat Messages */}
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              const traceOpen = expandedTraceIds[msg.id] ?? false;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                >
                  {!isUser && (msg.toolTrace.length > 0 || msg.latencyMs) && (
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                      {msg.toolTrace.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTraceIds((prev) => ({
                              ...prev,
                              [msg.id]: !traceOpen,
                            }))
                          }
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-600 bg-white border border-zinc-200 px-2.5 py-1 rounded-full hover:border-[#fc8019] transition"
                        >
                          <Wrench className="w-3 h-3 text-[#fc8019]" />
                          {msg.toolTrace.length} MCP tool call
                          {msg.toolTrace.length > 1 ? "s" : ""}
                          {traceOpen ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>
                      )}
                      {msg.latencyMs !== undefined && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-400">
                          <Zap className="w-3 h-3 text-amber-500" />
                          {(msg.latencyMs / 1000).toFixed(1)}s
                        </span>
                      )}
                    </div>
                  )}

                  {!isUser && traceOpen && msg.toolTrace.length > 0 && (
                    <div className="mb-2 w-full max-w-2xl bg-zinc-900 text-zinc-100 rounded-2xl p-3 text-[11px] font-mono space-y-1.5">
                      {msg.toolTrace.map((t, i) => (
                        <div
                          key={`${msg.id}_t_${i}`}
                          className="flex items-start gap-2 border-b border-zinc-800 last:border-0 pb-1.5 last:pb-0"
                        >
                          {t.ok ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <span className="text-orange-300 font-semibold">
                              {t.name}
                            </span>{" "}
                            <span className="text-zinc-500">({t.durationMs}ms)</span>
                            <div className="text-zinc-300 break-words">
                              {t.resultSummary}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div
                    className={`rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                      isUser
                        ? "max-w-xl bg-[#fc8019] text-white rounded-br-sm whitespace-pre-wrap"
                        : "max-w-3xl bg-white border border-zinc-200 text-zinc-800 rounded-bl-sm"
                    }`}
                  >
                    {isUser ? msg.content : <FormattedMessage content={msg.content} />}
                  </div>

                  {/* Interactive Top-3 Option Cards + View All Pop-up */}
                  {!isUser && msg.recommendations && msg.recommendations.length > 0 && (
                    <TopOptionsGrid
                      cards={msg.recommendations}
                      allCards={msg.allRecommendations ?? msg.recommendations}
                      totalMatches={msg.totalMatches}
                      sortBy={msg.sortByApplied ?? "rating"}
                      onQuickAdd={onQuickAddDish}
                      onOpenMenu={onOpenRestaurantMenu}
                      onViewAll={() =>
                        setModalOptions({
                          cards: msg.allRecommendations ?? msg.recommendations!,
                          sortBy: msg.sortByApplied ?? "rating",
                        })
                      }
                    />
                  )}

                  {/* Clickable Refinement / Follow-up Chips */}
                  {!isUser &&
                    msg.followUpSuggestions &&
                    msg.followUpSuggestions.length > 0 &&
                    !streaming && (
                      <div className="flex flex-wrap gap-1.5 mt-2.5">
                        {msg.followUpSuggestions.map((fu) => (
                          <button
                            key={fu}
                            type="button"
                            onClick={() => sendMessage(fu)}
                            className="text-xs font-semibold px-3 py-1.5 rounded-full bg-white border border-orange-200 text-[#e06d0c] hover:bg-orange-50 hover:border-[#fc8019] transition shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                          >
                            {fu}
                          </button>
                        ))}
                      </div>
                    )}

                  {/* Inline Preview Card */}
                  {!isUser && msg.previewData && !msg.placedOrder && (
                    <div className="mt-3 w-full max-w-lg bg-orange-50 border-2 border-[#fc8019] rounded-2xl p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-sm font-extrabold text-[#e06d0c]">
                        <span>Preview · {msg.previewData.restaurant.name}</span>
                        <span>₹{msg.previewData.total}</span>
                      </div>
                      <p className="text-xs text-zinc-600">
                        ETA ~{msg.previewData.estimatedEtaMinutes} min ·{" "}
                        {msg.previewData.items
                          .map((i) => `${i.quantity}× ${i.name}`)
                          .join(", ")}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          onConfirmPreview(
                            msg.previewData!.confirmationId,
                            msg.previewData!.requiresHighValueConfirm
                          )
                        }
                        className="w-full py-2.5 rounded-xl bg-[#1ba672] hover:bg-[#158f61] text-white text-xs font-extrabold transition"
                      >
                        {msg.previewData.requiresHighValueConfirm
                          ? `Re-confirm & Place ₹${msg.previewData.total}`
                          : `Confirm & Place ₹${msg.previewData.total}`}
                      </button>
                    </div>
                  )}

                  {/* Inline Live Order Tracker (G3) */}
                  {!isUser && msg.placedOrder && (
                    <div className="mt-3 w-full max-w-lg">
                      <OrderTracker
                        order={msg.placedOrder}
                        token={token}
                        onOrderUpdated={onOrderUpdated}
                        onCancel={onCancelOrder}
                      />
                    </div>
                  )}
                </div>
              );
            })}

            {streaming && (
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#e06d0c] bg-orange-50 border border-orange-200 px-3.5 py-2 rounded-full">
                  <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                  Genie is finding your best safe picks...
                </div>
                <div className="flex flex-wrap gap-2">
                  {liveTools.map((t, i) => (
                    <div
                      key={`live_${i}`}
                      className="text-[11px] font-mono bg-zinc-900 text-zinc-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5"
                    >
                      {t.ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      )}
                      <span className="text-orange-300">{t.name}</span>
                      <span className="text-zinc-400 truncate max-w-[260px]">
                        {t.resultSummary}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div ref={endRef} />
          </div>
        </div>

        {/* Sticky Composer */}
        <div className="p-3.5 sm:p-4 bg-white border-t border-zinc-200 shrink-0">
          <div className="max-w-5xl mx-auto">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage();
              }}
              className="flex items-center gap-2.5"
            >
              <button
                type="button"
                onClick={toggleVoiceInput}
                title="Speak your order (Web Speech)"
                className={`p-3 rounded-2xl border transition ${
                  listening
                    ? "bg-red-500 border-red-500 text-white animate-pulse"
                    : "border-zinc-200 text-zinc-600 hover:bg-zinc-50 hover:border-[#fc8019]"
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={streaming}
                placeholder='Ask Genie: "something spicy", "fastest under 30 min", or "cheapest veg under ₹200"...'
                className="flex-1 px-4 py-3 text-sm rounded-2xl bg-zinc-100 border border-transparent focus:bg-white focus:border-[#fc8019] focus:outline-none transition"
              />
              <button
                type="submit"
                disabled={streaming || !input.trim()}
                className="px-5 py-3 rounded-2xl bg-[#fc8019] hover:bg-[#e06d0c] disabled:opacity-50 text-white font-bold text-sm inline-flex items-center gap-1.5 shadow-sm transition"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </div>
        </div>
      </div>

      {modalOptions && (
        <AllOptionsModal
          cards={modalOptions.cards}
          initialSort={modalOptions.sortBy}
          onClose={() => setModalOptions(null)}
          onQuickAdd={onQuickAddDish}
          onOpenMenu={onOpenRestaurantMenu}
        />
      )}
    </div>
  );
}
