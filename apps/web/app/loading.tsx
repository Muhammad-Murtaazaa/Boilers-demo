export default function Loading() {
  return (
    <main
      aria-busy="true"
      className="flex min-h-[70dvh] flex-col items-center justify-center px-6 py-16"
    >
      <p role="status" className="sr-only">
        Loading Stoker Boilers, please wait.
      </p>
      <p
        className="text-sm font-semibold uppercase tracking-[0.3em] text-[#C2410C]"
        style={{ fontFamily: "var(--font-display, sans-serif)" }}
        aria-hidden="true"
      >
        Stoker Boilers
      </p>
      <div
        className="mt-8 w-full max-w-md space-y-3"
        aria-hidden="true"
      >
        <div className="h-8 w-2/3 rounded-lg bg-gray-300/70 motion-safe:animate-pulse" />
        <div className="h-4 w-full rounded bg-gray-300/60 motion-safe:animate-pulse" />
        <div className="h-4 w-5/6 rounded bg-gray-300/60 motion-safe:animate-pulse" />
        <div className="grid grid-cols-2 gap-3 pt-2">
          <div className="h-24 rounded-xl bg-gray-300/50 motion-safe:animate-pulse" />
          <div className="h-24 rounded-xl bg-gray-300/50 motion-safe:animate-pulse" />
        </div>
        <div className="h-12 w-full rounded-xl bg-[#FF6600]/30 motion-safe:animate-pulse" />
      </div>
    </main>
  );
}
