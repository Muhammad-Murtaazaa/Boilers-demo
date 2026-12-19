"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Factory,
  User,
  Building2,
  LayoutGrid,
  CornerDownLeft,
  Truck,
  Store,
} from "lucide-react";
import { DemoStore } from "../../demo-store";

export type SearchEntry = {
  key: string;
  type: "Page" | "Vendor" | "Site" | "Vehicle" | "Person" | "Boiler";
  label: string;
  sub: string;
  href: string;
  /** Extra text matched against the query but not shown. */
  keywords: string;
};

const PAGES: { href: string; label: string; sub: string }[] = [
  { href: "/dashboard", label: "Dashboard", sub: "Today at a glance — approvals, fuel, steam, money" },
  { href: "/approvals", label: "Approvals", sub: "Pending fuel, steam and expenses waiting for a rate" },
  { href: "/deliveries", label: "Fuel Deliveries", sub: "Every fuel load — vehicle, vendor, factory, Monds" },
  { href: "/warehouse", label: "Warehouse", sub: "Fuel stock at each factory" },
  { href: "/steam", label: "Steam Log", sub: "Steam by factory and shift" },
  { href: "/ledgers", label: "Ledgers", sub: "Vendor, client and bank / cash ledgers" },
  { href: "/expenses", label: "Expenses", sub: "Site expenses by category" },
  { href: "/reports", label: "Reports", sub: "Raw items, vendor, factory and expense reports" },
  { href: "/boilers", label: "Boilers", sub: "Boilers at every factory" },
  { href: "/sites", label: "Sites", sub: "Factory sites and their foremen" },
  { href: "/payroll", label: "Payroll", sub: "Staff under each foreman and monthly salary" },
  { href: "/maintenance", label: "Maintenance", sub: "Work orders (Admin only)" },
  { href: "/settings", label: "Settings", sub: "Vendors, sites, users, fuel items, accounts" },
  { href: "/f/home", label: "Field App", sub: "The foreman's phone app" },
];

function buildEntries(): SearchEntry[] {
  const entries: SearchEntry[] = PAGES.map((p) => ({
    key: `page-${p.href}`,
    type: "Page" as const,
    label: p.label,
    sub: p.sub,
    href: p.href,
    keywords: p.label,
  }));
  try {
    const sites = DemoStore.getSites();
    const siteName = new Map(sites.map((s) => [s.id, s.name]));
    const vendors = DemoStore.getVendors();
    const vendorName = new Map(vendors.map((v) => [v.id, v.name]));
    const fuelItems = DemoStore.getFuelItems();
    const itemName = new Map(fuelItems.map((f) => [f.id, f.name]));

    for (const v of vendors) {
      entries.push({
        key: `vendor-${v.id}`,
        type: "Vendor",
        label: v.name,
        sub: `Vendor ${v.code} · ${v.city} · usual rate Rs. ${v.usualRatePerMond.toLocaleString("en-US")}/Mond`,
        href: "/ledgers",
        keywords: `${v.name} ${v.code} ${v.phone} ${v.city}`,
      });
    }

    for (const s of sites) {
      entries.push({
        key: `site-${s.id}`,
        type: "Site",
        label: s.name,
        sub: `${s.clientName} · ${s.city} · Foreman ${s.foremanName}`,
        href: "/sites",
        keywords: `${s.name} ${s.code} ${s.clientName} ${s.city} ${s.foremanName}`,
      });
    }

    // Fuel entries by vehicle number — the way the office looks a load up.
    const fuelEntries = [...DemoStore.getFuelEntries()].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    for (const e of fuelEntries) {
      entries.push({
        key: `fuel-${e.id}`,
        type: "Vehicle",
        label: `Vehicle ${e.vehicleNo}`,
        sub: `${e.entryNo} · ${vendorName.get(e.vendorId) ?? "Vendor"} → ${siteName.get(e.siteId) ?? "Site"} · ${itemName.get(e.fuelItemId) ?? "Fuel"} · ${e.qtyMonds} Monds · ${e.status}`,
        href: e.status === "pending" ? "/approvals" : "/deliveries",
        keywords: `${e.vehicleNo} ${e.entryNo} ${e.driverName} ${e.voucherNo ?? ""} ${vendorName.get(e.vendorId) ?? ""} ${siteName.get(e.siteId) ?? ""}`,
      });
    }

    for (const s of DemoStore.getStaff()) {
      entries.push({
        key: `staff-${s.id}`,
        type: "Person",
        label: s.name,
        sub: `${s.role} · ${siteName.get(s.siteId) ?? "Site"} · Rs. ${s.monthlySalary.toLocaleString("en-US")}/month`,
        href: "/payroll",
        keywords: `${s.name} ${s.role} ${s.phone} ${siteName.get(s.siteId) ?? ""}`,
      });
    }

    for (const b of DemoStore.getBoilers()) {
      entries.push({
        key: `boiler-${b.id}`,
        type: "Boiler",
        label: `${b.code} — ${b.model}`,
        sub: `${siteName.get(b.siteId) ?? "Site"} · ${b.capacityTph} TPH · ${b.status}`,
        href: "/boilers",
        keywords: `${b.code} ${b.model} ${siteName.get(b.siteId) ?? ""}`,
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
  const keywords = entry.keywords.toLowerCase();
  if (label.startsWith(q)) return 100;
  if (label.includes(q)) return 85;
  if (keywords.includes(q)) return 70;
  if (sub.includes(q)) return 50;
  if (isSubsequence(q, label)) return 30;
  return 0;
}

const TYPE_STYLE: Record<SearchEntry["type"], string> = {
  Page: "bg-gray-100 text-gray-600 border-gray-200",
  Vendor: "bg-violet-50 text-violet-700 border-violet-200",
  Site: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Vehicle: "bg-amber-50 text-amber-700 border-amber-200",
  Person: "bg-sky-50 text-sky-700 border-sky-200",
  Boiler: "bg-orange-50 text-[#FF6600] border-orange-200",
};

const TYPE_ICON: Record<SearchEntry["type"], React.ElementType> = {
  Page: LayoutGrid,
  Vendor: Store,
  Site: Building2,
  Vehicle: Truck,
  Person: User,
  Boiler: Factory,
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
  }, [open]);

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
            placeholder="Search anything… a vehicle no, vendor, factory, person, page"
            aria-label="Search anything"
            className="w-full py-4 text-base outline-none placeholder:text-gray-400"
          />
          <kbd className="hidden sm:block text-[10px] font-bold text-gray-400 border border-gray-200 rounded-md px-1.5 py-0.5 shrink-0">ESC</kbd>
        </div>
        <div className="max-h-[50vh] overflow-y-auto p-2">
          {results.length === 0 && (
            <p className="px-4 py-6 text-sm text-gray-500 text-center">
              Nothing found. Try a vehicle number, a vendor like &ldquo;WAJID&rdquo;, a factory, or a page like &ldquo;Approvals&rdquo;.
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
                  <Icon className="w-[18px] h-[18px]" />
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
