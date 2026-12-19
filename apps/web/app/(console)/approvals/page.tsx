"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Search,
  X,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Truck,
  Gauge,
  Receipt,
  Image as ImageIcon,
  ClipboardCheck,
} from "lucide-react";
import {
  DemoStore,
  type EntryStatus,
  type Expense,
  type FuelEntry,
  type SteamEntry,
} from "../../demo-store";

// ---- formatting helpers (duplicated per module by design) ----
const fmtRs = (n: number) =>
  `Rs. ${n.toLocaleString("en-US", {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
const fmtNum = (n: number, dp = 2) =>
  n.toLocaleString("en-US", { maximumFractionDigits: dp });
const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
};
const ageDays = (iso: string) => {
  const start = new Date(`${iso}T00:00:00`).getTime();
  if (!Number.isFinite(start)) return 0;
  return Math.max(0, Math.floor((Date.now() - start) / 86400000));
};

type Tab = "fuel" | "steam" | "expenses";
type SortKey = "date" | "vehicle" | "party" | "site" | "qty" | "amount" | "status" | "entryNo";
type Selected = { kind: Tab; id: string } | null;

const STATUS_LABEL: Record<EntryStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
};

function StatusPill({ status }: { status: EntryStatus }) {
  const styles: Record<EntryStatus, string> = {
    pending: "bg-amber-50 text-amber-700 border-amber-300",
    approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
    rejected: "bg-red-50 text-red-700 border-red-200",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold border ${styles[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

function AgeBadge({ date }: { date: string }) {
  const days = ageDays(date);
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
        days >= 3
          ? "bg-red-50 text-red-700 border-red-200"
          : days >= 1
            ? "bg-amber-50 text-amber-700 border-amber-300"
            : "bg-gray-50 text-gray-600 border-gray-200"
      }`}
      title={`Waiting since ${fmtDate(date)}`}
    >
      <Clock className="w-3 h-3" />
      {days === 0 ? "Today" : `${days}d waiting`}
    </span>
  );
}

function ViaPill({ via }: { via: "app" | "admin" }) {
  return (
    <span
      className={`inline-flex px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${
        via === "app"
          ? "bg-sky-50 text-sky-700 border-sky-200"
          : "bg-gray-100 text-gray-600 border-gray-200"
      }`}
    >
      {via === "app" ? "Field App" : "Office"}
    </span>
  );
}

const inputCls =
  "min-h-[44px] rounded-xl border border-gray-300 bg-white px-3 text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FF6600] focus:border-[#FF6600]";
const labelCls = "block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1";

export default function ApprovalsPage() {
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);
  const [tab, setTab] = useState<Tab>("fuel");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | EntryStatus>("all");
  const [vendorFilter, setVendorFilter] = useState("all");
  const [siteFilter, setSiteFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [selected, setSelected] = useState<Selected>(null);
  const [rateInput, setRateInput] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setReady(true);
    // Allow deep links like /approvals?tab=steam (dashboard / search).
    try {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t === "fuel" || t === "steam" || t === "expenses") setTab(t);
    } catch {
      // ignore
    }
    const unsub = DemoStore.subscribe(() => setTick((t) => t + 1));
    return unsub;
  }, []);

  const data = useMemo(() => {
    if (!ready) return null;
    void tick;
    const sites = DemoStore.getSites();
    const vendors = DemoStore.getVendors();
    const fuelItems = DemoStore.getFuelItems();
    const boilers = DemoStore.getBoilers();
    return {
      sites,
      vendors,
      fuelItems,
      siteName: new Map(sites.map((s) => [s.id, s.name])),
      vendorName: new Map(vendors.map((v) => [v.id, v.name])),
      itemName: new Map(fuelItems.map((f) => [f.id, f.name])),
      boilerCode: new Map(boilers.map((b) => [b.id, b.code])),
      fuel: DemoStore.getFuelEntries(),
      steam: DemoStore.getSteamEntries(),
      expenses: DemoStore.getExpenses(),
      activeUser: DemoStore.getActiveUser(),
    };
  }, [ready, tick]);

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === 1 ? -1 : 1));
    } else {
      setSortKey(key);
      setSortDir(1);
    }
  };

  if (!data) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-8 w-64 bg-gray-200 rounded-xl animate-pulse" />
        <div className="h-64 bg-white border border-gray-200 rounded-3xl animate-pulse" />
      </div>
    );
  }

  const pendingCounts: Record<Tab, number> = {
    fuel: data.fuel.filter((e) => e.status === "pending").length,
    steam: data.steam.filter((e) => e.status === "pending").length,
    expenses: data.expenses.filter((e) => e.status === "pending").length,
  };

  const inDateRange = (date: string) =>
    (!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo);
  const q = search.trim().toLowerCase();
  const matchesSearch = (parts: (string | null | undefined)[]) =>
    !q || parts.some((p) => p?.toLowerCase().includes(q));

  const sortRows = <T,>(rows: T[], value: (row: T, key: SortKey) => string | number): T[] =>
    [...rows].sort((a, b) => {
      const va = value(a, sortKey);
      const vb = value(b, sortKey);
      const cmp =
        typeof va === "number" && typeof vb === "number"
          ? va - vb
          : String(va).localeCompare(String(vb));
      return cmp * sortDir;
    });

  const fuelRows = sortRows(
    data.fuel.filter(
      (e) =>
        (vendorFilter === "all" || e.vendorId === vendorFilter) &&
        (siteFilter === "all" || e.siteId === siteFilter) &&
        inDateRange(e.date) &&
        matchesSearch([
          e.vehicleNo,
          e.entryNo,
          e.driverName,
          e.voucherNo,
          data.vendorName.get(e.vendorId),
          data.siteName.get(e.siteId),
          data.itemName.get(e.fuelItemId),
        ])
    ),
    (e, key) => {
      switch (key) {
        case "vehicle": return e.vehicleNo;
        case "party": return data.vendorName.get(e.vendorId) ?? "";
        case "site": return data.siteName.get(e.siteId) ?? "";
        case "qty": return e.qtyMonds;
        case "amount": return e.amount ?? -1;
        case "status": return e.status;
        case "entryNo": return e.entryNo;
        default: return e.date;
      }
    }
  );

  const steamRows = sortRows(
    data.steam.filter(
      (e) =>
        (siteFilter === "all" || e.siteId === siteFilter) &&
        inDateRange(e.date) &&
        matchesSearch([
          e.entryNo,
          e.shift,
          e.voucherNo,
          data.siteName.get(e.siteId),
          e.boilerId ? data.boilerCode.get(e.boilerId) : null,
        ])
    ),
    (e, key) => {
      switch (key) {
        case "party":
        case "site": return data.siteName.get(e.siteId) ?? "";
        case "qty": return e.tons;
        case "amount": return e.amount ?? -1;
        case "status": return e.status;
        case "entryNo": return e.entryNo;
        default: return e.date;
      }
    }
  );

  const expenseRows = sortRows(
    data.expenses.filter(
      (e) =>
        (siteFilter === "all" || e.siteId === siteFilter) &&
        (categoryFilter === "all" || e.category === categoryFilter) &&
        inDateRange(e.date) &&
        matchesSearch([e.entryNo, e.category, e.note, e.enteredBy, data.siteName.get(e.siteId)])
    ),
    (e, key) => {
      switch (key) {
        case "party": return e.category;
        case "site": return data.siteName.get(e.siteId) ?? "";
        case "qty":
        case "amount": return e.amount;
        case "status": return e.status;
        case "entryNo": return e.entryNo;
        default: return e.date;
      }
    }
  );

  const sectionsFor = <T extends { status: EntryStatus }>(rows: T[]) => {
    const order: EntryStatus[] = ["pending", "approved", "rejected"];
    return order
      .filter((s) => statusFilter === "all" || statusFilter === s)
      .map((status) => ({ status, rows: rows.filter((r) => r.status === status) }))
      .filter((section) => section.rows.length > 0);
  };

  const openReview = (kind: Tab, id: string) => {
    setSelected({ kind, id });
    setRejectReason("");
    setModalError(null);
    if (kind === "fuel") {
      const entry = data.fuel.find((e) => e.id === id);
      const vendor = entry ? data.vendors.find((v) => v.id === entry.vendorId) : undefined;
      setRateInput(
        entry?.ratePerMond != null
          ? String(entry.ratePerMond)
          : vendor
            ? String(vendor.usualRatePerMond)
            : ""
      );
    } else if (kind === "steam") {
      const entry = data.steam.find((e) => e.id === id);
      const site = entry ? data.sites.find((s) => s.id === entry.siteId) : undefined;
      setRateInput(
        entry?.ratePerTon != null
          ? String(entry.ratePerTon)
          : site
            ? String(site.steamRatePerTon)
            : ""
      );
    } else {
      setRateInput("");
    }
  };

  const closeModal = () => {
    setSelected(null);
    setModalError(null);
    setRejectReason("");
  };

  const approverName = data.activeUser?.name ?? "Admin";
  const rate = Number(rateInput);
  const rateValid = Number.isFinite(rate) && rate > 0;

  const handleApprove = () => {
    if (!selected) return;
    setModalError(null);
    if (selected.kind === "fuel") {
      if (!rateValid) return setModalError("Enter a rate per Mond greater than zero.");
      const result = DemoStore.approveFuelEntry(selected.id, rate, approverName);
      if (!result) return setModalError("Could not approve — this entry may already have been processed.");
      setNotice(
        `Fuel entry ${result.entryNo} approved at Rs. ${fmtNum(rate)}/Mond — ${fmtRs(result.amount ?? 0)} credited to the vendor ledger${result.voucherNo ? ` (${result.voucherNo})` : ""} and stocked in at the factory.`
      );
    } else if (selected.kind === "steam") {
      if (!rateValid) return setModalError("Enter a rate per ton greater than zero.");
      const result = DemoStore.approveSteamEntry(selected.id, rate, approverName);
      if (!result) return setModalError("Could not approve — this entry may already have been processed.");
      setNotice(
        `Steam entry ${result.entryNo} approved at Rs. ${fmtNum(rate)}/ton — ${fmtRs(result.amount ?? 0)} debited to the client ledger${result.voucherNo ? ` (${result.voucherNo})` : ""}.`
      );
    } else {
      const result = DemoStore.approveExpense(selected.id, approverName);
      if (!result) return setModalError("Could not approve — this expense may already have been processed.");
      setNotice(`Expense ${result.entryNo} (${result.category}, ${fmtRs(result.amount)}) approved.`);
    }
    closeModal();
  };

  const handleReject = () => {
    if (!selected) return;
    const reason = rejectReason.trim();
    if (!reason) return setModalError("Write a reason so the foreman knows what to fix.");
    setModalError(null);
    const result =
      selected.kind === "fuel"
        ? DemoStore.rejectFuelEntry(selected.id, reason, approverName)
        : selected.kind === "steam"
          ? DemoStore.rejectSteamEntry(selected.id, reason, approverName)
          : DemoStore.rejectExpense(selected.id, reason, approverName);
    if (!result) return setModalError("Could not reject — this entry may already have been processed.");
    setNotice(`Entry ${result.entryNo} rejected: ${reason}`);
    closeModal();
  };

  const SortHeader = ({
    label,
    sortKey: key,
    align = "left",
    first = false,
  }: {
    label: string;
    sortKey: SortKey;
    align?: "left" | "right";
    first?: boolean;
  }) => (
    <th className={`${first ? "pl-5 pr-3" : "px-3"} py-3 font-bold ${align === "right" ? "text-right" : ""}`}>
      <button
        onClick={() => toggleSort(key)}
        className={`inline-flex items-center gap-1 min-h-[32px] uppercase tracking-wider hover:text-[#FF6600] ${
          sortKey === key ? "text-[#FF6600]" : ""
        }`}
        aria-label={`Sort by ${label}`}
      >
        {label}
        {sortKey === key ? (
          sortDir === 1 ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
        ) : (
          <ArrowUpDown className="w-3 h-3 opacity-40" />
        )}
      </button>
    </th>
  );

  const sectionHeader = (status: EntryStatus, count: number) => (
    <div
      className={`flex items-center gap-2 px-5 py-3 border-b ${
        status === "pending"
          ? "bg-amber-50 border-amber-200"
          : status === "approved"
            ? "bg-emerald-50/60 border-gray-100"
            : "bg-red-50/60 border-gray-100"
      }`}
    >
      {status === "pending" ? (
        <Clock className="w-4 h-4 text-amber-600" />
      ) : status === "approved" ? (
        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
      ) : (
        <XCircle className="w-4 h-4 text-red-500" />
      )}
      <span className="font-extrabold text-sm">
        {status === "pending"
          ? "Waiting for approval"
          : status === "approved"
            ? "Approved"
            : "Rejected"}
      </span>
      <span className="text-xs font-bold text-gray-500">
        {count} {count === 1 ? "entry" : "entries"}
      </span>
      {status === "pending" && (
        <span className="text-xs text-amber-700 hidden sm:inline">
          — oldest first is a good habit; click Review to add the rate.
        </span>
      )}
    </div>
  );

  const reviewButton = (kind: Tab, entry: { id: string; status: EntryStatus }) => (
    <button
      onClick={() => openReview(kind, entry.id)}
      className={`inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] ${
        entry.status === "pending"
          ? "bg-[#FF6600] hover:bg-[#e55c00] text-white"
          : "bg-gray-100 hover:bg-gray-200 text-gray-700"
      }`}
    >
      {entry.status === "pending" ? (
        <>
          <ClipboardCheck className="w-4 h-4" /> Review
        </>
      ) : (
        "View"
      )}
    </button>
  );

  const enteredCell = (enteredBy: string, enteredVia: "app" | "admin") => (
    <div className="flex flex-col items-start gap-1">
      <span className="font-medium whitespace-nowrap">{enteredBy}</span>
      <ViaPill via={enteredVia} />
    </div>
  );

  const dateCell = (entry: { date: string; status: EntryStatus }) => (
    <div className="flex flex-col items-start gap-1">
      <span className="tabular-nums whitespace-nowrap">{fmtDate(entry.date)}</span>
      {entry.status === "pending" && <AgeBadge date={entry.date} />}
    </div>
  );

  const emptyState = (label: string) => (
    <div className="px-5 py-12 text-center">
      <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-3" />
      <p className="font-bold text-gray-900">Nothing here</p>
      <p className="text-sm text-gray-500 mt-1">
        No {label} match these filters. Try clearing the search or date range.
      </p>
    </div>
  );

  // ---- selected entry for the modal (fresh from store each render) ----
  const selectedFuel: FuelEntry | undefined =
    selected?.kind === "fuel" ? data.fuel.find((e) => e.id === selected.id) : undefined;
  const selectedSteam: SteamEntry | undefined =
    selected?.kind === "steam" ? data.steam.find((e) => e.id === selected.id) : undefined;
  const selectedExpense: Expense | undefined =
    selected?.kind === "expenses" ? data.expenses.find((e) => e.id === selected.id) : undefined;
  const modalEntry = selectedFuel ?? selectedSteam ?? selectedExpense;

  const detailRow = (label: string, value: React.ReactNode) => (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-gray-100 last:border-0">
      <span className="text-xs font-bold uppercase tracking-wider text-gray-400 shrink-0 pt-0.5">
        {label}
      </span>
      <span className="text-sm font-semibold text-gray-900 text-right">{value}</span>
    </div>
  );

  const photoBlock = (photo: string | null, alt: string) =>
    photo ? (
      // Receipt photos are user-uploaded data URLs — plain img on purpose.
      <img
        src={photo}
        alt={alt}
        className="w-full max-h-72 object-contain rounded-2xl border border-gray-200 bg-gray-50"
      />
    ) : (
      <div className="flex items-center gap-3 rounded-2xl border border-dashed border-gray-300 bg-gray-50 px-4 py-5 text-sm text-gray-500">
        <ImageIcon className="w-5 h-5 shrink-0 text-gray-400" />
        No receipt photo was attached to this entry.
      </div>
    );

  const tabs: { key: Tab; label: string; icon: React.ElementType }[] = [
    { key: "fuel", label: "Fuel Entries", icon: Truck },
    { key: "steam", label: "Steam", icon: Gauge },
    { key: "expenses", label: "Expenses", icon: Receipt },
  ];

  const hasFilters =
    search || statusFilter !== "all" || vendorFilter !== "all" || siteFilter !== "all" ||
    categoryFilter !== "all" || dateFrom || dateTo;

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setVendorFilter("all");
    setSiteFilter("all");
    setCategoryFilter("all");
    setDateFrom("");
    setDateTo("");
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold tracking-tight font-[family-name:var(--font-display)]">
          Approvals
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Entries from the Field App wait here. Add the rate and approve — the vendor / client
          ledger and warehouse stock update on their own. Pending entries count nowhere until
          approved.
        </p>
      </div>

      {notice && (
        <div className="flex items-start gap-3 bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3" role="status">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <p className="text-sm font-semibold text-emerald-900 flex-1">{notice}</p>
          <button
            onClick={() => setNotice(null)}
            aria-label="Dismiss"
            className="w-11 h-11 -my-2 flex items-center justify-center rounded-full hover:bg-emerald-100 text-emerald-700 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Approval queues">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full text-sm font-bold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] ${
              tab === key
                ? "bg-[#181B20] text-white border-[#181B20]"
                : "bg-white text-gray-700 border-gray-200 hover:border-gray-300"
            }`}
          >
            <Icon className={`w-4 h-4 ${tab === key ? "text-[#FF6600]" : "text-gray-400"}`} />
            {label}
            {pendingCounts[key] > 0 && (
              <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-amber-400 text-amber-950 text-[11px] font-black flex items-center justify-center">
                {pendingCounts[key]}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-3xl p-4">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          <div className="col-span-2">
            <label htmlFor="ap-search" className={labelCls}>
              {tab === "fuel" ? "Search vehicle / vendor / factory" : "Search"}
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="ap-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tab === "fuel" ? "Vehicle no, entry no, driver…" : "Entry no, note, name…"}
                className={`${inputCls} w-full pl-9`}
              />
            </div>
          </div>
          {tab === "fuel" && (
            <div>
              <label htmlFor="ap-vendor" className={labelCls}>Vendor</label>
              <select id="ap-vendor" value={vendorFilter} onChange={(e) => setVendorFilter(e.target.value)} className={`${inputCls} w-full`}>
                <option value="all">All vendors</option>
                {data.vendors.map((v) => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
              </select>
            </div>
          )}
          {tab === "expenses" && (
            <div>
              <label htmlFor="ap-category" className={labelCls}>Category</label>
              <select id="ap-category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={`${inputCls} w-full`}>
                <option value="all">All categories</option>
                {["Diesel", "Fuel", "Food", "Purchase", "Salary", "Entertainment", "Misc"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="ap-site" className={labelCls}>Factory / Site</label>
            <select id="ap-site" value={siteFilter} onChange={(e) => setSiteFilter(e.target.value)} className={`${inputCls} w-full`}>
              <option value="all">All factories</option>
              {data.sites.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ap-status" className={labelCls}>Status</label>
            <select
              id="ap-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "all" | EntryStatus)}
              className={`${inputCls} w-full`}
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          <div>
            <label htmlFor="ap-from" className={labelCls}>From date</label>
            <input id="ap-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={`${inputCls} w-full`} />
          </div>
          <div>
            <label htmlFor="ap-to" className={labelCls}>To date</label>
            <input id="ap-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={`${inputCls} w-full`} />
          </div>
        </div>
        {hasFilters && (
          <button onClick={clearFilters} className="mt-3 text-sm font-bold text-[#FF6600] hover:underline min-h-[44px]">
            Clear all filters
          </button>
        )}
      </div>

      {/* Fuel table */}
      {tab === "fuel" && (
        <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden">
          {sectionsFor(fuelRows).length === 0 && emptyState("fuel entries")}
          {sectionsFor(fuelRows).map((section) => (
            <div key={section.status}>
              {sectionHeader(section.status, section.rows.length)}
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[980px]">
                  <thead>
                    <tr className="bg-gray-50 text-left text-[11px] text-gray-400 sticky top-0">
                      <SortHeader label="Entry" sortKey="entryNo" first />
                      <SortHeader label="Date" sortKey="date" />
                      <SortHeader label="Vehicle" sortKey="vehicle" />
                      <SortHeader label="Vendor" sortKey="party" />
                      <SortHeader label="Factory" sortKey="site" />
                      <th className="px-3 py-3 font-bold uppercase tracking-wider">Item</th>
                      <SortHeader label="Monds" sortKey="qty" align="right" />
                      <th className="px-3 py-3 font-bold uppercase tracking-wider text-right">Rate</th>
                      <SortHeader label="Amount" sortKey="amount" align="right" />
                      <th className="px-3 py-3 font-bold uppercase tracking-wider">Entered by</th>
                      <SortHeader label="Status" sortKey="status" />
                      <th className="px-5 py-3" aria-label="Action" />
                    </tr>
                  </thead>
                  <tbody>
                    {section.rows.map((e, i) => (
                      <tr key={e.id} className={i % 2 === 1 ? "bg-gray-50/60" : ""}>
                        <td className="pl-5 pr-3 py-3 font-bold whitespace-nowrap">{e.entryNo}</td>
                        <td className="px-3 py-3">{dateCell(e)}</td>
                        <td className="px-3 py-3 font-extrabold whitespace-nowrap">{e.vehicleNo}</td>
                        <td className="px-3 py-3 font-semibold">{data.vendorName.get(e.vendorId) ?? "—"}</td>
                        <td className="px-3 py-3">{data.siteName.get(e.siteId) ?? "—"}</td>
                        <td className="px-3 py-3 whitespace-nowrap">{data.itemName.get(e.fuelItemId) ?? "—"}</td>
                        <td className="px-3 py-3 text-right tabular-nums font-semibold">{fmtNum(e.qtyMonds)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {e.ratePerMond != null ? fmtNum(e.ratePerMond) : "—"}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums font-bold">
                          {e.amount != null ? fmtRs(e.amount) : "—"}
                        </td>
                        <td className="px-3 py-3">{enteredCell(e.enteredBy, e.enteredVia)}</td>
                        <td className="px-3 py-3"><StatusPill status={e.status} /></td>
                        <td className="px-5 py-3 text-right">{reviewButton("fuel", e)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Steam table */}
      {tab === "steam" && (
        <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden">
          {sectionsFor(steamRows).length === 0 && emptyState("steam entries")}
          {sectionsFor(steamRows).map((section) => (
            <div key={section.status}>
              {sectionHeader(section.status, section.rows.length)}
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[860px]">
                  <thead>
                    <tr className="bg-gray-50 text-left text-[11px] text-gray-400 sticky top-0">
                      <SortHeader label="Entry" sortKey="entryNo" first />
                      <SortHeader label="Date" sortKey="date" />
                      <SortHeader label="Factory" sortKey="site" />
                      <th className="px-3 py-3 font-bold uppercase tracking-wider">Boiler</th>
                      <th className="px-3 py-3 font-bold uppercase tracking-wider">Shift</th>
                      <SortHeader label="Tons" sortKey="qty" align="right" />
                      <th className="px-3 py-3 font-bold uppercase tracking-wider text-right">Rate / ton</th>
                      <SortHeader label="Amount" sortKey="amount" align="right" />
                      <th className="px-3 py-3 font-bold uppercase tracking-wider">Entered by</th>
                      <SortHeader label="Status" sortKey="status" />
                      <th className="px-5 py-3" aria-label="Action" />
                    </tr>
                  </thead>
                  <tbody>
                    {section.rows.map((e, i) => (
                      <tr key={e.id} className={i % 2 === 1 ? "bg-gray-50/60" : ""}>
                        <td className="pl-5 pr-3 py-3 font-bold whitespace-nowrap">{e.entryNo}</td>
                        <td className="px-3 py-3">{dateCell(e)}</td>
                        <td className="px-3 py-3 font-semibold">{data.siteName.get(e.siteId) ?? "—"}</td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {e.boilerId ? data.boilerCode.get(e.boilerId) ?? "—" : "—"}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">{e.shift}</td>
                        <td className="px-3 py-3 text-right tabular-nums font-semibold">{fmtNum(e.tons)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {e.ratePerTon != null ? fmtNum(e.ratePerTon) : "—"}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums font-bold">
                          {e.amount != null ? fmtRs(e.amount) : "—"}
                        </td>
                        <td className="px-3 py-3">{enteredCell(e.enteredBy, e.enteredVia)}</td>
                        <td className="px-3 py-3"><StatusPill status={e.status} /></td>
                        <td className="px-5 py-3 text-right">{reviewButton("steam", e)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Expenses table */}
      {tab === "expenses" && (
        <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden">
          {sectionsFor(expenseRows).length === 0 && emptyState("expenses")}
          {sectionsFor(expenseRows).map((section) => (
            <div key={section.status}>
              {sectionHeader(section.status, section.rows.length)}
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[860px]">
                  <thead>
                    <tr className="bg-gray-50 text-left text-[11px] text-gray-400 sticky top-0">
                      <SortHeader label="Entry" sortKey="entryNo" first />
                      <SortHeader label="Date" sortKey="date" />
                      <SortHeader label="Factory" sortKey="site" />
                      <SortHeader label="Category" sortKey="party" />
                      <th className="px-3 py-3 font-bold uppercase tracking-wider">Note</th>
                      <th className="px-3 py-3 font-bold uppercase tracking-wider">Paid from</th>
                      <SortHeader label="Amount" sortKey="amount" align="right" />
                      <th className="px-3 py-3 font-bold uppercase tracking-wider">Entered by</th>
                      <SortHeader label="Status" sortKey="status" />
                      <th className="px-5 py-3" aria-label="Action" />
                    </tr>
                  </thead>
                  <tbody>
                    {section.rows.map((e, i) => (
                      <tr key={e.id} className={i % 2 === 1 ? "bg-gray-50/60" : ""}>
                        <td className="pl-5 pr-3 py-3 font-bold whitespace-nowrap">{e.entryNo}</td>
                        <td className="px-3 py-3">{dateCell(e)}</td>
                        <td className="px-3 py-3 font-semibold">{data.siteName.get(e.siteId) ?? "—"}</td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold border bg-gray-50 text-gray-700 border-gray-200">
                            {e.category}
                          </span>
                        </td>
                        <td className="px-3 py-3 max-w-[260px] truncate" title={e.note}>{e.note || "—"}</td>
                        <td className="px-3 py-3 whitespace-nowrap capitalize">{e.paidFrom}</td>
                        <td className="px-3 py-3 text-right tabular-nums font-bold">{fmtRs(e.amount)}</td>
                        <td className="px-3 py-3">{enteredCell(e.enteredBy, e.enteredVia)}</td>
                        <td className="px-3 py-3"><StatusPill status={e.status} /></td>
                        <td className="px-5 py-3 text-right">{reviewButton("expenses", e)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Review / approve modal */}
      {selected && modalEntry && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center px-3 py-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Review ${modalEntry.entryNo}`}
        >
          <button aria-label="Close" onClick={closeModal} className="absolute inset-0 bg-black/50 backdrop-blur-[2px] cursor-default" />
          <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-gray-200 overflow-hidden max-h-full flex flex-col">
            <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-gray-100 shrink-0">
              <div>
                <h3 className="text-lg font-extrabold tracking-tight font-[family-name:var(--font-display)]">
                  {selected.kind === "fuel"
                    ? `Fuel entry ${modalEntry.entryNo}`
                    : selected.kind === "steam"
                      ? `Steam entry ${modalEntry.entryNo}`
                      : `Expense ${modalEntry.entryNo}`}
                </h3>
                <div className="flex items-center gap-2 mt-1.5">
                  <StatusPill status={modalEntry.status} />
                  {modalEntry.status === "pending" && <AgeBadge date={modalEntry.date} />}
                </div>
              </div>
              <button
                onClick={closeModal}
                aria-label="Close"
                className="w-11 h-11 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto px-6 py-4 space-y-4">
              {/* Details */}
              <div>
                {detailRow("Date", fmtDate(modalEntry.date))}
                {selectedFuel && (
                  <>
                    {detailRow("Vehicle no", selectedFuel.vehicleNo)}
                    {detailRow("Driver", selectedFuel.driverName || "—")}
                    {detailRow("Vendor", data.vendorName.get(selectedFuel.vendorId) ?? "—")}
                    {detailRow("Delivered to", data.siteName.get(selectedFuel.siteId) ?? "—")}
                    {detailRow("Fuel item", data.itemName.get(selectedFuel.fuelItemId) ?? "—")}
                    {detailRow("Quantity", `${fmtNum(selectedFuel.qtyMonds)} Monds`)}
                    {selectedFuel.voucherNo && detailRow("Voucher", selectedFuel.voucherNo)}
                  </>
                )}
                {selectedSteam && (
                  <>
                    {detailRow("Factory", data.siteName.get(selectedSteam.siteId) ?? "—")}
                    {detailRow(
                      "Boiler",
                      selectedSteam.boilerId
                        ? data.boilerCode.get(selectedSteam.boilerId) ?? "—"
                        : "—"
                    )}
                    {detailRow("Shift", selectedSteam.shift)}
                    {detailRow("Steam", `${fmtNum(selectedSteam.tons)} tons`)}
                    {selectedSteam.voucherNo && detailRow("Voucher", selectedSteam.voucherNo)}
                  </>
                )}
                {selectedExpense && (
                  <>
                    {detailRow("Factory", data.siteName.get(selectedExpense.siteId) ?? "—")}
                    {detailRow("Category", selectedExpense.category)}
                    {detailRow("Note", selectedExpense.note || "—")}
                    {detailRow("Paid from", selectedExpense.paidFrom === "bank" ? "Bank" : "Cash")}
                    {detailRow("Amount", fmtRs(selectedExpense.amount))}
                  </>
                )}
                {detailRow(
                  "Entered by",
                  <span className="inline-flex items-center gap-2">
                    {modalEntry.enteredBy} <ViaPill via={modalEntry.enteredVia} />
                  </span>
                )}
                {modalEntry.status === "approved" && (
                  <>
                    {selectedFuel?.ratePerMond != null &&
                      detailRow("Rate", `Rs. ${fmtNum(selectedFuel.ratePerMond)} / Mond`)}
                    {selectedSteam?.ratePerTon != null &&
                      detailRow("Rate", `Rs. ${fmtNum(selectedSteam.ratePerTon)} / ton`)}
                    {(selectedFuel?.amount != null || selectedSteam?.amount != null) &&
                      detailRow("Amount", fmtRs(selectedFuel?.amount ?? selectedSteam?.amount ?? 0))}
                    {modalEntry.approvedBy && detailRow("Approved by", modalEntry.approvedBy)}
                  </>
                )}
                {modalEntry.status === "rejected" && modalEntry.rejectionReason && (
                  <div className="mt-3 rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800">
                    <span className="font-bold">Rejection reason: </span>
                    {modalEntry.rejectionReason}
                  </div>
                )}
              </div>

              {/* Receipt / expense photo */}
              {selectedFuel && (
                <div>
                  <div className={labelCls}>Receipt photo</div>
                  {photoBlock(selectedFuel.receiptPhoto, `Receipt for vehicle ${selectedFuel.vehicleNo}`)}
                </div>
              )}
              {selectedExpense && (
                <div>
                  <div className={labelCls}>Photo</div>
                  {photoBlock(selectedExpense.photo, `Photo for expense ${selectedExpense.entryNo}`)}
                </div>
              )}

              {/* Rate entry (pending fuel / steam) */}
              {modalEntry.status === "pending" && (selectedFuel || selectedSteam) && (
                <div className="rounded-2xl bg-orange-50 border border-orange-200 p-4">
                  <label htmlFor="ap-rate" className={labelCls}>
                    {selectedFuel
                      ? `Rate per Mond (Rs.) — vendor's usual rate is pre-filled`
                      : `Rate per ton (Rs.) — factory's steam rate is pre-filled`}
                  </label>
                  <input
                    id="ap-rate"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={rateInput}
                    onChange={(e) => setRateInput(e.target.value)}
                    className={`${inputCls} w-full text-lg font-extrabold tabular-nums`}
                    aria-describedby="ap-live-amount"
                  />
                  <div id="ap-live-amount" className="mt-2 text-sm text-gray-700 tabular-nums">
                    {selectedFuel &&
                      (rateValid
                        ? `${fmtNum(selectedFuel.qtyMonds)} Monds × Rs. ${fmtNum(rate)} = `
                        : `${fmtNum(selectedFuel.qtyMonds)} Monds × rate = `)}
                    {selectedSteam &&
                      (rateValid
                        ? `${fmtNum(selectedSteam.tons)} tons × Rs. ${fmtNum(rate)} = `
                        : `${fmtNum(selectedSteam.tons)} tons × rate = `)}
                    <span className="font-extrabold text-gray-900">
                      {rateValid
                        ? fmtRs(
                            Math.round(
                              (selectedFuel ? selectedFuel.qtyMonds : selectedSteam!.tons) *
                                rate *
                                100
                            ) / 100
                          )
                        : "—"}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {selectedFuel
                      ? "Approving credits the vendor's ledger and stocks the fuel in at the factory."
                      : "Approving debits the factory client's ledger."}
                  </p>
                </div>
              )}

              {/* Reject reason (pending only) */}
              {modalEntry.status === "pending" && (
                <div>
                  <label htmlFor="ap-reject" className={labelCls}>
                    Rejecting? Reason for the foreman
                  </label>
                  <input
                    id="ap-reject"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="e.g. Vehicle number does not match the parchi"
                    className={`${inputCls} w-full`}
                  />
                </div>
              )}

              {modalError && (
                <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-semibold text-red-700" role="alert">
                  {modalError}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-gray-100 flex flex-wrap gap-2 shrink-0">
              {modalEntry.status === "pending" ? (
                <>
                  <button
                    onClick={handleApprove}
                    disabled={(selectedFuel || selectedSteam) ? !rateValid : false}
                    className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-200 disabled:text-gray-400 text-white text-sm font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Approve
                    {selectedFuel && rateValid && ` — ${fmtRs(Math.round(selectedFuel.qtyMonds * rate * 100) / 100)}`}
                    {selectedSteam && rateValid && ` — ${fmtRs(Math.round(selectedSteam.tons * rate * 100) / 100)}`}
                    {selectedExpense && ` — ${fmtRs(selectedExpense.amount)}`}
                  </button>
                  <button
                    onClick={handleReject}
                    className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-full bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-sm font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                  >
                    <XCircle className="w-4 h-4" />
                    Reject
                  </button>
                  <button
                    onClick={closeModal}
                    className="inline-flex items-center justify-center min-h-[48px] px-4 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold transition-colors"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  onClick={closeModal}
                  className="flex-1 min-h-[48px] px-4 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold transition-colors"
                >
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
