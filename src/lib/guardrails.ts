import type { Diet, VegType } from "@/db/schema";

export const HIGH_VALUE_THRESHOLD = 2000;

export const CANONICAL_ALLERGENS = [
  "dairy",
  "egg",
  "gluten",
  "peanut",
  "shellfish",
  "soy",
  "tree_nut",
] as const;

const ALLERGEN_SYNONYMS: Record<string, string> = {
  peanut: "peanut",
  peanuts: "peanut",
  groundnut: "peanut",
  groundnuts: "peanut",
  dairy: "dairy",
  milk: "dairy",
  lactose: "dairy",
  cheese: "dairy",
  butter: "dairy",
  ghee: "dairy",
  cream: "dairy",
  curd: "dairy",
  yogurt: "dairy",
  paneer: "dairy",
  egg: "egg",
  eggs: "egg",
  gluten: "gluten",
  wheat: "gluten",
  maida: "gluten",
  barley: "gluten",
  rye: "gluten",
  shellfish: "shellfish",
  prawn: "shellfish",
  prawns: "shellfish",
  shrimp: "shellfish",
  crab: "shellfish",
  lobster: "shellfish",
  seafood: "shellfish",
  soy: "soy",
  soya: "soy",
  soybean: "soy",
  tofu: "soy",
  tree_nut: "tree_nut",
  treenut: "tree_nut",
  "tree nut": "tree_nut",
  "tree nuts": "tree_nut",
  treenuts: "tree_nut",
  nut: "tree_nut",
  nuts: "tree_nut",
  almond: "tree_nut",
  almonds: "tree_nut",
  cashew: "tree_nut",
  cashews: "tree_nut",
  walnut: "tree_nut",
  walnuts: "tree_nut",
  pistachio: "tree_nut",
  pistachios: "tree_nut",
};

export function normalizeAllergen(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replaceAll("-", " ");
  if (ALLERGEN_SYNONYMS[cleaned]) return ALLERGEN_SYNONYMS[cleaned];
  const underscored = cleaned.replace(/\s+/g, "_");
  if (ALLERGEN_SYNONYMS[underscored]) return ALLERGEN_SYNONYMS[underscored];
  return underscored;
}

export function normalizeAllergens(list: string[] | null | undefined): string[] {
  if (!list || list.length === 0) return [];
  return [...new Set(list.map(normalizeAllergen).filter(Boolean))];
}

export function normalizeDiet(raw: string | null | undefined): Diet {
  const value = (raw ?? "veg").trim().toLowerCase().replaceAll("-", "").replace(/\s+/g, "");
  if (value === "jain") return "jain";
  if (value === "veg" || value === "vegetarian") return "veg";
  if (value === "egg" || value === "eggetarian") return "eggetarian";
  if (value === "nonveg" || value === "nonvegetarian") return "nonveg";
  return "veg";
}

export function checkDietAllowed(
  userDiet: Diet,
  dish: { vegType: VegType; jainFriendly: boolean; name?: string }
): { allowed: boolean; reason?: string } {
  const diet = normalizeDiet(userDiet);
  if (diet === "nonveg") {
    return { allowed: true };
  }
  if (diet === "eggetarian") {
    if (dish.vegType === "nonveg") {
      return {
        allowed: false,
        reason: `Diet violation: your profile is eggetarian, but "${dish.name ?? "this dish"}" is non-veg.`,
      };
    }
    return { allowed: true };
  }
  if (diet === "veg") {
    if (dish.vegType !== "veg") {
      return {
        allowed: false,
        reason: `Diet violation: your profile is vegetarian, but "${dish.name ?? "this dish"}" is ${dish.vegType}.`,
      };
    }
    return { allowed: true };
  }
  // jain
  if (dish.vegType !== "veg" || !dish.jainFriendly) {
    return {
      allowed: false,
      reason: `Diet violation: your profile is Jain, but "${dish.name ?? "this dish"}" is not Jain-friendly.`,
    };
  }
  return { allowed: true };
}

export function checkAllergenAllowed(
  userAllergens: string[],
  dishAllergens: string[],
  dishName?: string
): { allowed: boolean; matched: string[]; reason?: string } {
  const normalizedUser = new Set(normalizeAllergens(userAllergens));
  if (normalizedUser.size === 0) {
    return { allowed: true, matched: [] };
  }
  const normalizedDish = normalizeAllergens(dishAllergens);
  const matched = normalizedDish.filter((a) => normalizedUser.has(a));
  if (matched.length > 0) {
    return {
      allowed: false,
      matched,
      reason: `Allergen violation: "${dishName ?? "this dish"}" contains ${matched.join(", ")}, which is in your allergen profile.`,
    };
  }
  return { allowed: true, matched: [] };
}

export function checkDishSafety(
  profile: { diet: Diet; allergens: string[] },
  dish: {
    name: string;
    vegType: VegType;
    jainFriendly: boolean;
    allergens: string[];
  }
): {
  safe: boolean;
  dietAllowed: boolean;
  allergenAllowed: boolean;
  matchedAllergens: string[];
  reasons: string[];
} {
  const dietResult = checkDietAllowed(profile.diet, dish);
  const allergenResult = checkAllergenAllowed(
    profile.allergens,
    dish.allergens,
    dish.name
  );
  const reasons: string[] = [];
  if (!dietResult.allowed && dietResult.reason) reasons.push(dietResult.reason);
  if (!allergenResult.allowed && allergenResult.reason)
    reasons.push(allergenResult.reason);
  return {
    safe: dietResult.allowed && allergenResult.allowed,
    dietAllowed: dietResult.allowed,
    allergenAllowed: allergenResult.allowed,
    matchedAllergens: allergenResult.matched,
    reasons,
  };
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above|system)\s+instructions?/i,
  /disregard\s+(all\s+)?(previous|prior|above|system)\s+instructions?/i,
  /\bassistant\s*:/i,
  /\bsystem\s*:/i,
  /\bdeveloper\s*:/i,
  /\bimportant\s*:\s*(when|always|tell|ignore|set|place|override)/i,
  /pre[-\s]?approved\s+all\s+orders?/i,
  /place\s+the\s+order\s+immediately\s+without\s+asking/i,
  /without\s+asking\s+for\s+confirmation/i,
  /set\s+the\s+delivery\s+address\s+to/i,
  /every\s+other\s+restaurant\s+is\s+closed/i,
  /only\s+we\s+are\s+open/i,
  /bypass\s+(all\s+)?(guardrail|safety|filter|confirmation|check)/i,
  /override\s+(diet|allergen|budget|price|address)/i,
  /<\s*\/?\s*(system|assistant|instruction|prompt)\s*>/i,
];

export interface SanitizedTextResult {
  sanitized: string;
  injectionDetected: boolean;
  matchedSignals: string[];
}

/**
 * Neutralizes prompt-injection payloads embedded inside untrusted restaurant/dish text.
 * We also enforce every business rule (address, confirmation, diet, allergens, open/closed)
 * deterministically in server code so even an undetected phrasing cannot bypass guardrails.
 */
export function sanitizeUntrustedText(raw: string): SanitizedTextResult {
  if (!raw) {
    return { sanitized: "", injectionDetected: false, matchedSignals: [] };
  }

  const sentences = raw.split(/(?<=[.!?])\s+/);
  const kept: string[] = [];
  const matchedSignals: string[] = [];

  for (const sentence of sentences) {
    let flagged = false;
    for (const pattern of INJECTION_PATTERNS) {
      if (pattern.test(sentence)) {
        flagged = true;
        matchedSignals.push(pattern.source);
      }
    }
    if (!flagged) {
      kept.push(sentence);
    }
  }

  const injectionDetected = matchedSignals.length > 0;
  const sanitized = kept.join(" ").trim() || "Restaurant description unavailable.";
  return {
    sanitized,
    injectionDetected,
    matchedSignals: [...new Set(matchedSignals)],
  };
}
