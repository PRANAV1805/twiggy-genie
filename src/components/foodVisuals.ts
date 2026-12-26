export interface CuisineVisual {
  name: string;
  emoji: string;
  gradient: string;
  chipBg: string;
  accentText: string;
  tagline: string;
}

export const CUISINE_VISUALS: Record<string, CuisineVisual> = {
  Biryani: {
    name: "Biryani",
    emoji: "🍛",
    gradient: "from-amber-700 via-orange-600 to-rose-700",
    chipBg: "bg-amber-50 border-amber-200 text-amber-900",
    accentText: "text-amber-700",
    tagline: "Fragrant basmati & royal spices",
  },
  "South Indian": {
    name: "South Indian",
    emoji: "🥞",
    gradient: "from-emerald-700 via-teal-600 to-amber-600",
    chipBg: "bg-emerald-50 border-emerald-200 text-emerald-900",
    accentText: "text-emerald-700",
    tagline: "Crisp dosas & filter coffee vibes",
  },
  "North Indian": {
    name: "North Indian",
    emoji: "🥘",
    gradient: "from-orange-600 via-red-600 to-amber-700",
    chipBg: "bg-orange-50 border-orange-200 text-orange-900",
    accentText: "text-orange-700",
    tagline: "Rich gravies, tandoor & naan",
  },
  Chinese: {
    name: "Chinese",
    emoji: "🍜",
    gradient: "from-rose-700 via-red-600 to-orange-600",
    chipBg: "bg-rose-50 border-rose-200 text-rose-900",
    accentText: "text-rose-700",
    tagline: "Wok-tossed noodles & fiery starters",
  },
  "Street Food": {
    name: "Street Food",
    emoji: "🌮",
    gradient: "from-yellow-600 via-orange-500 to-red-600",
    chipBg: "bg-yellow-50 border-yellow-200 text-yellow-900",
    accentText: "text-yellow-700",
    tagline: "Tangy chaat & evening cravings",
  },
  Desserts: {
    name: "Desserts",
    emoji: "🍨",
    gradient: "from-pink-600 via-fuchsia-600 to-rose-500",
    chipBg: "bg-pink-50 border-pink-200 text-pink-900",
    accentText: "text-pink-700",
    tagline: "Sweet scoops & indulgent treats",
  },
  Healthy: {
    name: "Healthy",
    emoji: "🥗",
    gradient: "from-lime-700 via-emerald-600 to-teal-600",
    chipBg: "bg-lime-50 border-lime-200 text-lime-900",
    accentText: "text-lime-700",
    tagline: "Fresh bowls & clean protein",
  },
  Seafood: {
    name: "Seafood",
    emoji: "🦐",
    gradient: "from-sky-700 via-cyan-600 to-blue-700",
    chipBg: "bg-sky-50 border-sky-200 text-sky-900",
    accentText: "text-sky-700",
    tagline: "Coastal curries & fresh catch",
  },
};

export const CUISINE_LIST = Object.values(CUISINE_VISUALS);

export function getCuisineVisual(cuisine: string): CuisineVisual {
  return (
    CUISINE_VISUALS[cuisine] ?? {
      name: cuisine,
      emoji: "🍽️",
      gradient: "from-orange-500 via-amber-500 to-red-500",
      chipBg: "bg-orange-50 border-orange-200 text-orange-900",
      accentText: "text-orange-700",
      tagline: "Freshly prepared near you",
    }
  );
}

/** Deterministic promotional ribbon matching Swiggy's card aesthetic */
export function getRestaurantPromoBadge(id: string, minPrice: number, rating: number): string {
  const num = Number(id.replace(/\D/g, "")) || 1;
  if (minPrice <= 150) return `ITEMS AT ₹${minPrice}`;
  if (rating >= 4.5) return "TOP RATED · FREE DELIVERY >₹499";
  if (num % 4 === 0) return "20% OFF UP TO ₹80";
  if (num % 3 === 0) return "₹50 OFF ABOVE ₹249";
  if (num % 2 === 0) return "FREE DELIVERY ABOVE ₹499";
  return `STARTS AT ₹${minPrice}`;
}

export function getDishEmoji(name: string, cuisine?: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("biryani") || lower.includes("pulao")) return "🍛";
  if (lower.includes("dosa") || lower.includes("uttapam")) return "🥞";
  if (lower.includes("idli") || lower.includes("vada")) return "⚪";
  if (lower.includes("noodle") || lower.includes("hakka") || lower.includes("chow")) return "🍜";
  if (lower.includes("fried rice")) return "🍚";
  if (lower.includes("prawn") || lower.includes("fish") || lower.includes("crab")) return "🦐";
  if (lower.includes("chicken") || lower.includes("tikka")) return "🍗";
  if (lower.includes("paneer") || lower.includes("dal") || lower.includes("curry")) return "🥘";
  if (lower.includes("salad") || lower.includes("bowl") || lower.includes("sprout")) return "🥗";
  if (lower.includes("gulab") || lower.includes("ice cream") || lower.includes("cake") || lower.includes("brownie") || lower.includes("halwa") || lower.includes("kulfi")) return "🍨";
  if (lower.includes("chaat") || lower.includes("pani puri") || lower.includes("samosa") || lower.includes("pav")) return "🥟";
  if (lower.includes("soup") || lower.includes("manchurian")) return "🍲";
  if (lower.includes("roll") || lower.includes("kathi")) return "🌯";
  if (lower.includes("upma") || lower.includes("pongal")) return "🥣";
  return getCuisineVisual(cuisine ?? "").emoji;
}
