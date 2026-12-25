"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main
      className="flex min-h-dvh flex-col items-center justify-center bg-[#181B20] px-6 text-center text-white"
      style={{
        paddingTop: "max(2rem, env(safe-area-inset-top))",
        paddingBottom: "max(2rem, env(safe-area-inset-bottom))",
      }}
    >
      <p
        className="text-sm font-semibold uppercase tracking-[0.3em] text-[#FF8533]"
        style={{ fontFamily: "var(--font-display, sans-serif)" }}
      >
        Stoker Boilers
      </p>
      <h1
        className="mt-4 text-3xl font-bold leading-tight sm:text-4xl"
        style={{ fontFamily: "var(--font-display, sans-serif)" }}
      >
        Something went wrong
      </h1>
      <p className="mt-4 max-w-md text-base leading-relaxed text-gray-300">
        This page could not be shown. Your saved work is safe. Please try
        again, or go back to the dashboard.
      </p>
      <p className="mt-2 max-w-md text-base leading-relaxed text-gray-300" lang="ur">
        Kuch masla aa gaya hai. Aap ka saved kaam mehfooz hai. Dobara koshish
        karein, ya dashboard par wapas jayein.
      </p>

      <div className="mt-8 flex w-full max-w-sm flex-col gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex min-h-[52px] items-center justify-center rounded-xl bg-[#FF6600] px-6 text-base font-bold text-[#181B20] transition-colors hover:bg-[#FF8533] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#181B20]"
        >
          Try again
        </button>
        <Link
          href="/dashboard"
          className="inline-flex min-h-[52px] items-center justify-center rounded-xl border border-gray-600 px-6 text-base font-semibold text-white transition-colors hover:border-gray-400 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] focus-visible:ring-offset-2 focus-visible:ring-offset-[#181B20]"
        >
          Go to Dashboard
        </Link>
        <Link
          href="/f/home"
          className="inline-flex min-h-[52px] items-center justify-center rounded-xl border border-gray-600 px-6 text-base font-semibold text-white transition-colors hover:border-gray-400 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] focus-visible:ring-offset-2 focus-visible:ring-offset-[#181B20]"
        >
          Open Field App
        </Link>
      </div>

      {error.digest ? (
        <p className="mt-8 text-xs text-gray-500">
          Error reference: {error.digest}
        </p>
      ) : null}
    </main>
  );
}
