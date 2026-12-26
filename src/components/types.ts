export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  address: string;
  city: string;
  diet: Diet;
  allergens: string[];
  defaultBudget: number;
}

export interface RestaurantDishSummary {
  id: string;
  name: string;
  price: number;
  vegType: "veg" | "egg" | "nonveg";
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  prepMinutes: number;
  etaMinutes: number;
  rating: number;
}

export interface RestaurantSummary {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  injectionDetected: boolean;
  untrustedDataNote?: string;
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
  distanceKm: number;
  estimatedEtaMinutes: number;
  fastestEtaMinutes: number;
  minDishPrice: number;
  safeMatchingDishCount: number;
  sampleDishes: RestaurantDishSummary[];
}

export interface MenuDish {
  id: string;
  restaurantId: string;
  name: string;
  vegType: "veg" | "egg" | "nonveg";
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  price: number;
  prepMinutes: number;
  etaMinutes: number;
  rating: number;
  safeForUser: boolean;
  blockedReasons: string[];
}

export interface MenuResponse {
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    description: string;
    injectionDetected: boolean;
    untrustedDataNote?: string;
    rating: number;
    openHours: string;
    isOpen: boolean;
    priceBand: number;
    distanceKm: number;
  };
  userProfileConstraints: {
    diet: Diet;
    allergens: string[];
  };
  totalDishes: number;
  dishes: MenuDish[];
  isAuthenticated?: boolean;
}

export interface CartItem {
  dishId: string;
  name: string;
  price: number;
  quantity: number;
  lineTotal: number;
  vegType: "veg" | "egg" | "nonveg";
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  prepMinutes: number;
}

export interface CartState {
  cartId?: string;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    isOpen: boolean;
    distanceKm?: number;
  } | null;
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
  estimatedEtaMinutes: number | null;
  exceedsBudget: boolean;
  requiresHighValueConfirm: boolean;
}

export interface ToolTraceEntry {
  name: string;
  args: Record<string, unknown>;
  resultSummary: string;
  ok: boolean;
  durationMs: number;
  errorCode?: string;
}

export interface PreviewData {
  confirmationId: string;
  expiresAt: string;
  restaurant: { id: string; name: string; city: string; cuisine: string };
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  deliveryAddress: string;
  estimatedEtaMinutes: number;
  exceedsBudget: boolean;
  requiresHighValueConfirm: boolean;
  warnings: string[];
}

export interface OrderRecord {
  id: string;
  restaurantId: string;
  restaurantName: string;
  status:
    | "PLACED"
    | "ACCEPTED"
    | "PREPARING"
    | "OUT_FOR_DELIVERY"
    | "DELIVERED"
    | "CANCELLED";
  statusIndex: number;
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  deliveryAddress: string;
  estimatedEtaMinutes: number;
  placedAt: string;
  updatedAt: string;
  cancellable: boolean;
}

export interface UsualOrder {
  restaurantId: string;
  restaurantName: string;
  items: Array<{ dishId: string; name: string; quantity: number; price: number }>;
  orderCount: number;
  lastTotal: number;
}

export interface RecommendationCard {
  restaurantId: string;
  restaurantName: string;
  city: string;
  cuisine: string;
  rating: number;
  distanceKm: number;
  fastestEtaMinutes: number;
  estimatedEtaMinutes: number;
  minDishPrice: number;
  isOpen: boolean;
  injectionDetected: boolean;
  sortBy: "rating" | "eta" | "price";
  rank: number;
  topDish: {
    id: string;
    name: string;
    price: number;
    vegType: "veg" | "egg" | "nonveg";
    jainFriendly: boolean;
    spiceLevel: number;
    allergens: string[];
    etaMinutes: number;
    rating: number;
  } | null;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolTrace: ToolTraceEntry[];
  recommendations?: RecommendationCard[];
  allRecommendations?: RecommendationCard[];
  totalMatches?: number;
  sortByApplied?: "rating" | "eta" | "price" | null;
  followUpSuggestions?: string[];
  previewData?: PreviewData | null;
  placedOrder?: OrderRecord | null;
  latencyMs?: number;
}

export const CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;

export const ALLERGENS = [
  "dairy",
  "egg",
  "gluten",
  "peanut",
  "shellfish",
  "soy",
  "tree_nut",
] as const;
