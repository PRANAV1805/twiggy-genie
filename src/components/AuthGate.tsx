"use client";

import { useState } from "react";
import { ShieldCheck, Sparkles, UtensilsCrossed } from "lucide-react";
import { CustomSelect } from "./CustomSelect";
import { ALLERGENS, CITIES, type Diet, type UserProfile } from "./types";

interface AuthGateProps {
  embedded?: boolean;
  onAuthenticated: (user: UserProfile, token: string) => void;
}

export function AuthGate({ embedded = false, onAuthenticated }: AuthGateProps) {
  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState<string>("Bengaluru");
  const [address, setAddress] = useState("Indiranagar 100ft Rd, Bengaluru");
  const [diet, setDiet] = useState<Diet>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [defaultBudget, setDefaultBudget] = useState(500);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const toggleAllergen = (a: string) => {
    setAllergens((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const payload =
        mode === "signup"
          ? { email, password, name, city, address, diet, allergens, defaultBudget }
          : { email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Authentication failed.");
        return;
      }
      onAuthenticated(data.user, data.token);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickDemo() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/eval/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Demo Foodie",
          diet: "veg",
          allergens: ["peanut"],
          city: "Bengaluru",
          budget: 500,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Could not create demo session.");
        return;
      }
      onAuthenticated(
        {
          id: data.user.id,
          email: "demo@twiggy.local",
          name: "Demo Foodie",
          address: data.user.address,
          city: data.user.city,
          diet: data.user.diet,
          allergens: data.user.allergens,
          defaultBudget: data.user.budget,
        },
        data.token
      );
    } catch {
      setError("Could not start demo session.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className={
        embedded
          ? "w-full"
          : "min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-orange-50 via-[#faf9f7] to-amber-50"
      }
    >
      <div
        className={
          embedded
            ? "w-full grid md:grid-cols-2 bg-white overflow-hidden"
            : "w-full max-w-4xl grid md:grid-cols-2 bg-white rounded-3xl shadow-xl border border-orange-100 overflow-hidden"
        }
      >
        {/* Brand Panel */}
        <div className="p-8 md:p-10 bg-gradient-to-br from-orange-500 to-amber-600 text-white flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 bg-white/15 backdrop-blur px-3 py-1.5 rounded-full text-xs font-medium mb-6">
              <Sparkles className="w-3.5 h-3.5" />
              Powered by MCP · 120 Restaurants · 6 Cities
            </div>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-2xl bg-white text-orange-600 flex items-center justify-center shadow-sm">
                <UtensilsCrossed className="w-6 h-6" />
              </div>
              <h1 className="text-3xl font-bold tracking-tight">Twiggy Genie</h1>
            </div>
            <p className="text-orange-50 text-sm leading-relaxed">
              Order food safely from chat or any MCP-compatible AI assistant. Every
              diet rule, allergen block, budget alert, and confirmation token is
              enforced in server code.
            </p>
          </div>

          <div className="space-y-3 mt-8 text-xs text-orange-50">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-200" />
              <span>
                Hard-blocks allergens &amp; diet violations even against prompt-injected
                restaurant descriptions.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-200" />
              <span>
                Two-phase checkout: <code className="bg-black/15 px-1 rounded">preview_order</code> → explicit confirmation → <code className="bg-black/15 px-1 rounded">place_order</code>.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-200" />
              <span>
                Supports English, Hinglish, voice ordering &amp; live SSE order tracking.
              </span>
            </div>
          </div>
        </div>

        {/* Form Panel */}
        <div className="p-8">
          <div className="flex gap-1 bg-zinc-100 p-1 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-lg transition ${
                mode === "signup"
                  ? "bg-white text-zinc-900 shadow-sm"
                  : "text-zinc-500 hover:text-zinc-700"
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-lg transition ${
                mode === "login"
                  ? "bg-white text-zinc-900 shadow-sm"
                  : "text-zinc-500 hover:text-zinc-700"
              }`}
            >
              Log In
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "signup" && (
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Name
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Kiran Kumar"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-zinc-200 focus:outline-none focus:ring-2 focus:ring-orange-400"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3 py-2 text-sm rounded-xl border border-zinc-200 focus:outline-none focus:ring-2 focus:ring-orange-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className="w-full px-3 py-2 text-sm rounded-xl border border-zinc-200 focus:outline-none focus:ring-2 focus:ring-orange-400"
              />
            </div>

            {mode === "signup" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 mb-1">
                      City
                    </label>
                    <CustomSelect
                      value={city}
                      onChange={setCity}
                      variant="field"
                      fullWidth
                      options={CITIES.map((c) => ({ value: c, label: c }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 mb-1">
                      Budget (₹)
                    </label>
                    <input
                      type="number"
                      min={50}
                      max={20000}
                      value={defaultBudget}
                      onChange={(e) => setDefaultBudget(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-zinc-200 focus:outline-none focus:ring-2 focus:ring-orange-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">
                    Delivery Address
                  </label>
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street, Area, City"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-zinc-200 focus:outline-none focus:ring-2 focus:ring-orange-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">
                    Diet Preference
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(["jain", "veg", "eggetarian", "nonveg"] as Diet[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDiet(d)}
                        className={`py-1.5 text-xs font-medium rounded-lg border capitalize transition ${
                          diet === d
                            ? "bg-orange-500 text-white border-orange-500"
                            : "bg-white text-zinc-600 border-zinc-200 hover:border-orange-300"
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">
                    Allergens to Block
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALLERGENS.map((a) => {
                      const active = allergens.includes(a);
                      return (
                        <button
                          key={a}
                          type="button"
                          onClick={() => toggleAllergen(a)}
                          className={`px-2.5 py-1 text-xs rounded-full border transition ${
                            active
                              ? "bg-red-500 text-white border-red-500"
                              : "bg-zinc-50 text-zinc-600 border-zinc-200 hover:border-red-300"
                          }`}
                        >
                          {a.replace("_", " ")}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {error && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition shadow-sm"
            >
              {loading
                ? "Please wait..."
                : mode === "signup"
                  ? "Start Ordering with Genie"
                  : "Log In"}
            </button>
          </form>

          <div className="mt-4 pt-4 border-t border-zinc-100">
            <button
              type="button"
              disabled={loading}
              onClick={handleQuickDemo}
              className="w-full py-2 text-xs font-medium text-orange-700 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-xl transition"
            >
              Try Instant Demo (Veg · No Peanuts · Bengaluru · ₹500)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
