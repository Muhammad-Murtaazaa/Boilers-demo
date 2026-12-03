"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Factory, User, Building2, LayoutGrid, CornerDownLeft } from "lucide-react";
import { DemoStore } from "../../demo-store";

export type SearchEntry = {
  key: string;
  type: "Page" | "Boiler" | "Person" | "Site";
  label: string;
  sub: string;
  href: string;
};

const PAGES: { href: string; label: string }[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/boilers", label: "Boilers Fleet" },
  { href: "/steam", label: "Steam Records" },
  { href: "/sites", label: "Client Sites" },
  { href: "/procurement", label: "Procurement" },
  { href: "/inventory", label: "Inventory" },
  { href: "/deliveries", label: "Fuel Deliveries" },
  { href: "/maintenance", label: "Maintenance" },
  { href: "/invoicing", label: "Invoicing" },
  { href: "/expenses", label: "Expenses & Vouchers" },
  { href: "/cash", label: "Petty Cash" },
  { href: "/ledgers", label: "Financial Ledgers" },
  { href: "/reports", label: "Reports & Insights" },
  { href: "/hr", label: "Staff & HR" },
  { href: "/lab", label: "Water Lab" },
  { href: "/settings", label: "System Settings" },
  { href: "/simulator", label: "Field App Simulator" },
];

function buildEntries(): SearchEntry[] {
  const entries: SearchEntry[] = PAGES.map((p) => ({
    key: `page-${p.href}`,
    type: "Page" as const,
    label: p.label,
    sub: "Go to this page",
    href: p.href,
  }));
  try {
    const boilers = DemoStore.getBoilers();
    for (const b of boilers) {
      entries.push({
        key: `boiler-${b.id}`,
        type: "Boiler",
        label: b.model,
        sub: `${b.code} · ${b.siteName} · ${b.statusLabel}`,
        href: "/dashboard",
      });
    }
    const seenSites = new Set<string>();
    for (const b of boilers) {
      if (b.siteName && !seenSites.has(b.siteName)) {
        seenSites.add(b.siteName);
        entries.push({
          key: `site-${b.siteName}`,
          type: "Site",
          label: b.siteName,
          sub: `${b.clientName} · ${b.siteLocation}`,
          href: "/sites",
        });
      }
    }
    for (const s of DemoStore.getStaff()) {
      entries.push({
        key: `staff-${s.id}`,
        type: "Person",
        label: s.name,
        sub: `${s.role} · ${s.assignedSite}`,
        href: "/hr",
      });
    }
  } catch {
    // DemoStore unavailable (SSR) — pages-only results still work.
  }
  return entries;
}

function isSubsequence(needle: string, haystack: string): boolean {
  let i = 0;
  for (const ch of haystack) {
    if (ch === needle[i]) i++;
    if (i >= needle.length) return true;
  }
  return needle.length === 0;
}

function score(entry: SearchEntry, q: string): number {
  if (!q) return 1;
  const label = entry.label.toLowerCase();
  const sub = entry.sub.toLowerCase();
  if (label.startsWith(q)) return 100;
  if (label.includes(q)) return 80;
  if (sub.includes(q)) return 50;
  if (isSubsequence(q, label)) return 30;
  return 0;
}

const TYPE_STYLE: Record<SearchEntry["type"], string> = {
  Page: "bg-gray-100 text-gray-600 border-gray-200",
  Boiler: "bg-orange-50 text-[#FF6600] border-orange-200",
  Person: "bg-sky-50 text-sky-700 border-sky-200",
  Site: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

const TYPE_ICON: Record<SearchEntry["type"], React.ElementType> = {
  Page: LayoutGrid,
  Boiler: Factory,
  Person: User,
  Site: Building2,
};

export default function GlobalSearch({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const [entries, setEntries] = useState<SearchEntry[]>([]);

  useEffect(() => {
    if (open) {
      setEntries(buildEntries());
      setQuery("");
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open ]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries
      .map((e) => ({ e, s: score(e, q) }))
      .filter((r) => r.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 12)
      .map((r) => r.e);
  }, [entries, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const choose = (entry: SearchEntry) => {
    onClose();
    router.push(entry.href);
  };

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (results[activeIdx]) choose(results[activeIdx]);
    } else if (e.key === "Escape") {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-3 pt-[10vh]" role="dialog" aria-modal="true" aria-label="Search">
      <button aria-label="Close search" onClick={onClose} className="absolute inset-0 bg-black/50 backdrop-blur-[2px] cursor-default" />
      <div className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-gray-200 overflow-hidden" onKeyDown={handleKey}>
        <div className="flex items-center gap-3 px-5 border-b border-gray-100">
          <Search className="w-5 h-5 text-[#FF6600] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search anything… a boiler, a person, a site, a page"
            aria-label="Search anything"
            className="w-full py-4 text-base outline-none placeholder:text-gray-400"
          />
          <kbd className="hidden sm:block text-[10px] font-bold text-gray-400 border border-gray-200 rounded-md px-1.5 py-0.5 shrink-0">ESC</kbd>
        </div>
        <div className="max-h-[50vh] overflow-y-auto p-2">
          {results.length === 0 && (
            <p className="px-4 py-6 text-sm text-gray-500 text-center">
              Nothing found. Try a boiler model, a person&apos;s name, or a page like &ldquo;Invoices&rdquo;.
            </p>
          )}
          {results.map((entry, idx) => {
            const Icon = TYPE_ICON[entry.type];
            const active = idx === activeIdx;
            return (
              <button
                key={entry.key}
                onClick={() => choose(entry)}
                onMouseEnter={() => setActiveIdx(idx)}
                className={`w-full flex items-center gap-3 px-3 py-3 rounded-2xl text-left transition-colors min-h-[52px] ${
                  active ? "bg-orange-50" : "hover:bg-gray-50"
                }`}
              >
                <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${active ? "bg-white text-[#FF6600]" : "bg-gray-100 text-gray-500"}`}>
                  <Icon className="w-4.5 h-4.5" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-gray-900 truncate">{entry.label}</span>
                  <span className="block text-xs text-gray-500 truncate">{entry.sub}</span>
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${TYPE_STYLE[entry.type]}`}>
                  {entry.type}
                </span>
                {active && <CornerDownLeft className="w-4 h-4 text-[#FF6600] shrink-0" />}
              </button>
            );
          })}
        </div>
        <div className="px-5 py-2.5 bg-gray-50 border-t border-gray-100 text-[11px] text-gray-400 flex items-center gap-4">
          <span>↑ ↓ to move</span>
          <span>Enter to open</span>
          <span>Tip: press Ctrl+K anywhere to search</span>
        </div>
      </div>
    </div>
  );
}
