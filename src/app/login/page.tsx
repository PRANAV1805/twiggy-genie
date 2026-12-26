"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { AuthGate } from "@/components/AuthGate";

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextRaw = searchParams.get("next") || "/";
  const nextUrl = nextRaw.startsWith("/") ? nextRaw : "/";
  const { handleAuthenticated } = useApp();

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 via-[#faf9f7] to-amber-50 p-4 flex flex-col items-center justify-center">
      <div className="w-full max-w-4xl mb-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-600 hover:text-[#fc8019]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Twiggy Storefront
        </Link>
      </div>
      <AuthGate
        embedded
        onAuthenticated={(u, t) => {
          handleAuthenticated(u, t);
          router.push(nextUrl);
        }}
      />
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f8f8fa] flex items-center justify-center text-sm text-zinc-500">
          Loading...
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
