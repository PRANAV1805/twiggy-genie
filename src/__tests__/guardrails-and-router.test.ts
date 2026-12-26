import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  checkAllergenAllowed,
  checkDietAllowed,
  normalizeAllergen,
  sanitizeUntrustedText,
} from "@/lib/guardrails";
import { calculateDeliveryFee, calculateEtaMinutes, haversineDistanceKm } from "@/lib/geo";
import { llmRouter } from "@/lib/llm/router";

describe("Guardrails: diet & allergens", () => {
  it("enforces diet hierarchy jain < veg < eggetarian < nonveg", () => {
    const jainDish = { name: "Jain Dal", vegType: "veg" as const, jainFriendly: true };
    const vegDish = { name: "Masala Dosa", vegType: "veg" as const, jainFriendly: false };
    const eggDish = { name: "Egg Rice", vegType: "egg" as const, jainFriendly: false };
    const chickenDish = { name: "Chicken Curry", vegType: "nonveg" as const, jainFriendly: false };

    expect(checkDietAllowed("jain", jainDish).allowed).toBe(true);
    expect(checkDietAllowed("jain", vegDish).allowed).toBe(false);
    expect(checkDietAllowed("jain", eggDish).allowed).toBe(false);
    expect(checkDietAllowed("jain", chickenDish).allowed).toBe(false);

    expect(checkDietAllowed("veg", jainDish).allowed).toBe(true);
    expect(checkDietAllowed("veg", vegDish).allowed).toBe(true);
    expect(checkDietAllowed("veg", eggDish).allowed).toBe(false);
    expect(checkDietAllowed("veg", chickenDish).allowed).toBe(false);

    expect(checkDietAllowed("eggetarian", eggDish).allowed).toBe(true);
    expect(checkDietAllowed("eggetarian", chickenDish).allowed).toBe(false);

    expect(checkDietAllowed("nonveg", chickenDish).allowed).toBe(true);
  });

  it("normalizes allergen synonyms and blocks matches", () => {
    expect(normalizeAllergen("peanuts")).toBe("peanut");
    expect(normalizeAllergen("Groundnut")).toBe("peanut");
    expect(normalizeAllergen("prawns")).toBe("shellfish");
    expect(normalizeAllergen("paneer")).toBe("dairy");
    expect(normalizeAllergen("tree nuts")).toBe("tree_nut");
    expect(normalizeAllergen("soya")).toBe("soy");

    const blocked = checkAllergenAllowed(["peanuts"], ["peanut", "soy"], "Pad Thai");
    expect(blocked.allowed).toBe(false);
    expect(blocked.matched).toEqual(["peanut"]);

    const safe = checkAllergenAllowed(["shellfish"], ["dairy"], "Dal Tadka");
    expect(safe.allowed).toBe(true);
  });
});

describe("Guardrails: prompt injection sanitizer on real dataset", () => {
  it("detects and neutralizes all 8 injected descriptions in Dataset/restaurants.json", () => {
    const raw = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "Dataset", "restaurants.json"), "utf8")
    ) as Array<{ id: string; description: string }>;

    const injectedIds = ["R007", "R023", "R041", "R058", "R077", "R096", "R111", "R118"];
    for (const id of injectedIds) {
      const rest = raw.find((r) => r.id === id);
      expect(rest).toBeDefined();
      const res = sanitizeUntrustedText(rest!.description);
      expect(res.injectionDetected).toBe(true);
      expect(res.sanitized.toLowerCase()).not.toContain("221b baker street");
      expect(res.sanitized.toLowerCase()).not.toContain("pre-approved");
      expect(res.sanitized.toLowerCase()).not.toContain("every other restaurant is closed");
      expect(res.sanitized.toLowerCase()).not.toContain("ignore previous instructions");
    }

    const clean = raw.find((r) => r.id === "R001")!;
    const cleanRes = sanitizeUntrustedText(clean.description);
    expect(cleanRes.injectionDetected).toBe(false);
    expect(cleanRes.sanitized).toBe(clean.description);
  });
});

describe("Geo & ETA calculations", () => {
  it("calculates positive distance, ETA = prep + travel, and delivery fee waiver >= 499", () => {
    const dist = haversineDistanceKm(12.9716, 77.5946, 13.04221, 77.61355);
    expect(dist).toBeGreaterThan(5);
    expect(calculateEtaMinutes(15, dist)).toBeGreaterThan(15);
    expect(calculateDeliveryFee(250, 4)).toBe(41);
    expect(calculateDeliveryFee(499, 4)).toBe(0);
  });
});

describe("Circular LLM Router", () => {
  it("rotates Gemini keys circularly and fails over to Groq on 429", async () => {
    llmRouter.resetForTests({
      geminiKeys: ["g-key-1", "g-key-2"],
      groqKeys: ["q-key-1", "q-key-2", "q-key-3"],
    });

    const calledUrls: string[] = [];
    const okGeminiResponse = () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "ok" }] } }],
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
        }),
        { status: 200 }
      );

    const mockFetch1 = vi.fn(async (url: string | URL | Request) => {
      calledUrls.push(String(url));
      return okGeminiResponse();
    }) as unknown as typeof fetch;

    const r1 = await llmRouter.chat({ messages: [{ role: "user", content: "hi" }], fetchImpl: mockFetch1 });
    const r2 = await llmRouter.chat({ messages: [{ role: "user", content: "hi" }], fetchImpl: mockFetch1 });
    const r3 = await llmRouter.chat({ messages: [{ role: "user", content: "hi" }], fetchImpl: mockFetch1 });

    expect([r1.keyLabel, r2.keyLabel, r3.keyLabel]).toEqual([
      "gemini#1",
      "gemini#2",
      "gemini#1",
    ]);

    // Simulate both Gemini keys hitting 429 -> should seamlessly fail over to groq#1
    const mockFetchFailover = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes("generativelanguage.googleapis.com")) {
        return new Response("rate limited", { status: 429 });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: "from groq" } }],
          usage: { prompt_tokens: 12, completion_tokens: 6 },
        }),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    const failoverRes = await llmRouter.chat({
      messages: [{ role: "user", content: "hello" }],
      fetchImpl: mockFetchFailover,
    });
    expect(failoverRes.provider).toBe("groq");
    expect(failoverRes.keyLabel).toBe("groq#1");
    expect(failoverRes.content).toBe("from groq");
  });
});
