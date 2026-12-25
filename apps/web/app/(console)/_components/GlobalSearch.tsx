"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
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
import type { Role } from "../../demo-store";
import { canAccessPage, canSeeMoneyDetails } from "./role-access";

export type SearchEntry = {
  key: string;
  type: "Page" | "Vendor" | "Factory" | "Vehicle" | "Person" | "Boiler";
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
  { href: "/expenses", label: "Expenses", sub: "Factory expenses by category" },
  { href: "/reports", label: "Reports", sub: "Raw items, vendor, factory and expense reports" },
  { href: "/boilers", label: "Boilers", sub: "Boilers at every factory" },
  { href: "/sites", label: "Sites", sub: "Factory sites and their foremen" },
  { href: "/payroll", label: "Payroll", sub: "Staff under each foreman and monthly salary" },
  { href: "/maintenance", label: "Maintenance", sub: "Work orders (Admin only)" },
  { href: "/settings", label: "Settings", sub: "Vendors, sites, users, fuel items, accounts" },
  { href: "/f/home", label: "Field App", sub: "The foreman's phone app" },
];

/**
 * Role-filtered search index. The index is built for the ACTIVE user's
 * role only, using the same matrix as the nav/route guard
 * (role-access.ts):
 * - Pages: only pages in the role's matrix (no Maintenance/Settings for
 *   non-admins; Field App for Admin + Foreman).
 * - Vendor rates/phones and staff salaries/phones: Admin/Accounts only.
 *   Plant Manager gets vendor name/city (lands on Deliveries filtered),
 *   no staff entries at all. Foreman gets a minimal index: his pages,
 *   his own site, and his own fuel entries — nothing else.
 * - Every result deep-links to the entity (query params the target page
 *   reads on mount), not just the generic page.
 */
function buildEntries(): SearchEntry[] {
  let role: Role | null = null;
  let userName = "";
  let userSiteId: string | null = null;
  try {
    const user = DemoStore.getActiveUser();
    role = user?.role ?? null;
    userName = user?.name ?? "";
    userSiteId = user?.siteId ?? null;
  } catch {
    role = null;
  }
  const money = canSeeMoneyDetails(role);
  const isForeman = role === "Foreman";

  const entries: SearchEntry[] = PAGES.filter((p) =>
    p.href === "/f/home"
      ? role === "Admin" || isForeman
      : canAccessPage(role, p.href)
  ).map((p) => ({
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

    // Vendors — full money details only for Admin/Accounts (lands on that
    // vendor's ledger); Plant Manager: name/city only, lands on
    // Deliveries filtered to the vendor. Foreman: no vendor index.
    if (money || role === "Plant Manager") {
      for (const v of vendors) {
        entries.push(
          money
            ? {
                key: `vendor-${v.id}`,
                type: "Vendor",
                label: v.name,
                sub: `Vendor ${v.code} · ${v.city} · usual rate Rs. ${v.usualRatePerMond.toLocaleString("en-US")}/Mond`,
                href: `/ledgers?vendor=${encodeURIComponent(v.id)}`,
                keywords: `${v.name} ${v.code} ${v.phone} ${v.city}`,
              }
            : {
                key: `vendor-${v.id}`,
                type: "Vendor",
                label: v.name,
                sub: `Vendor ${v.code} · ${v.city} · fuel deliveries`,
                href: `/deliveries?vendor=${encodeURIComponent(v.id)}`,
                keywords: `${v.name} ${v.code} ${v.city}`,
              }
        );
      }
    }

    // Sites — Admin/Plant Manager land on Sites filtered to the site;
    // Accounts (no Sites page) lands on that client's ledger; Foreman
    // only ever sees his own site, landing in the Field App.
    for (const s of sites) {
      if (isForeman) {
        if (s.id !== userSiteId) continue;
        entries.push({
          key: `site-${s.id}`,
          type: "Factory",
          label: s.name,
          sub: `Your site · ${s.city} · open the Field App`,
          href: "/f/home",
          keywords: `${s.name} ${s.code} ${s.city}`,
        });
      } else if (canAccessPage(role, "/sites")) {
        entries.push({
          key: `site-${s.id}`,
          type: "Factory",
          label: s.name,
          sub: `${s.clientName} · ${s.city} · Foreman ${s.foremanName}`,
          href: `/sites?search=${encodeURIComponent(s.name)}`,
          keywords: `${s.name} ${s.code} ${s.clientName} ${s.city} ${s.foremanName}`,
        });
      } else if (canAccessPage(role, "/ledgers")) {
        entries.push({
          key: `site-${s.id}`,
          type: "Factory",
          label: s.name,
          sub: `${s.clientName} · ${s.city} · client ledger`,
          href: `/ledgers?site=${encodeURIComponent(s.id)}`,
          keywords: `${s.name} ${s.code} ${s.clientName} ${s.city}`,
        });
      }
    }

    // Fuel entries by vehicle number — the way the office looks a load up.
    // Roles with Deliveries see all loads (pending ones land in Approvals
    // only for roles that have it); Foreman sees only his own entries.
    const fuelEntries = [...DemoStore.getFuelEntries()].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    for (const e of fuelEntries) {
      if (isForeman) {
        if (e.siteId !== userSiteId || e.enteredBy !== userName) continue;
        entries.push({
          key: `fuel-${e.id}`,
          type: "Vehicle",
          label: `Vehicle ${e.vehicleNo}`,
          sub: `${e.entryNo} · ${vendorName.get(e.vendorId) ?? "Vendor"} · ${itemName.get(e.fuelItemId) ?? "Fuel"} · ${e.qtyMonds} Monds · ${e.status}`,
          href: "/f/fuel-entry",
          keywords: `${e.vehicleNo} ${e.entryNo} ${vendorName.get(e.vendorId) ?? ""}`,
        });
      } else if (canAccessPage(role, "/deliveries")) {
        const toApprovals =
          e.status === "pending" && canAccessPage(role, "/approvals");
        entries.push({
          key: `fuel-${e.id}`,
          type: "Vehicle",
          label: `Vehicle ${e.vehicleNo}`,
          sub: `${e.entryNo} · ${vendorName.get(e.vendorId) ?? "Vendor"} → ${siteName.get(e.siteId) ?? "Factory"} · ${itemName.get(e.fuelItemId) ?? "Fuel"} · ${e.qtyMonds} Monds · ${e.status}`,
          href: toApprovals
            ? `/approvals?tab=fuel&search=${encodeURIComponent(e.vehicleNo)}`
            : `/deliveries?search=${encodeURIComponent(e.vehicleNo)}`,
          keywords: `${e.vehicleNo} ${e.entryNo} ${e.driverName} ${e.voucherNo ?? ""} ${vendorName.get(e.vendorId) ?? ""} ${siteName.get(e.siteId) ?? ""}`,
        });
      }
    }

    // Staff — salaries/phones are Admin/Accounts only; lands on Payroll
    // with that person's row highlighted. Other roles: no staff index.
    if (money && canAccessPage(role, "/payroll")) {
      for (const s of DemoStore.getStaff()) {
        entries.push({
          key: `staff-${s.id}`,
          type: "Person",
          label: s.name,
          sub: `${s.role} · ${siteName.get(s.siteId) ?? "Factory"} · Rs. ${s.monthlySalary.toLocaleString("en-US")}/month`,
          href: `/payroll?staff=${encodeURIComponent(s.id)}`,
          keywords: `${s.name} ${s.role} ${s.phone} ${siteName.get(s.siteId) ?? ""}`,
        });
      }
    }

    // Boilers — only roles with the Boilers page (Admin, Plant Manager).
    if (canAccessPage(role, "/boilers")) {
      for (const b of DemoStore.getBoilers()) {
        entries.push({
          key: `boiler-${b.id}`,
          type: "Boiler",
          label: `${b.code} — ${b.model}`,
          sub: `${siteName.get(b.siteId) ?? "Factory"} · ${b.capacityTph} tons per hour (TPH) · ${b.status}`,
          href: `/boilers?search=${encodeURIComponent(b.code)}`,
          keywords: `${b.code} ${b.model} ${siteName.get(b.siteId) ?? ""}`,
        });
      }
    }
  } catch {
    // DemoStore unavailable (SSR) — role-filtered pages-only results
    // still work.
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
  Factory: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Vehicle: "bg-amber-50 text-amber-700 border-amber-200",
  Person: "bg-sky-50 text-sky-700 border-sky-200",
  Boiler: "bg-orange-50 text-[#FF6600] border-orange-200",
};

const TYPE_ICON: Record<SearchEntry["type"], React.ElementType> = {
  Page: LayoutGrid,
  Vendor: Store,
  Factory: Building2,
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
  const panelRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const optionId = (idx: number) => `${listboxId}-option-${idx}`;
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const [entries, setEntries] = useState<SearchEntry[]>([]);

  useEffect(() => {
    if (!open) return;
    // Remember the opener so focus returns there on close instead of
    // dropping to <body> (which restarts Tab at the brand).
    const opener = document.activeElement as HTMLElement | null;
    setEntries(buildEntries());
    setQuery("");
    setActiveIdx(0);
    const t = setTimeout(() => inputRef.current?.focus(), 30);

    // Modal behaviour: Escape closes wherever focus is, and Tab is
    // trapped in the panel (the input is the only tab stop — results
    // are reached with arrow keys via aria-activedescendant).
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusables = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          "button:not([disabled]):not([tabindex='-1']), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])"
        )
      );
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0] as HTMLElement;
      const last = focusables[focusables.length - 1] as HTMLElement;
      if (!panelRef.current.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKeyDown, true);
      if (opener?.isConnected) opener.focus?.();
    };
    // onClose is a stable setState wrapper from the layout.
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

  // Keep the arrow-key active option visible in the scrolling list.
  useEffect(() => {
    if (!open) return;
    document
      .getElementById(optionId(activeIdx))
      ?.scrollIntoView({ block: "nearest" });
    // optionId is derived from the stable useId.
  }, [open, activeIdx, results.length]);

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
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveIdx(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveIdx(Math.max(results.length - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (results[activeIdx]) choose(results[activeIdx]);
    } else if (e.key === "Escape") {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-3 pt-[10vh]" role="dialog" aria-modal="true" aria-label="Search">
      {/* Backdrop is mouse-only: not a tab stop (Escape closes). */}
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-black/50 backdrop-blur-[2px] cursor-default" />
      <div ref={panelRef} className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-gray-200 overflow-hidden" onKeyDown={handleKey}>
        <div className="flex items-center gap-3 px-5 border-b border-gray-100 focus-within:ring-2 focus-within:ring-inset focus-within:ring-[#FF6600]">
          <Search className="w-5 h-5 text-[#FF6600] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search anything… a vehicle no, vendor, factory, person, page"
            aria-label="Search anything"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls={results.length > 0 ? listboxId : undefined}
            aria-activedescendant={
              results[activeIdx] ? optionId(activeIdx) : undefined
            }
            aria-autocomplete="list"
            autoComplete="off"
            className="w-full py-4 text-base outline-none placeholder:text-gray-400"
          />
          <kbd className="hidden sm:block text-[10px] font-bold text-gray-400 border border-gray-200 rounded-md px-1.5 py-0.5 shrink-0">ESC</kbd>
        </div>
        <div className="max-h-[50vh] overflow-y-auto p-2">
          {results.length === 0 && (
            <p role="status" className="px-4 py-6 text-sm text-gray-500 text-center">
              Nothing found for your role. Try a vehicle number, a vendor, a factory, or one of your pages.
            </p>
          )}
          {results.length > 0 && (
          <div role="listbox" id={listboxId} aria-label="Search results">
          {results.map((entry, idx) => {
            const Icon = TYPE_ICON[entry.type];
            const active = idx === activeIdx;
            return (
              <button
                key={entry.key}
                id={optionId(idx)}
                role="option"
                aria-selected={active}
                tabIndex={-1}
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
          )}
        </div>
        <div className="px-5 py-2.5 bg-gray-50 border-t border-gray-100 text-[11px] text-gray-400 flex items-center gap-4">
          <span>↑ ↓ to move</span>
          <span>Enter to open</span>
          <span>Tip: press Ctrl/⌘K anywhere to search</span>
        </div>
      </div>
    </div>
  );
}
