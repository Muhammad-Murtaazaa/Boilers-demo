"use client";

import { useEffect, useMemo, useState, Suspense, useRef } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Search,
  X,
  Plus,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Truck,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  ClipboardCheck,
} from "lucide-react";
import { DemoStore, type EntryStatus, type FuelEntry } from "../../demo-store";
import Modal from "../_components/Modal";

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
const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
};

type SortKey =
  | "date"
  | "entryNo"
  | "vehicle"
  | "driver"
  | "vendor"
  | "site"
  | "item"
  | "qty"
  | "rate"
  | "amount"
  | "status"
  | "enteredBy";

function StatusPill({ status }: { status: EntryStatus }) {
  const styles: Record<EntryStatus, string> = {
    pending: "bg-amber-50 text-amber-700 border-amber-300",
    approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
    rejected: "bg-red-50 text-red-700 border-red-200",
  };
  const labels: Record<EntryStatus, string> = {
    pending: "Pending",
    approved: "Approved",
    rejected: "Rejected",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold border ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}

const inputCls =
  "min-h-[44px] rounded-xl border border-gray-300 bg-white px-3 text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FF6600] focus:border-[#FF6600]";
const labelCls = "block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1";

// Hoisted: inline definition remounted headers + dropped focus (S2 D-04).
function SortHeader({
  label,
  sortKey: key,
  align = "left",
  first = false,
  activeKey,
  dir,
  onSort,
}: {
  label: string;
  sortKey: SortKey;
  align?: "left" | "right";
  first?: boolean;
  activeKey: SortKey;
  dir: 1 | -1;
  onSort: (key: SortKey) => void;
}) {
  const active = activeKey === key;
  return (
    <th
      scope="col"
      aria-sort={active ? (dir === 1 ? "ascending" : "descending") : undefined}
      className={`${first ? "pl-5 pr-3" : "px-3"} py-3 font-bold ${align === "right" ? "text-right" : ""}`}
    >
      <button
        onClick={() => onSort(key)}
        className={`inline-flex items-center gap-1 min-h-[44px] uppercase tracking-wider hover:text-[#FF6600] ${
          active ? "text-[#FF6600]" : ""
        }`}
        aria-label={`Sort by ${label}`}
      >
        {label}
        {active ? (
          dir === 1 ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
        ) : (
          <ArrowUpDown className="w-3 h-3 opacity-40" />
        )}
      </button>
    </th>
  );
}

function DeliveriesPageInner() {
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);

  const [search, setSearch] = useState("");
  const [vendorFilter, setVendorFilter] = useState("all");
  const [siteFilter, setSiteFilter] = useState("all");
  const [itemFilter, setItemFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | EntryStatus>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<1 | -1>(-1);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Add-entry form
  const [formDate, setFormDate] = useState(todayIso());
  const [formVendorId, setFormVendorId] = useState("");
  const [formSiteId, setFormSiteId] = useState("");
  const [formItemId, setFormItemId] = useState("");
  const [formVehicle, setFormVehicle] = useState("");
  const [formDriver, setFormDriver] = useState("");
  const [formQty, setFormQty] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setReady(true);
    // Deep links from GlobalSearch: ?search=<vehicle no> filters to that
    // load, ?vendor=<id> / ?site=<id> apply the matching filter.
    try {
      const params = new URLSearchParams(window.location.search);
      const searchParam = params.get("search");
      const vendorParam = params.get("vendor");
      const siteParam = params.get("site");
      if (searchParam) setSearch(searchParam);
      if (vendorParam && DemoStore.getVendors().some((v) => v.id === vendorParam)) {
        setVendorFilter(vendorParam);
      }
      if (siteParam && DemoStore.getSites().some((s) => s.id === siteParam)) {
        setSiteFilter(siteParam);
      }
    } catch {
      // ignore — plain /deliveries still works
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
    return {
      sites,
      vendors,
      fuelItems,
      siteName: new Map(sites.map((s) => [s.id, s.name])),
      vendorName: new Map(vendors.map((v) => [v.id, v.name])),
      itemName: new Map(fuelItems.map((f) => [f.id, f.name])),
      entries: DemoStore.getFuelEntries(),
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

  // Dashboard "Add fuel entry" links here as /deliveries?add=1.
  const searchParams = useSearchParams();
  const autoOpened = useRef(false);
  useEffect(() => {
    if (autoOpened.current || !data || searchParams.get("add") !== "1") return;
    autoOpened.current = true;
    openAdd();
    window.history.replaceState(null, "", window.location.pathname);
    // openAdd re-created each render; ref guard makes this one-shot.
  }, [searchParams, data]);

  if (!data) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-8 w-64 bg-gray-200 rounded-xl animate-pulse" />
        <div className="h-64 bg-white border border-gray-200 rounded-3xl animate-pulse" />
      </div>
    );
  }

  const q = search.trim().toLowerCase();
  const rows = data.entries
    .filter(
      (e) =>
        (vendorFilter === "all" || e.vendorId === vendorFilter) &&
        (siteFilter === "all" || e.siteId === siteFilter) &&
        (itemFilter === "all" || e.fuelItemId === itemFilter) &&
        (statusFilter === "all" || e.status === statusFilter) &&
        (!dateFrom || e.date >= dateFrom) &&
        (!dateTo || e.date <= dateTo) &&
        (!q ||
          [e.vehicleNo, e.entryNo, e.driverName, e.voucherNo, e.enteredBy]
            .concat([
              data.vendorName.get(e.vendorId) ?? "",
              data.siteName.get(e.siteId) ?? "",
              data.itemName.get(e.fuelItemId) ?? "",
            ])
            .some((p) => p?.toLowerCase().includes(q)))
    )
    .sort((a, b) => {
      const value = (e: FuelEntry): string | number => {
        switch (sortKey) {
          case "entryNo": return e.entryNo;
          case "vehicle": return e.vehicleNo;
          case "driver": return e.driverName;
          case "vendor": return data.vendorName.get(e.vendorId) ?? "";
          case "site": return data.siteName.get(e.siteId) ?? "";
          case "item": return data.itemName.get(e.fuelItemId) ?? "";
          case "qty": return e.qtyMonds;
          case "rate": return e.ratePerMond ?? -1;
          case "amount": return e.amount ?? -1;
          case "status": return e.status;
          case "enteredBy": return e.enteredBy;
          default: return e.date;
        }
      };
      const va = value(a);
      const vb = value(b);
      const cmp =
        typeof va === "number" && typeof vb === "number"
          ? va - vb
          : String(va).localeCompare(String(vb));
      // Stable, sensible tie-break: newest first.
      return cmp !== 0 ? cmp * sortDir : b.date.localeCompare(a.date);
    });

  const approvedRows = rows.filter((e) => e.status === "approved");
  const pendingRows = rows.filter((e) => e.status === "pending");
  const totals = {
    approvedQty: approvedRows.reduce((s, e) => s + e.qtyMonds, 0),
    approvedValue: approvedRows.reduce((s, e) => s + (e.amount ?? 0), 0),
    pendingQty: pendingRows.reduce((s, e) => s + e.qtyMonds, 0),
  };

  const detail: FuelEntry | undefined = detailId
    ? data.entries.find((e) => e.id === detailId)
    : undefined;

  const hasFilters =
    search || vendorFilter !== "all" || siteFilter !== "all" || itemFilter !== "all" ||
    statusFilter !== "all" || dateFrom || dateTo;

  const clearFilters = () => {
    setSearch("");
    setVendorFilter("all");
    setSiteFilter("all");
    setItemFilter("all");
    setStatusFilter("all");
    setDateFrom("");
    setDateTo("");
  };

  const openAdd = () => {
    setFormDate(todayIso());
    setFormVendorId(data.vendors.find((v) => v.status === "active")?.id ?? data.vendors[0]?.id ?? "");
    setFormSiteId(data.sites.find((s) => s.status === "active")?.id ?? data.sites[0]?.id ?? "");
    setFormItemId(data.fuelItems[0]?.id ?? "");
    setFormVehicle("");
    setFormDriver("");
    setFormQty("");
    setFormError(null);
    setAddOpen(true);
  };

  const submitAdd = () => {
    const qty = Number(formQty);
    if (!formDate) return setFormError("Choose the delivery date.");
    if (!formVendorId) return setFormError("Choose the vendor.");
    if (!formSiteId) return setFormError("Choose the factory it was delivered to.");
    if (!formItemId) return setFormError("Choose the fuel item.");
    if (!formVehicle.trim()) return setFormError("Enter the vehicle number.");
    if (!Number.isFinite(qty) || qty <= 0)
      return setFormError("Enter the quantity in Monds (more than zero).");
    const result = DemoStore.addFuelEntry({
      date: formDate,
      vendorId: formVendorId,
      siteId: formSiteId,
      fuelItemId: formItemId,
      vehicleNo: formVehicle.trim(),
      driverName: formDriver.trim(),
      qtyMonds: qty,
      enteredBy: data.activeUser?.name ?? "Unknown",
      enteredVia: "admin",
      receiptPhoto: null,
    });
    if (!result) return setFormError("Could not save — the vendor or factory may be inactive. Pick an active vendor and factory, then try again.");
    setAddOpen(false);
    setNotice(
      `Fuel entry ${result.entryNo} saved as Pending. Add the rate and approve it in Approvals — it counts in the ledgers only after approval.`
    );
  };

  const detailRow = (label: string, value: React.ReactNode) => (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-gray-100 last:border-0">
      <span className="text-xs font-bold uppercase tracking-wider text-gray-400 shrink-0 pt-0.5">
        {label}
      </span>
      <span className="text-sm font-semibold text-gray-900 text-right">{value}</span>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight font-[family-name:var(--font-display)]">
            Fuel Deliveries
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            Every fuel load — entered by the foreman from the Field App or here in the office.
            Click a row for the full entry and receipt photo.
          </p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full bg-[#FF6600] hover:bg-[#e55c00] text-white text-sm font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] focus-visible:ring-offset-2 shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Entry
        </button>
      </div>

      {notice && (
        <div className="flex items-start gap-3 bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3" role="status">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <p className="text-sm font-semibold text-emerald-900 flex-1">
            {notice}{" "}
            <Link href="/approvals" className="underline font-extrabold">
              Open Approvals
            </Link>
          </p>
          <button
            onClick={() => setNotice(null)}
            aria-label="Dismiss"
            className="w-11 h-11 -my-2 flex items-center justify-center rounded-full hover:bg-emerald-100 text-emerald-700 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-3xl p-4">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-7 gap-3">
          <div className="col-span-2">
            <label htmlFor="fd-search" className={labelCls}>Search vehicle no</label>
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="fd-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Vehicle no, entry no, driver…"
                className={`${inputCls} w-full pl-9`}
              />
            </div>
          </div>
          <div>
            <label htmlFor="fd-vendor" className={labelCls}>Vendor</label>
            <select id="fd-vendor" value={vendorFilter} onChange={(e) => setVendorFilter(e.target.value)} className={`${inputCls} w-full`}>
              <option value="all">All vendors</option>
              {data.vendors.map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="fd-site" className={labelCls}>Factory</label>
            <select id="fd-site" value={siteFilter} onChange={(e) => setSiteFilter(e.target.value)} className={`${inputCls} w-full`}>
              <option value="all">All factories</option>
              {data.sites.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="fd-item" className={labelCls}>Fuel item</label>
            <select id="fd-item" value={itemFilter} onChange={(e) => setItemFilter(e.target.value)} className={`${inputCls} w-full`}>
              <option value="all">All items</option>
              {data.fuelItems.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="fd-status" className={labelCls}>Status</label>
            <select
              id="fd-status"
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
            <label htmlFor="fd-from" className={labelCls}>From date</label>
            <input id="fd-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={`${inputCls} w-full`} />
          </div>
          <div>
            <label htmlFor="fd-to" className={labelCls}>To date</label>
            <input id="fd-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={`${inputCls} w-full`} />
          </div>
        </div>
        {hasFilters && (
          <button onClick={clearFilters} className="mt-3 text-sm font-bold text-[#FF6600] hover:underline min-h-[44px]">
            Clear all filters
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden">
        <div className="overflow-x-auto max-h-[70vh] overflow-y-auto">
          <table className="w-full text-sm min-w-[1120px]">
            <thead className="sticky top-0 z-10">
              <tr className="bg-gray-50 text-left text-[11px] text-gray-400 shadow-[0_1px_0_#e5e7eb]">
                <SortHeader label="Date" sortKey="date" first activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                <SortHeader label="Entry" sortKey="entryNo" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                <SortHeader label="Vehicle" sortKey="vehicle" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                <SortHeader label="Vendor" sortKey="vendor" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                <SortHeader label="Factory delivered" sortKey="site" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                <SortHeader label="Fuel item" sortKey="item" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                <SortHeader label="Quantity (Monds)" sortKey="qty" align="right" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                <SortHeader label="Rate" sortKey="rate" align="right" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                <SortHeader label="Amount" sortKey="amount" align="right" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                <SortHeader label="Status" sortKey="status" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                <SortHeader label="Entered by" sortKey="enteredBy" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
              </tr>
            </thead>
            <tbody>
              {rows.map((e, i) => (
                <tr
                  key={e.id}
                  onClick={() => setDetailId(e.id)}
                  className={`cursor-pointer hover:bg-orange-50/60 transition-colors ${
                    i % 2 === 1 ? "bg-gray-50/60" : ""
                  }`}
                  title="Click for full entry"
                >
                  <td className="pl-5 pr-3 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <span className="tabular-nums whitespace-nowrap">{fmtDate(e.date)}</span>
                      {e.status === "pending" && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700">
                          <Clock className="w-3 h-3" />
                          {ageDays(e.date) === 0 ? "Today" : `${ageDays(e.date)}d waiting`}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3 font-bold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={(ev) => { ev.stopPropagation(); setDetailId(e.id); }}
                      className="min-h-[44px] inline-flex items-center font-bold text-[#FF6600] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] rounded-lg px-1 -mx-1"
                      aria-label={`View fuel entry ${e.entryNo}, vehicle ${e.vehicleNo}, ${data.vendorName.get(e.vendorId) ?? ""}`}
                    >
                      {e.entryNo}
                    </button>
                  </td>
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
                  <td className="px-3 py-3"><StatusPill status={e.status} /></td>
                  <td className="px-3 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <span className="font-medium whitespace-nowrap">{e.enteredBy}</span>
                      <span
                        className={`inline-flex px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${
                          e.enteredVia === "app"
                            ? "bg-sky-50 text-sky-700 border-sky-200"
                            : "bg-gray-100 text-gray-600 border-gray-200"
                        }`}
                      >
                        {e.enteredVia === "app" ? "Field App" : "Office"}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={11} className="px-5 py-12 text-center">
                    <Truck className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                    <p className="font-bold text-gray-900">No fuel entries match</p>
                    <p className="text-sm text-gray-500 mt-1">
                      Try clearing the filters, or add an entry with the button above.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot>
                <tr className="bg-[#181B20] text-white font-bold">
                  <td colSpan={6} className="pl-5 pr-3 py-3.5">
                    Totals — {approvedRows.length} approved load{approvedRows.length === 1 ? "" : "s"}
                    {pendingRows.length > 0 &&
                      ` · ${pendingRows.length} pending (${fmtNum(totals.pendingQty, 1)} Monds, not counted)`}
                    {hasFilters ? " · filtered view" : ""}
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums">
                    {fmtNum(totals.approvedQty)} Monds
                  </td>
                  <td className="px-3 py-3.5" />
                  <td className="px-3 py-3.5 text-right tabular-nums">
                    {fmtRs(totals.approvedValue)}
                  </td>
                  <td colSpan={2} className="px-3 py-3.5" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Detail drawer */}
      {detail && (
        <Modal
          label={`Fuel entry ${detail.entryNo}`}
          onClose={() => setDetailId(null)}
          backdropClassName="fixed inset-0 z-[70] bg-black/50 backdrop-blur-[2px]"
          panelClassName="absolute right-0 top-0 bottom-0 w-[420px] max-w-[92vw] bg-white shadow-2xl flex flex-col"
        >
            <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-gray-100 shrink-0">
              <div>
                <h3 className="text-lg font-extrabold tracking-tight font-[family-name:var(--font-display)]">
                  Vehicle {detail.vehicleNo}
                </h3>
                <div className="flex items-center gap-2 mt-1.5">
                  <span className="text-xs font-bold text-gray-400">{detail.entryNo}</span>
                  <StatusPill status={detail.status} />
                  {detail.status === "pending" && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700">
                      <Clock className="w-3 h-3" />
                      {ageDays(detail.date) === 0 ? "Today" : `${ageDays(detail.date)}d waiting`}
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => setDetailId(null)}
                aria-label="Close details"
                className="w-11 h-11 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto px-6 py-4 space-y-4">
              <div>
                {detailRow("Date", fmtDate(detail.date))}
                {detailRow("Vendor", data.vendorName.get(detail.vendorId) ?? "—")}
                {detailRow("Delivered to", data.siteName.get(detail.siteId) ?? "—")}
                {detailRow("Fuel item", data.itemName.get(detail.fuelItemId) ?? "—")}
                {detailRow("Driver", detail.driverName || "—")}
                {detailRow("Quantity", `${fmtNum(detail.qtyMonds)} Monds`)}
                {detailRow(
                  "Rate",
                  detail.ratePerMond != null ? `Rs. ${fmtNum(detail.ratePerMond)} / Mond` : "Not set yet"
                )}
                {detailRow("Amount", detail.amount != null ? fmtRs(detail.amount) : "—")}
                {detail.voucherNo && detailRow("Voucher", detail.voucherNo)}
                {detailRow(
                  "Entered by",
                  `${detail.enteredBy} (${detail.enteredVia === "app" ? "Field App" : "Office"})`
                )}
                {detail.approvedBy && detailRow("Approved by", detail.approvedBy)}
                {detail.approvedAt && detailRow("Approved at", fmtDate(detail.approvedAt.slice(0, 10)))}
              </div>
              {detail.status === "rejected" && detail.rejectionReason && (
                <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800">
                  <span className="font-bold">Rejection reason: </span>
                  {detail.rejectionReason}
                </div>
              )}
              <div>
                <div className={labelCls}>Receipt photo</div>
                {detail.receiptPhoto ? (
                  // Receipt photos are user-uploaded data URLs — plain img on purpose.
                  <img
                    src={detail.receiptPhoto}
                    alt={`Receipt for vehicle ${detail.vehicleNo}`}
                    className="w-full max-h-80 object-contain rounded-2xl border border-gray-200 bg-gray-50"
                  />
                ) : (
                  <div className="flex items-center gap-3 rounded-2xl border border-dashed border-gray-300 bg-gray-50 px-4 py-5 text-sm text-gray-500">
                    <ImageIcon className="w-5 h-5 shrink-0 text-gray-400" />
                    No receipt photo was attached to this entry.
                  </div>
                )}
              </div>
              {detail.status === "pending" && (
                <Link
                  href="/approvals"
                  className="flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-full bg-[#FF6600] hover:bg-[#e55c00] text-white text-sm font-extrabold transition-colors"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  Add rate &amp; approve in Approvals
                </Link>
              )}
            </div>
        </Modal>
      )}

      {/* Add entry modal */}
      {addOpen && (
        <Modal
          label="Add fuel entry"
          onClose={() => setAddOpen(false)}
          onSubmit={submitAdd}
          backdropClassName="fixed inset-0 z-[70] flex items-center justify-center px-3 py-6 bg-black/50 backdrop-blur-[2px]"
          panelClassName="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-gray-200 overflow-hidden max-h-full flex flex-col"
        >
            <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-gray-100 shrink-0">
              <div>
                <h3 className="text-lg font-extrabold tracking-tight font-[family-name:var(--font-display)]">
                  Add fuel entry
                </h3>
                <p className="text-xs text-gray-500 mt-1">
                  Saved as Pending — add the rate and approve it in Approvals.
                </p>
              </div>
              <button
                onClick={() => setAddOpen(false)}
                aria-label="Cancel"
                className="w-11 h-11 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto px-6 py-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="add-date" className={labelCls}>Date</label>
                  <input id="add-date" type="date" value={formDate} onChange={(e) => setFormDate(e.target.value)} className={`${inputCls} w-full`} />
                </div>
                <div>
                  <label htmlFor="add-vehicle" className={labelCls}>Vehicle no</label>
                  <input id="add-vehicle" value={formVehicle} onChange={(e) => setFormVehicle(e.target.value)} placeholder="e.g. 2753" className={`${inputCls} w-full`} />
                </div>
                <div>
                  <label htmlFor="add-vendor" className={labelCls}>Vendor</label>
                  <select id="add-vendor" value={formVendorId} onChange={(e) => setFormVendorId(e.target.value)} className={`${inputCls} w-full`}>
                    {data.vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}{v.status === "inactive" ? " (inactive)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="add-site" className={labelCls}>Delivered to (factory)</label>
                  <select id="add-site" value={formSiteId} onChange={(e) => setFormSiteId(e.target.value)} className={`${inputCls} w-full`}>
                    {data.sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}{s.status === "inactive" ? " (inactive)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="add-item" className={labelCls}>Fuel item</label>
                  <select id="add-item" value={formItemId} onChange={(e) => setFormItemId(e.target.value)} className={`${inputCls} w-full`}>
                    {data.fuelItems.map((f) => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="add-qty" className={labelCls}>Quantity (Monds)</label>
                  <input
                    id="add-qty"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={formQty}
                    onChange={(e) => setFormQty(e.target.value)}
                    placeholder="e.g. 180"
                    className={`${inputCls} w-full tabular-nums`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="add-driver" className={labelCls}>Driver name (optional)</label>
                  <input id="add-driver" value={formDriver} onChange={(e) => setFormDriver(e.target.value)} placeholder="Driver name" className={`${inputCls} w-full`} />
                </div>
              </div>
              {formError && (
                <div className="mt-4 rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-semibold text-red-700" role="alert">
                  {formError}
                </div>
              )}
            </div>
            <div className="px-6 py-4 border-t border-gray-100 flex flex-wrap gap-2 shrink-0">
              <button
                onClick={submitAdd}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-full bg-[#FF6600] hover:bg-[#e55c00] text-white text-sm font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] focus-visible:ring-offset-2"
              >
                <Plus className="w-4 h-4" />
                Save as Pending
              </button>
              <button
                onClick={() => setAddOpen(false)}
                className="min-h-[48px] px-5 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold transition-colors"
              >
                Cancel
              </button>
            </div>
        </Modal>
      )}
    </div>
  );
}

export default function DeliveriesPage() {
  return (
    <Suspense fallback={null}>
      <DeliveriesPageInner />
    </Suspense>
  );
}
