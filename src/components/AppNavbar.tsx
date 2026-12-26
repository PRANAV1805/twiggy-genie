"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LogOut,
  MapPin,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  User,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useApp } from "./AppContext";
import { CustomSelect, type SelectOption } from "./CustomSelect";

export const CITY_OPTIONS: SelectOption[] = [
  { value: "Bengaluru", label: "Bengaluru", subtitle: "Indiranagar · 20 restaurants", icon: "🌆" },
  { value: "Mumbai", label: "Mumbai", subtitle: "Bandra West · 20 restaurants", icon: "🌊" },
  { value: "Delhi", label: "Delhi", subtitle: "Connaught Place · 20 restaurants", icon: "🏛️" },
  { value: "Hyderabad", label: "Hyderabad", subtitle: "Jubilee Hills · 20 restaurants", icon: "🕌" },
  { value: "Chennai", label: "Chennai", subtitle: "T. Nagar · 20 restaurants", icon: "🌴" },
  { value: "Pune", label: "Pune", subtitle: "Koregaon Park · 20 restaurants", icon: "⛰️" },
];

interface AppNavbarProps {
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  showSearch?: boolean;
}

export function AppNavbar({
  searchValue = "",
  onSearchChange,
  showSearch = false,
}: AppNavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, city, setCity, cart, orders, handleLogout } = useApp();

  const activeOrderCount = orders.filter(
    (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED"
  ).length;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-zinc-200/80 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3 sm:gap-5">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 shrink-0 group">
          <div className="w-10 h-10 rounded-2xl bg-[#fc8019] text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition">
            <UtensilsCrossed className="w-5 h-5" />
          </div>
          <div className="text-left hidden sm:block">
            <span className="text-lg font-extrabold tracking-tight text-zinc-900 leading-none block">
              Twiggy
            </span>
            <span className="text-[10px] font-bold text-[#fc8019] tracking-wide uppercase">
              + Genie AI
            </span>
          </div>
        </Link>

        {/* Custom City Dropdown */}
        <div className="border-r border-zinc-200/80 pr-2 sm:pr-3 shrink-0">
          <CustomSelect
            value={city}
            onChange={(nextCity) => {
              setCity(nextCity);
              if (pathname.startsWith("/restaurants/")) {
                router.push("/");
              }
            }}
            options={CITY_OPTIONS}
            variant="header"
            eyebrow="Deliver to"
            menuTitle="Choose your city"
            leadingIcon={
              <span className="w-8 h-8 rounded-xl bg-orange-50 text-[#fc8019] flex items-center justify-center">
                <MapPin className="w-4 h-4" />
              </span>
            }
          />
        </div>

        {/* Desktop Search */}
        {showSearch && onSearchChange && (
          <div className="relative flex-1 max-w-md hidden lg:block">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search for restaurants, biryani, dosa..."
              className="w-full pl-10 pr-8 py-2 text-sm rounded-xl bg-zinc-100 border border-transparent focus:bg-white focus:border-[#fc8019] focus:outline-none transition"
            />
            {searchValue && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Right Nav Links */}
        <nav className="ml-auto flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <Link
            href="/genie"
            className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-full bg-gradient-to-r from-[#fc8019] to-amber-500 hover:from-[#e06d0c] hover:to-amber-600 text-white text-xs sm:text-sm font-extrabold shadow-md transition whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Twiggy Genie AI</span>
            <span className="sm:hidden">Genie</span>
          </Link>

          {user && (
            <Link
              href="/orders"
              className={`relative p-2 sm:px-3 sm:py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition ${
                pathname.startsWith("/orders")
                  ? "bg-orange-50 text-[#e06d0c]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
              title="Orders"
            >
              <Package className="w-4 h-4" />
              <span className="hidden lg:inline">Orders</span>
              {activeOrderCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-[#1ba672] animate-ping absolute top-1.5 right-1.5" />
              )}
            </Link>
          )}

          {user ? (
            <div className="flex items-center gap-1">
              <Link
                href="/profile"
                className={`p-2 sm:px-3 sm:py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition ${
                  pathname === "/profile"
                    ? "bg-orange-50 text-[#e06d0c]"
                    : "text-zinc-700 hover:bg-zinc-100"
                }`}
                title="Diet & allergen profile"
              >
                <User className="w-4 h-4" />
                <span className="hidden lg:inline max-w-[90px] truncate">
                  {user.name.split(" ")[0]}
                </span>
              </Link>
              <button
                type="button"
                onClick={async () => {
                  await handleLogout();
                  if (pathname === "/profile" || pathname === "/orders") {
                    router.push("/");
                  }
                }}
                className="p-2 rounded-xl text-zinc-400 hover:text-red-500 hover:bg-red-50 transition"
                title="Log out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Link
              href={`/login?next=${encodeURIComponent(pathname || "/")}`}
              className="px-3 py-2 rounded-xl border border-zinc-200 hover:border-[#fc8019] text-xs font-bold text-zinc-800 inline-flex items-center gap-1.5 transition"
            >
              <User className="w-4 h-4" />
              <span className="hidden sm:inline">Sign In</span>
            </Link>
          )}

          <Link
            href="/cart"
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition whitespace-nowrap ${
              cart.itemCount > 0
                ? "bg-[#1ba672] hover:bg-[#158f61] text-white shadow-md"
                : pathname === "/cart"
                  ? "bg-zinc-900 text-white"
                  : "bg-zinc-100 hover:bg-zinc-200 text-zinc-800"
            }`}
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span>{cart.itemCount > 0 ? `${cart.itemCount} · ₹${cart.total}` : "Cart"}</span>
          </Link>
        </nav>
      </div>

      {/* Tablet / Mobile Search */}
      {showSearch && onSearchChange && (
        <div className="px-4 pb-3 lg:hidden">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search restaurants or dishes..."
              className="w-full pl-9 pr-4 py-2 text-sm rounded-xl bg-zinc-100 focus:bg-white focus:ring-2 focus:ring-[#fc8019] focus:outline-none"
            />
          </div>
        </div>
      )}
    </header>
  );
}
