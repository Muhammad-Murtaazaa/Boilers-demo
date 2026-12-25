"use client";

/**
 * Warehouse — fuel stock per factory site × fuel item (Monds).
 * Received = approved fuel loads (warehouse 'in' movements);
 * Dispatched = consumption / transfer-out / adjustment 'out' entries;
 * transfers credit the destination site in the same atomic entry;
 * Balance = received − dispatched. Dispatch-out is refused over balance.
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Warehouse,
  Search,
  Printer,
  Download,
  Plus,
  X,
  ArrowDownToLine,
  ArrowUpFromLine,
  AlertTriangle,
  CheckCircle2,
  Boxes,
  Factory,
  Scale,
} from "lucide-react";
import { DemoStore } from "../../demo-store";
import type { FuelItem, Site, WarehouseMovement } from "../../demo-store";
import Modal from "../_components/Modal";

/** Balance (Monds) below this is flagged low stock. */
const LOW_STOCK_MONDS = 100;

const qty2 = (n: number): string =>
  n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qty3 = (n: number): string =>
  n.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

const dmy = (iso: string): string => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
};

const isoOf = (d: Date): string => {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
};
const todayIso = (): string => isoOf(new Date());

function downloadCsv(filename: string, rows: string[][]): void {
  // Quote every cell; prefix formula-leading cells (= + - @ tab CR) with '
  // so spreadsheet apps treat user text as text, not a formula (CSV injection).
  const escape = (cell: string) =>
    `"${(/^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell).replace(/"/g, '""')}"`;
  const text = rows.map((r) => r.map(escape).join(",")).join("\r\n");
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const SOURCE_LABELS: Record<WarehouseMovement["source"], string> = {
  fuel_entry: "Fuel Load",
  consumption: "Stock out (boiler use)",
  transfer: "Transfer",
  adjustment: "Adjustment",
};

type OutSource = "consumption" | "transfer" | "adjustment";

interface OutFormState {
  date: string;
  siteId: string;
  toSiteId: string;
  fuelItemId: string;
  qtyMonds: string;
  source: OutSource;
  note: string;
}

const inputCls =
  "w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#FF6600] bg-white min-h-[44px]";
const labelCls = "block text-xs font-bold text-gray-700 mb-1";
const filterCls =
  "px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#FF6600] bg-white min-h-[44px]";

export default function WarehousePage() {
  const [mounted, setMounted] = useState(false);
  const [, setTick] = useState(0);

  const [siteFilter, setSiteFilter] = useState("all");
  const [itemFilter, setItemFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "in" | "out">("all");
  const [search, setSearch] = useState("");
  const [outForm, setOutForm] = useState<OutFormState | null>(null);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setMounted(true);
    // Deep link: /warehouse?site=<id> shows only that site's stock.
    try {
      const siteParam = new URLSearchParams(window.location.search).get("site");
      if (siteParam && DemoStore.getSites().some((s) => s.id === siteParam)) {
        setSiteFilter(siteParam);
      }
    } catch {
      // ignore — plain /warehouse still works
    }
    return DemoStore.subscribe(() => setTick((t) => t + 1));
  }, []);

  const sites: Site[] = mounted ? DemoStore.getSites() : [];
  const fuelItems: FuelItem[] = mounted ? DemoStore.getFuelItems() : [];
  const movements: WarehouseMovement[] = mounted ? DemoStore.getWarehouseMovements() : [];
  const summary = mounted ? DemoStore.warehouseSummary() : [];
  const activeUser = mounted ? DemoStore.getActiveUser() : null;

  const siteName = (id: string) => sites.find((s) => s.id === id)?.name ?? id;
  const itemName = (id: string) => fuelItems.find((f) => f.id === id)?.name ?? id;

  const stockRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summary
      .filter((row) => siteFilter === "all" || row.siteId === siteFilter)
      .filter((row) => itemFilter === "all" || row.fuelItemId === itemFilter)
      .filter(
        (row) =>
          !q ||
          siteName(row.siteId).toLowerCase().includes(q) ||
          itemName(row.fuelItemId).toLowerCase().includes(q)
      )
      .sort(
        (a, b) =>
          siteName(a.siteId).localeCompare(siteName(b.siteId)) ||
          itemName(a.fuelItemId).localeCompare(itemName(b.fuelItemId))
      );
  }, [summary, siteFilter, itemFilter, search, sites, fuelItems]);

  // KPI tiles follow the same site/item/search scope as the stock table
  // footer (audit D-25). The movement-type filter applies to the movements
  // table only and is labelled as such below the tiles.
  const totals = useMemo(
    () => ({
      received: stockRows.reduce((s, r) => s + r.received, 0),
      dispatched: stockRows.reduce((s, r) => s + r.dispatched, 0),
      balance: stockRows.reduce((s, r) => s + r.balance, 0),
      low: stockRows.filter((r) => r.balance < LOW_STOCK_MONDS).length,
      combos: stockRows.length,
    }),
    [stockRows]
  );
  const kpiFiltered = siteFilter !== "all" || itemFilter !== "all" || search.trim() !== "";

  /** Movements newest-first, each with its site×item running balance. */
  const movementRows = useMemo(() => {
    const sortedAsc = [...movements].sort(
      (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
    );
    const running = new Map<string, number>();
    const withBalance = sortedAsc.map((m) => {
      const key = `${m.siteId}|${m.fuelItemId}`;
      const next = (running.get(key) ?? 0) + (m.type === "in" ? m.qtyMonds : -m.qtyMonds);
      running.set(key, next);
      return { movement: m, balanceAfter: next };
    });
    const q = search.trim().toLowerCase();
    return withBalance
      .filter(({ movement: m }) => siteFilter === "all" || m.siteId === siteFilter)
      .filter(({ movement: m }) => itemFilter === "all" || m.fuelItemId === itemFilter)
      .filter(({ movement: m }) => typeFilter === "all" || m.type === typeFilter)
      .filter(
        ({ movement: m }) =>
          !q ||
          siteName(m.siteId).toLowerCase().includes(q) ||
          itemName(m.fuelItemId).toLowerCase().includes(q) ||
          m.note.toLowerCase().includes(q) ||
          m.enteredBy.toLowerCase().includes(q)
      )
      .reverse();
  }, [movements, siteFilter, itemFilter, typeFilter, search, sites, fuelItems]);

  if (!mounted) {
    return <div className="py-16 text-center text-sm text-gray-500">Loading warehouse…</div>;
  }

  const openOutForm = (siteId?: string, fuelItemId?: string) => {
    setFormError("");
    const fromSiteId = siteId ?? (siteFilter !== "all" ? siteFilter : sites[0]?.id ?? "");
    setOutForm({
      date: todayIso(),
      siteId: fromSiteId,
      toSiteId: sites.find((x) => x.id !== fromSiteId)?.id ?? "",
      fuelItemId: fuelItemId ?? (itemFilter !== "all" ? itemFilter : fuelItems[0]?.id ?? ""),
      qtyMonds: "",
      source: "consumption",
      note: "",
    });
  };

  const formBalance =
    outForm && outForm.siteId && outForm.fuelItemId
      ? DemoStore.warehouseBalance(outForm.siteId, outForm.fuelItemId)
      : 0;

  const submitOutForm = () => {
    if (!outForm) return;
    const qty = Number(outForm.qtyMonds);
    if (!outForm.date) return setFormError("Choose the date.");
    if (!outForm.siteId) return setFormError("Choose the factory.");
    if (!outForm.fuelItemId) return setFormError("Choose the fuel item.");
    if (!Number.isFinite(qty) || qty <= 0)
      return setFormError("Enter a quantity greater than zero (Monds).");
    if (qty > formBalance) {
      return setFormError(
        `Only ${qty2(formBalance)} Monds of ${itemName(outForm.fuelItemId)} in stock at ${siteName(outForm.siteId)} — stock out of ${qty2(qty)} Monds is more than the stock on hand.`
      );
    }
    if (outForm.source === "transfer") {
      if (!outForm.toSiteId || outForm.toSiteId === outForm.siteId) {
        return setFormError("Choose a receiving factory different from the sending factory.");
      }
      const moved = DemoStore.transferWarehouse({
        date: outForm.date,
        fromSiteId: outForm.siteId,
        toSiteId: outForm.toSiteId,
        fuelItemId: outForm.fuelItemId,
        qtyMonds: qty,
        note: outForm.note.trim(),
        enteredBy: activeUser?.name ?? "Unknown",
      });
      if (!moved) {
        return setFormError(
          `Could not transfer — ${siteName(outForm.siteId)} may not hold ${qty2(qty)} Monds of ${itemName(outForm.fuelItemId)} as of ${dmy(outForm.date)} (balance ${qty2(formBalance)} Monds). Nothing was moved.`
        );
      }
      setOutForm(null);
      setNotice(
        `Transfer recorded — ${qty2(moved.out.qtyMonds)} Monds ${itemName(moved.out.fuelItemId)} from ${siteName(moved.out.siteId)} to ${siteName(moved.in.siteId)}. Balances: ${siteName(moved.out.siteId)} ${qty2(DemoStore.warehouseBalance(moved.out.siteId, moved.out.fuelItemId))} Monds, ${siteName(moved.in.siteId)} ${qty2(DemoStore.warehouseBalance(moved.in.siteId, moved.in.fuelItemId))} Monds.`
      );
      return;
    }
    const saved = DemoStore.addWarehouseOut({
      date: outForm.date,
      siteId: outForm.siteId,
      fuelItemId: outForm.fuelItemId,
      qtyMonds: qty,
      source: outForm.source,
      note: outForm.note.trim(),
      enteredBy: activeUser?.name ?? "Unknown",
    });
    if (!saved) {
      return setFormError(
        `Could not save stock out — stock balance is ${qty2(formBalance)} Monds. Please check the quantity and try again.`
      );
    }
    setOutForm(null);
    setNotice(
      `${SOURCE_LABELS[saved.source]} recorded — ${qty2(saved.qtyMonds)} Monds ${itemName(saved.fuelItemId)} out of ${siteName(saved.siteId)}. New balance ${qty2(DemoStore.warehouseBalance(saved.siteId, saved.fuelItemId))} Monds.`
    );
  };

  const exportStockCsv = () => {
    downloadCsv("warehouse-stock.csv", [
      ["Factory", "Fuel Item", "Received (Monds)", "Stock out (Monds)", "Balance (Monds)"],
      ...stockRows.map((r) => [
        siteName(r.siteId),
        itemName(r.fuelItemId),
        qty3(r.received),
        qty3(r.dispatched),
        qty3(r.balance),
      ]),
    ]);
  };

  const exportMovementsCsv = () => {
    downloadCsv("warehouse-movements.csv", [
      ["Date", "Factory", "Fuel Item", "In/Out", "Quantity (Monds)", "Source", "Ref", "Note", "Entered by", "Balance After (Monds)"],
      ...movementRows.map(({ movement: m, balanceAfter }) => [
        dmy(m.date),
        siteName(m.siteId),
        itemName(m.fuelItemId),
        m.type === "in" ? "In" : "Out",
        qty3(m.qtyMonds),
        SOURCE_LABELS[m.source],
        m.refId ?? "",
        m.note,
        m.enteredBy,
        qty3(balanceAfter),
      ]),
    ]);
  };

  const kpis = [
    { label: "Total Received", value: `${qty2(totals.received)} Monds`, icon: ArrowDownToLine },
    { label: "Total stock out", value: `${qty2(totals.dispatched)} Monds`, icon: ArrowUpFromLine },
    { label: "Stock Balance", value: `${qty2(totals.balance)} Monds`, icon: Scale },
    { label: "Site × Item Lines", value: String(totals.combos), icon: Boxes },
    { label: `Low Stock (< ${LOW_STOCK_MONDS} Monds)`, value: String(totals.low), icon: AlertTriangle },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2">
            <Warehouse className="w-6 h-6 text-[#FF6600]" /> Warehouse
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Fuel stock at every factory — approved loads in, stock out (boiler use) out, balance in
            Monds.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => openOutForm()}
            className="inline-flex items-center gap-1.5 px-4 min-h-[44px] text-sm font-bold text-white bg-[#FF6600] hover:bg-[#E65C00] rounded-xl transition-colors"
          >
            <ArrowUpFromLine className="w-4 h-4" /> Stock out (boiler use)
          </button>
          <button
            onClick={exportStockCsv}
            className="inline-flex items-center gap-1.5 px-4 min-h-[44px] text-sm font-bold text-gray-700 bg-white hover:bg-orange-50 hover:text-[#FF6600] border border-gray-200 rounded-xl transition-colors"
          >
            <Download className="w-4 h-4" /> Stock CSV
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 min-h-[44px] text-sm font-bold text-gray-700 bg-white hover:bg-orange-50 hover:text-[#FF6600] border border-gray-200 rounded-xl transition-colors"
          >
            <Printer className="w-4 h-4" /> Print / PDF
          </button>
        </div>
      </div>

      {notice && (
        <div className="no-print flex items-center gap-2 px-4 py-3 text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
          <button
            onClick={() => setNotice("")}
            className="ml-auto w-11 h-11 -my-2 -mr-2 flex items-center justify-center rounded-full text-emerald-600 hover:text-emerald-800 hover:bg-emerald-100"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI tiles */}
      <div className="no-print grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        {kpis.map(({ label, value, icon: Icon }) => (
          <div key={label} className="bg-white rounded-2xl border border-gray-200 card-shadow p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
              <Icon className="w-4 h-4 text-[#FF6600]" /> {label}
            </p>
            <p className="text-xl font-black text-gray-900 font-mono tracking-tight mt-1.5">{value}</p>
          </div>
        ))}
      </div>

      <p className="no-print text-[11px] text-gray-500 -mt-2">
        {kpiFiltered
          ? "KPI totals above cover the shown stock lines only (site / item / search filters), matching the stock table footer."
          : "KPI totals above cover all stock lines."}{" "}
        The Movement filter below applies to the Stock Movements table only.
      </p>

      {/* Filters */}
      <div className="no-print bg-white rounded-2xl border border-gray-200 card-shadow p-4 flex flex-wrap items-end gap-3">
        <div>
          <label className={labelCls} htmlFor="wh-site">Factory</label>
          <select id="wh-site" value={siteFilter} onChange={(e) => setSiteFilter(e.target.value)} className={filterCls}>
            <option value="all">All factories</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.city})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="wh-item">Fuel Item</label>
          <select id="wh-item" value={itemFilter} onChange={(e) => setItemFilter(e.target.value)} className={filterCls}>
            <option value="all">All items</option>
            {fuelItems.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="wh-type">Movement</label>
          <select
            id="wh-type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as "all" | "in" | "out")}
            className={filterCls}
          >
            <option value="all">In + Out</option>
            <option value="in">Stock In only</option>
            <option value="out">Stock out only</option>
          </select>
        </div>
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search warehouse stock and movements"
            placeholder="Search site, item, note, entered by…"
            className="w-full pl-9 pr-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#FF6600] min-h-[44px]"
          />
        </div>
      </div>

      {/* Stock table */}
      <div className="print-area bg-white rounded-2xl border border-gray-200 card-shadow overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="text-base font-black text-gray-900 flex items-center gap-2">
            <Factory className="w-5 h-5 text-[#FF6600]" /> Stock by Site × Fuel Item
          </h2>
          <span className="text-xs text-gray-500">
            {stockRows.length} line{stockRows.length === 1 ? "" : "s"} · balances in Monds
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[760px]">
            <thead className="sticky top-0 bg-gray-50">
              <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500">
                <th scope="col" className="py-3 px-4 font-bold">Factory</th>
                <th scope="col" className="py-3 px-4 font-bold">Fuel Item</th>
                <th scope="col" className="py-3 px-4 font-bold text-right">Received</th>
                <th scope="col" className="py-3 px-4 font-bold text-right">Stock out</th>
                <th scope="col" className="py-3 px-4 font-bold text-right">Balance</th>
                <th scope="col" className="py-3 px-4 font-bold w-[180px]">Stock Level</th>
                <th scope="col" className="py-3 px-4 font-bold text-right no-print">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {stockRows.map((row, idx) => {
                const low = row.balance < LOW_STOCK_MONDS;
                const empty = row.balance <= 0;
                const pct = row.received > 0 ? Math.max(0, Math.min(100, (row.balance / row.received) * 100)) : 0;
                return (
                  <tr
                    key={`${row.siteId}-${row.fuelItemId}`}
                    className={empty ? "bg-red-50" : low ? "bg-amber-50" : idx % 2 === 1 ? "bg-gray-50/60" : ""}
                  >
                    <td className="py-3 px-4 font-bold text-gray-900">{siteName(row.siteId)}</td>
                    <td className="py-3 px-4 text-gray-700">{itemName(row.fuelItemId)}</td>
                    <td className="py-3 px-4 text-right font-mono text-gray-700">{qty2(row.received)}</td>
                    <td className="py-3 px-4 text-right font-mono text-gray-700">{qty2(row.dispatched)}</td>
                    <td className="py-3 px-4 text-right font-mono font-black text-gray-900">
                      {qty2(row.balance)}
                      {(low || empty) && (
                        <span
                          className={`ml-2 inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide rounded-full ${
                            empty ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          <AlertTriangle className="w-3 h-3" /> {empty ? "Empty" : "Low"}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${empty ? "bg-red-500" : low ? "bg-amber-500" : "bg-[#FF6600]"}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-gray-400 font-mono">{pct.toFixed(0)}% of received</span>
                    </td>
                    <td className="py-3 px-4 text-right no-print">
                      <button
                        onClick={() => openOutForm(row.siteId, row.fuelItemId)}
                        disabled={empty}
                        className="px-3 min-h-[44px] text-xs font-bold text-gray-700 bg-white hover:bg-orange-50 hover:text-[#FF6600] border border-gray-200 rounded-lg transition-colors disabled:opacity-40"
                      >
                        Stock out
                      </button>
                    </td>
                  </tr>
                );
              })}
              {stockRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-gray-500">
                    No stock lines match these filters. Approved fuel loads appear here as stock-in.
                  </td>
                </tr>
              )}
            </tbody>
            {stockRows.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-gray-900 bg-gray-50 font-black text-gray-900">
                  <td className="py-3 px-4" colSpan={2}>
                    Total (shown lines)
                  </td>
                  <td className="py-3 px-4 text-right font-mono">
                    {qty2(stockRows.reduce((s, r) => s + r.received, 0))}
                  </td>
                  <td className="py-3 px-4 text-right font-mono">
                    {qty2(stockRows.reduce((s, r) => s + r.dispatched, 0))}
                  </td>
                  <td className="py-3 px-4 text-right font-mono">
                    {qty2(stockRows.reduce((s, r) => s + r.balance, 0))}
                  </td>
                  <td className="py-3 px-4" colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Movements ledger */}
      <div className="print-area bg-white rounded-2xl border border-gray-200 card-shadow overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-gray-100">
          <h2 className="text-base font-black text-gray-900 flex items-center gap-2">
            <Boxes className="w-5 h-5 text-[#FF6600]" /> Stock Movements
          </h2>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500">
              {movementRows.length} movement{movementRows.length === 1 ? "" : "s"} · running balance per
              site × item
            </span>
            <button
              onClick={exportMovementsCsv}
              className="no-print inline-flex items-center gap-1.5 px-3 min-h-[44px] text-xs font-bold text-gray-700 bg-white hover:bg-orange-50 hover:text-[#FF6600] border border-gray-200 rounded-lg transition-colors"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
          </div>
        </div>
        <div className="overflow-x-auto max-h-[640px] overflow-y-auto">
          <table className="w-full text-left text-xs min-w-[980px]">
            <thead className="sticky top-0 bg-gray-50 z-10">
              <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500">
                <th scope="col" className="py-3 px-4 font-bold whitespace-nowrap">Date</th>
                <th scope="col" className="py-3 px-4 font-bold">Factory</th>
                <th scope="col" className="py-3 px-4 font-bold">Fuel Item</th>
                <th scope="col" className="py-3 px-4 font-bold text-center">In / Out</th>
                <th scope="col" className="py-3 px-4 font-bold text-right">Quantity (Monds)</th>
                <th scope="col" className="py-3 px-4 font-bold">Source</th>
                <th scope="col" className="py-3 px-4 font-bold">Ref</th>
                <th scope="col" className="py-3 px-4 font-bold">Note</th>
                <th scope="col" className="py-3 px-4 font-bold">Entered By</th>
                <th scope="col" className="py-3 px-4 font-bold text-right whitespace-nowrap">Balance After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {movementRows.map(({ movement: m, balanceAfter }, idx) => (
                <tr key={m.id} className={idx % 2 === 1 ? "bg-gray-50/60" : ""}>
                  <td className="py-2.5 px-4 whitespace-nowrap font-mono text-gray-700">{dmy(m.date)}</td>
                  <td className="py-2.5 px-4 font-semibold text-gray-900">{siteName(m.siteId)}</td>
                  <td className="py-2.5 px-4 text-gray-700">{itemName(m.fuelItemId)}</td>
                  <td className="py-2.5 px-4 text-center">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide rounded-full ${
                        m.type === "in" ? "bg-emerald-50 text-emerald-700" : "bg-[#FFF4ED] text-[#E65C00]"
                      }`}
                    >
                      {m.type === "in" ? (
                        <ArrowDownToLine className="w-3 h-3" />
                      ) : (
                        <ArrowUpFromLine className="w-3 h-3" />
                      )}
                      {m.type}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-bold text-gray-900">
                    {m.type === "in" ? "+" : "−"}
                    {qty2(m.qtyMonds)}
                  </td>
                  <td className="py-2.5 px-4 text-gray-700">{SOURCE_LABELS[m.source]}</td>
                  <td className="py-2.5 px-4 font-mono text-gray-500">{m.refId ?? "—"}</td>
                  <td className="py-2.5 px-4 text-gray-500 max-w-[220px] truncate" title={m.note}>
                    {m.note || "—"}
                  </td>
                  <td className="py-2.5 px-4 text-gray-700">{m.enteredBy}</td>
                  <td className="py-2.5 px-4 text-right font-mono font-bold text-gray-900">
                    {qty2(balanceAfter)}
                  </td>
                </tr>
              ))}
              {movementRows.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-sm text-gray-500">
                    No movements match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="no-print text-xs text-gray-500">
        Stock-in is created automatically when a fuel load is approved in{" "}
        <Link href="/approvals" className="font-bold text-[#FF6600] hover:underline">
          Approvals
        </Link>
        . Foremen record stock out from the Field App; stock out here is for office corrections
        and factory-to-factory transfers (the receiving factory is credited in the same entry).
      </p>

      {/* Dispatch-out modal */}
      {outForm && (
        <Modal
          label="Stock out (boiler use)"
          onClose={() => setOutForm(null)}
          onSubmit={submitOutForm}
          backdropClassName="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3"
          panelClassName="w-full max-w-md bg-white rounded-2xl shadow-overlay max-h-[92vh] overflow-y-auto"
        >
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <div>
                <h3 className="text-base font-black text-gray-900">Stock out (boiler use)</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Available balance:{" "}
                  <span className="font-mono font-bold text-gray-900">{qty2(formBalance)} Monds</span>{" "}
                  of {itemName(outForm.fuelItemId)} at {siteName(outForm.siteId)}.
                </p>
              </div>
              <button
                onClick={() => setOutForm(null)}
                className="w-11 h-11 -my-2 -mr-2 flex items-center justify-center text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-100"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls} htmlFor="out-date">Date *</label>
                  <input
                    id="out-date"
                    type="date"
                    value={outForm.date}
                    onChange={(e) => setOutForm({ ...outForm, date: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="out-source">Type *</label>
                  <select
                    id="out-source"
                    value={outForm.source}
                    onChange={(e) => setOutForm({ ...outForm, source: e.target.value as OutSource })}
                    className={inputCls}
                  >
                    <option value="consumption">Stock out — consumption (boiler burn)</option>
                    <option value="transfer">Transfer to another site</option>
                    <option value="adjustment">Adjustment</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls} htmlFor="out-site">Site *</label>
                <select
                  id="out-site"
                  value={outForm.siteId}
                  onChange={(e) =>
                    setOutForm({
                      ...outForm,
                      siteId: e.target.value,
                      toSiteId:
                        outForm.toSiteId === e.target.value
                          ? sites.find((x) => x.id !== e.target.value)?.id ?? ""
                          : outForm.toSiteId,
                    })
                  }
                  className={inputCls}
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.city})
                    </option>
                  ))}
                </select>
              </div>
              {outForm.source === "transfer" && (
                <div>
                  <label className={labelCls} htmlFor="out-to-site">Destination Site *</label>
                  <select
                    id="out-to-site"
                    value={outForm.toSiteId}
                    onChange={(e) => setOutForm({ ...outForm, toSiteId: e.target.value })}
                    className={inputCls}
                  >
                    <option value="">Select destination…</option>
                    {sites
                      .filter((x) => x.id !== outForm.siteId)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name} ({x.city}) — balance {qty2(DemoStore.warehouseBalance(x.id, outForm.fuelItemId))} Monds
                        </option>
                      ))}
                  </select>
                </div>
              )}
              <div>
                <label className={labelCls} htmlFor="out-item">Fuel Item *</label>
                <select
                  id="out-item"
                  value={outForm.fuelItemId}
                  onChange={(e) => setOutForm({ ...outForm, fuelItemId: e.target.value })}
                  className={inputCls}
                >
                  {fuelItems.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} — balance {qty2(DemoStore.warehouseBalance(outForm.siteId, f.id))} Monds
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="out-qty">Quantity (Monds) *</label>
                <input
                  id="out-qty"
                  aria-invalid={!!formError}
                  aria-describedby={formError ? "warehouse-form-error" : undefined}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.001"
                  value={outForm.qtyMonds}
                  onChange={(e) => setOutForm({ ...outForm, qtyMonds: e.target.value })}
                  placeholder={`Max ${qty2(formBalance)}`}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="out-note">Note</label>
                <input
                  id="out-note"
                  value={outForm.note}
                  onChange={(e) => setOutForm({ ...outForm, note: e.target.value })}
                  placeholder="e.g. Boiler 1 daily burn"
                  className={inputCls}
                />
              </div>
              {formError && (
                <p id="warehouse-form-error" role="alert" className="px-3 py-2.5 text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl">
                  {formError}
                </p>
              )}
            </div>
            <div className="flex gap-2 px-5 py-4 border-t border-gray-100">
              <button
                onClick={() => setOutForm(null)}
                className="flex-1 min-h-[44px] text-sm font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={submitOutForm}
                className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] text-sm font-bold text-white bg-[#FF6600] hover:bg-[#E65C00] rounded-xl transition-colors"
              >
                <Plus className="w-4 h-4" /> {outForm.source === "transfer" ? "Record Transfer" : "Record stock out"}
              </button>
            </div>
        </Modal>
      )}
    </div>
  );
}
