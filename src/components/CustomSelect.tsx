"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
  subtitle?: string;
  icon?: React.ReactNode;
}

interface CustomSelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  variant?: "header" | "pill" | "field";
  align?: "left" | "right";
  placeholder?: string;
  leadingIcon?: React.ReactNode;
  eyebrow?: string;
  menuTitle?: string;
  fullWidth?: boolean;
}

export function CustomSelect({
  value,
  options,
  onChange,
  variant = "field",
  align = "left",
  placeholder = "Select...",
  leadingIcon,
  eyebrow,
  menuTitle,
  fullWidth = false,
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  const triggerClass =
    variant === "header"
      ? "flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-orange-50/80 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#fc8019]/40"
      : variant === "pill"
        ? "inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-zinc-200 hover:border-[#fc8019]/70 text-xs font-bold text-zinc-800 shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#fc8019]/30"
        : `flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white border text-sm font-medium text-zinc-800 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#fc8019]/40 ${
            open ? "border-[#fc8019] ring-2 ring-[#fc8019]/15" : "border-zinc-200 hover:border-zinc-300"
          } ${fullWidth ? "w-full" : ""}`;

  const menuWidth =
    variant === "header"
      ? "w-64"
      : variant === "pill"
        ? "w-52"
        : "w-full min-w-[180px]";

  return (
    <div ref={rootRef} className={`relative ${fullWidth ? "w-full" : "inline-block"}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={triggerClass}
      >
        {variant === "header" ? (
          <>
            {leadingIcon && <span className="shrink-0">{leadingIcon}</span>}
            <span className="flex flex-col items-start text-left">
              {eyebrow && (
                <span className="text-[10px] font-bold tracking-wider uppercase text-zinc-400 leading-none">
                  {eyebrow}
                </span>
              )}
              <span className="text-xs sm:text-sm font-extrabold text-zinc-900 leading-tight mt-0.5 flex items-center gap-1">
                {selected?.label ?? placeholder}
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#fc8019] transition-transform duration-200 ${
                    open ? "rotate-180" : ""
                  }`}
                />
              </span>
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-2 truncate">
              {leadingIcon && <span className="shrink-0">{leadingIcon}</span>}
              <span className="truncate">{selected?.label ?? placeholder}</span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-200 ${
                open ? "rotate-180 text-[#fc8019]" : ""
              }`}
            />
          </>
        )}
      </button>

      {open && (
        <div
          role="listbox"
          className={`animate-dropdown-in absolute z-50 mt-2 ${menuWidth} ${
            align === "right" ? "right-0" : "left-0"
          } rounded-2xl bg-white border border-zinc-200/90 shadow-[0_18px_48px_-8px_rgba(0,0,0,0.16)] p-1.5 overflow-hidden`}
        >
          {menuTitle && (
            <p className="px-3 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              {menuTitle}
            </p>
          )}
          <div className="max-h-64 overflow-y-auto space-y-0.5">
            {options.map((opt) => {
              const active = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-left transition ${
                    active
                      ? "bg-orange-50 text-[#e06d0c]"
                      : "text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {opt.icon && (
                      <span
                        className={`shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-sm ${
                          active ? "bg-orange-100" : "bg-zinc-100"
                        }`}
                      >
                        {opt.icon}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p
                        className={`text-xs sm:text-[13px] truncate ${
                          active ? "font-extrabold" : "font-semibold"
                        }`}
                      >
                        {opt.label}
                      </p>
                      {opt.subtitle && (
                        <p className="text-[10px] text-zinc-400 truncate mt-0.5">
                          {opt.subtitle}
                        </p>
                      )}
                    </div>
                  </div>
                  {active && (
                    <span className="w-5 h-5 rounded-full bg-[#fc8019] text-white flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
