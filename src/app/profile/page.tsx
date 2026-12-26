"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { AppNavbar } from "@/components/AppNavbar";
import { CustomSelect } from "@/components/CustomSelect";
import { ALLERGENS, CITIES, type Diet } from "@/components/types";

export default function ProfilePage() {
  const { authChecked, user, saveProfile } = useApp();
  const [city, setCity] = useState("Bengaluru");
  const [address, setAddress] = useState("");
  const [diet, setDiet] = useState<Diet>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [defaultBudget, setDefaultBudget] = useState(500);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setCity(user.city);
    setAddress(user.address);
    setDiet(user.diet);
    setAllergens(user.allergens);
    setDefaultBudget(user.defaultBudget);
  }, [user]);

  const toggle = (a: string) =>
    setAllergens((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );

  return (
    <div className="min-h-screen flex flex-col bg-[#f8f8fa]">
      <AppNavbar />

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 hover:text-[#fc8019]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Storefront
        </Link>

        {!authChecked ? (
          <div className="h-64 rounded-3xl bg-zinc-200/70 animate-pulse" />
        ) : !user ? (
          <div className="bg-white rounded-3xl border border-zinc-200 p-12 text-center space-y-3">
            <p className="font-extrabold text-lg text-zinc-900">
              Sign in to edit your diet &amp; safety profile
            </p>
            <Link
              href="/login?next=/profile"
              className="inline-block px-6 py-2.5 rounded-xl bg-[#fc8019] text-white text-sm font-bold"
            >
              Sign In / Instant Demo
            </Link>
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-zinc-200 p-6 sm:p-8 space-y-5 shadow-sm">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-orange-50 text-[#e06d0c] border border-orange-200 px-3 py-1 rounded-full mb-2">
                <ShieldCheck className="w-3.5 h-3.5" />
                Enforced in Server Code &amp; MCP Tools
              </div>
              <h1 className="text-2xl font-extrabold text-zinc-900">
                Diet &amp; Safety Profile
              </h1>
              <p className="text-xs text-zinc-500 mt-1">
                Signed in as <strong>{user.name}</strong> ({user.email})
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-zinc-600 mb-1.5">
                  Default City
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
                <label className="block text-xs font-bold text-zinc-600 mb-1.5">
                  Default Budget (₹)
                </label>
                <input
                  type="number"
                  min={50}
                  max={50000}
                  value={defaultBudget}
                  onChange={(e) => setDefaultBudget(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-zinc-200 focus:outline-none focus:border-[#fc8019]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-600 mb-1.5">
                Delivery Address
              </label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-zinc-200 focus:outline-none focus:border-[#fc8019]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-600 mb-1.5">
                Diet Preference
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(["jain", "veg", "eggetarian", "nonveg"] as Diet[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDiet(d)}
                    className={`py-2.5 text-xs font-extrabold rounded-xl border capitalize transition ${
                      diet === d
                        ? "bg-[#fc8019] text-white border-[#fc8019] shadow-sm"
                        : "bg-white text-zinc-600 border-zinc-200 hover:border-[#fc8019]"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-600 mb-1.5">
                Blocked Allergens (Hard-blocked in API &amp; MCP)
              </label>
              <div className="flex flex-wrap gap-2">
                {ALLERGENS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggle(a)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-full border capitalize transition ${
                      allergens.includes(a)
                        ? "bg-red-500 text-white border-red-500 shadow-sm"
                        : "bg-zinc-50 text-zinc-600 border-zinc-200 hover:border-red-300"
                    }`}
                  >
                    {a.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                await saveProfile({ city, address, diet, allergens, defaultBudget });
                setSaving(false);
              }}
              className="w-full py-3 rounded-2xl bg-[#fc8019] hover:bg-[#e06d0c] disabled:opacity-60 text-white text-sm font-extrabold shadow-md transition"
            >
              {saving ? "Saving..." : "Save Profile"}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
