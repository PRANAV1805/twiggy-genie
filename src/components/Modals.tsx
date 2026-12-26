"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { AuthGate } from "./AuthGate";
import { CustomSelect } from "./CustomSelect";
import { ALLERGENS, CITIES, type Diet, type UserProfile } from "./types";

export function AuthModal({
  open,
  onClose,
  onAuthenticated,
}: {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: UserProfile, token: string) => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in"
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-zinc-700 shadow-md flex items-center justify-center"
        >
          <X className="w-5 h-5" />
        </button>
        <AuthGate
          embedded
          onAuthenticated={(u, t) => {
            onAuthenticated(u, t);
            onClose();
          }}
        />
      </div>
    </div>
  );
}

export function ProfileModal({
  open,
  user,
  onClose,
  onSave,
}: {
  open: boolean;
  user: UserProfile;
  onClose: () => void;
  onSave: (patch: Partial<UserProfile>) => Promise<void>;
}) {
  const [city, setCity] = useState(user.city);
  const [address, setAddress] = useState(user.address);
  const [diet, setDiet] = useState<Diet>(user.diet);
  const [allergens, setAllergens] = useState<string[]>(user.allergens);
  const [defaultBudget, setDefaultBudget] = useState(user.defaultBudget);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const toggle = (a: string) =>
    setAllergens((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-zinc-900">
            Diet &amp; Safety Profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-zinc-100 text-zinc-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-zinc-600 mb-1">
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
            <label className="block text-xs font-semibold text-zinc-600 mb-1">
              Budget (₹)
            </label>
            <input
              type="number"
              min={50}
              value={defaultBudget}
              onChange={(e) => setDefaultBudget(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm rounded-xl border border-zinc-200"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-600 mb-1">
            Delivery Address
          </label>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-xl border border-zinc-200"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-600 mb-1.5">
            Diet Preference
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {(["jain", "veg", "eggetarian", "nonveg"] as Diet[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDiet(d)}
                className={`py-2 text-xs font-bold rounded-xl border capitalize transition ${
                  diet === d
                    ? "bg-[#fc8019] text-white border-[#fc8019]"
                    : "bg-white text-zinc-600 border-zinc-200"
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-600 mb-1.5">
            Blocked Allergens (Hard-enforced in code)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {ALLERGENS.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => toggle(a)}
                className={`px-3 py-1 text-xs font-semibold rounded-full border capitalize transition ${
                  allergens.includes(a)
                    ? "bg-red-500 text-white border-red-500"
                    : "bg-zinc-50 text-zinc-600 border-zinc-200"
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
            await onSave({ city, address, diet, allergens, defaultBudget });
            setSaving(false);
            onClose();
          }}
          className="w-full py-2.5 rounded-xl bg-[#fc8019] hover:bg-[#e06d0c] disabled:opacity-60 text-white text-sm font-bold shadow-md transition"
        >
          {saving ? "Saving..." : "Save Profile"}
        </button>
      </div>
    </div>
  );
}
