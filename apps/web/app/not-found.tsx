import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Page not found — Stoker Boilers",
};

export default function NotFound() {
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
      <p
        className="mt-6 text-7xl font-bold leading-none text-[#FF6600]"
        style={{ fontFamily: "var(--font-display, sans-serif)" }}
        aria-hidden="true"
      >
        404
      </p>
      <h1
        className="mt-4 text-3xl font-bold leading-tight sm:text-4xl"
        style={{ fontFamily: "var(--font-display, sans-serif)" }}
      >
        Page not found
      </h1>
      <p className="mt-4 max-w-md text-base leading-relaxed text-gray-300">
        The page you are looking for does not exist, or the link is old.
        Please choose where you want to go:
      </p>
      <p className="mt-2 max-w-md text-base leading-relaxed text-gray-300" lang="ur">
        Yeh page nahi mila. Neeche se apni manzil chunein:
      </p>

      <nav
        aria-label="Go to"
        className="mt-8 flex w-full max-w-sm flex-col gap-3"
      >
        <Link
          href="/dashboard"
          className="inline-flex min-h-[52px] items-center justify-center rounded-xl bg-[#FF6600] px-6 text-base font-bold text-[#181B20] transition-colors hover:bg-[#FF8533] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#181B20]"
        >
          Go to Dashboard
        </Link>
        <Link
          href="/f/home"
          className="inline-flex min-h-[52px] items-center justify-center rounded-xl border border-gray-600 px-6 text-base font-semibold text-white transition-colors hover:border-gray-400 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] focus-visible:ring-offset-2 focus-visible:ring-offset-[#181B20]"
        >
          Open Field App
        </Link>
        <Link
          href="/approvals"
          className="inline-flex min-h-[52px] items-center justify-center rounded-xl border border-gray-600 px-6 text-base font-semibold text-white transition-colors hover:border-gray-400 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] focus-visible:ring-offset-2 focus-visible:ring-offset-[#181B20]"
        >
          Go to Approvals
        </Link>
      </nav>
    </main>
  );
}
