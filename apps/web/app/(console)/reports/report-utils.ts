export interface ItemAgg { itemId: string; loads: number; qty: number; value: number }
export interface SubAgg { id: string; items: ItemAgg[]; loads: number; qty: number; value: number }
export interface GroupAgg { id: string; subs: SubAgg[]; loads: number; qty: number; value: number }
export interface Cell { loads: number; qty: number; value: number }
export interface StockRow {
  siteId: string;
  itemId: string;
  opening: number;
  received: number;
  dispatched: number;
  balance: number;
  moves: WarehouseMovement[];
}
/**
 * Shared helpers for the Reports module (client-model rework, 2026-12-19).
 *
 * Everything here is pure: formatting, date-range maths, CSV export and the
 * amount derivation for approved fuel / steam entries. Report totals are
 * always computed from the DemoStore getters in page.tsx — never hardcoded —
 * so every subtotal and grand total foots back to the source records.
 */
import type {
  Expense,
  ExpenseCategory,
  FuelEntry,
  FuelItem,
  MoneyAccount,
  Payment,
  Site,
  SteamEntry,
  Vendor,
  WarehouseMovement,
} from "../../demo-store";

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** "Rs. 1,234,567" — whole rupees, Pakistani digit grouping. */
export function fmtRs(n: number): string {
  const rounded = Math.round(n);
  const sign = rounded < 0 ? "- " : "";
  return `${sign}Rs. ${Math.abs(rounded).toLocaleString("en-PK")}`;
}

/** Monds are always shown to 3 decimal places in reports (client format). */
export function fmtMonds(n: number): string {
  return n.toLocaleString("en-PK", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
}

export function fmtNum(n: number, maxDp = 2): string {
  return n.toLocaleString("en-PK", { maximumFractionDigits: maxDp });
}

export function fmtTons(n: number): string {
  return `${fmtNum(n, 2)} t`;
}

export function fmtPct(part: number, whole: number): string {
  if (whole <= 0) return "—";
  return `${((part / whole) * 100).toFixed(1)}%`;
}

/**
 * Ledger-style balance text. `positiveType` is the normal side for the party
 * (vendors are CR — we owe them; clients are DB — they owe us). A negative
 * value flips to the other side, exactly like the ledgers.
 */
export function balanceText(value: number, positiveType: "CR" | "DB"): string {
  const other = positiveType === "CR" ? "DB" : "CR";
  if (Math.round(value) === 0) return "Rs. 0";
  return value > 0 ? `${fmtRs(value)} ${positiveType}` : `${fmtRs(-value)} ${other}`;
}

/* ------------------------------------------------------------------ */
/* Dates (all stored dates are YYYY-MM-DD; display is dd/mm/yyyy)      */
/* ------------------------------------------------------------------ */

export function dateKey(iso: string): string {
  return iso.slice(0, 10);
}

export function fmtDate(iso: string): string {
  const k = dateKey(iso);
  const parts = k.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** "12 Dec" — for chart axis labels. */
export function fmtDateShort(iso: string): string {
  const parts = dateKey(iso).split("-");
  const month = MONTHS[Number(parts[1]) - 1] ?? "";
  return `${Number(parts[2])} ${month}`;
}

export function isoOf(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export type PresetKey = "this-month" | "last-month" | "last-30" | "all" | "custom";

export const PRESETS: Array<{ key: Exclude<PresetKey, "custom">; label: string }> = [
  { key: "this-month", label: "This Month" },
  { key: "last-month", label: "Last Month" },
  { key: "last-30", label: "Last 30 Days" },
  { key: "all", label: "All" },
];

/** Inclusive from/to (YYYY-MM-DD) for a preset; empty string = unbounded. */
export function presetRange(
  preset: Exclude<PresetKey, "custom">,
  today: Date = new Date()
): { from: string; to: string } {
  const y = today.getFullYear();
  const m = today.getMonth();
  switch (preset) {
    case "this-month":
      return { from: isoOf(new Date(y, m, 1)), to: isoOf(new Date(y, m + 1, 0)) };
    case "last-month":
      return { from: isoOf(new Date(y, m - 1, 1)), to: isoOf(new Date(y, m, 0)) };
    case "last-30": {
      const start = new Date(y, m, today.getDate() - 29);
      return { from: isoOf(start), to: isoOf(today) };
    }
    case "all":
      return { from: "", to: "" };
  }
}

export function rangeLabel(from: string, to: string, preset: PresetKey): string {
  if (preset !== "custom") {
    const found = PRESETS.find((p) => p.key === preset);
    if (preset === "all") return "All time";
    if (found) return `${found.label} (${fmtDate(from)} – ${fmtDate(to)})`;
  }
  if (from && to) return `${fmtDate(from)} – ${fmtDate(to)}`;
  if (from) return `From ${fmtDate(from)}`;
  if (to) return `Up to ${fmtDate(to)}`;
  return "All time";
}

/** Inclusive range test on the YYYY-MM-DD part; empty bound = unbounded. */
export function inRange(iso: string, from: string, to: string): boolean {
  const k = dateKey(iso);
  if (from && k < from) return false;
  if (to && k > to) return false;
  return true;
}

/** Strictly before the range start — used for opening brought-forward. */
export function beforeRange(iso: string, from: string): boolean {
  if (!from) return false;
  return dateKey(iso) < from;
}

/** Inclusive day count of a bounded range, or null when unbounded/invalid. */
export function rangeDays(from: string, to: string): number | null {
  if (!from || !to) return null;
  const a = new Date(`${from}T00:00:00`).getTime();
  const b = new Date(`${to}T00:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return null;
  return Math.round((b - a) / 86400000) + 1;
}

/** Every YYYY-MM-DD from `from` to `to` inclusive, capped for safety. */
export function eachDay(from: string, to: string, cap = 92): string[] {
  const days: string[] = [];
  if (!from || !to) return days;
  const cursor = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(end.getTime())) return days;
  while (cursor.getTime() <= end.getTime() && days.length < cap) {
    days.push(isoOf(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

/* ------------------------------------------------------------------ */
/* Aggregation                                                         */
/* ------------------------------------------------------------------ */

export function sumBy<T>(items: T[], val: (item: T) => number): number {
  return items.reduce((acc, item) => acc + val(item), 0);
}

/** Approved fuel load value; falls back to qty × rate if amount is unset. */
export function fuelAmount(e: FuelEntry): number {
  if (e.amount !== null) return e.amount;
  if (e.ratePerMond !== null) return round2(e.qtyMonds * e.ratePerMond);
  return 0;
}

/** Approved steam value; falls back to tons × rate if amount is unset. */
export function steamAmount(e: SteamEntry): number {
  if (e.amount !== null) return e.amount;
  if (e.ratePerTon !== null) return round2(e.tons * e.ratePerTon);
  return 0;
}

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "Diesel",
  "Fuel",
  "Food",
  "Purchase",
  "Salary",
  "Entertainment",
  "Misc",
];

/* ------------------------------------------------------------------ */
/* CSV                                                                 */
/* ------------------------------------------------------------------ */

export type CsvCell = string | number;

function csvEscape(v: CsvCell): string {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Download rows as CSV. Numeric cells stay numeric so the file sums cleanly
 * in Excel; a BOM keeps Excel reading UTF-8 correctly.
 */
export function downloadCsv(filename: string, rows: CsvCell[][]): void {
  const text = rows.map((r) => r.map(csvEscape).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/* ------------------------------------------------------------------ */
/* Report context + shared derivations                                 */
/*                                                                     */
/* The *Data functions below (one per report) hold all aggregation,    */
/* CSV-row building and balance derivation; page.tsx keeps only JSX.   */
/* Balances are opening brought-forward (opening balance + postings    */
/* before the range) plus in-range movement, so every report foots     */
/* for any range and matches the ledgers exactly on "All".             */
/* ------------------------------------------------------------------ */

export const EMPTY = "No approved records in this period yet. Try a wider date range.";

export interface ReportContext {
  sites: Site[];
  vendors: Vendor[];
  fuelItems: FuelItem[];
  accounts: MoneyAccount[];
  /** Approved entries inside the selected range, date-sorted. */
  fuel: FuelEntry[];
  steam: SteamEntry[];
  expenses: Expense[];
  payments: Payment[];
  movements: WarehouseMovement[];
  /** All approved entries (any date) — for opening brought-forward. */
  approvedFuel: FuelEntry[];
  approvedSteam: SteamEntry[];
  approvedExpenses: Expense[];
  allPayments: Payment[];
  allMovements: WarehouseMovement[];
  from: string;
  to: string;
  periodText: string;
}

/** Money direction: receipts/other-in come in, payments/other-out go out. */
export function isMoneyIn(p: Payment): boolean {
  return p.kind === "client_receipt" || p.kind === "other_in";
}

export function vendorPaymentsOf(list: Payment[], vendorId: string): Payment[] {
  return list.filter((p) => p.kind === "vendor_payment" && p.partyId === vendorId);
}

export function clientReceiptsOf(list: Payment[], siteId: string): Payment[] {
  return list.filter((p) => p.kind === "client_receipt" && p.partyId === siteId);
}

/** Average rate text, e.g. Rs. per Mond / per ton; "—" when qty is zero. */
export function avgRate(qty: number, value: number): string {
  return qty > 0 ? fmtRs(value / qty) : "—";
}

/**
 * Opening brought-forward for a vendor at the range start: opening balance
 * (CR) + approved purchases before the range − payments before the range.
 */
export function vendorOpeningBFOf(ctx: ReportContext, vendorId: string): number {
  const opening = ctx.vendors.find((v) => v.id === vendorId)?.openingBalance ?? 0;
  const boughtBefore = sumBy(
    ctx.approvedFuel.filter((e) => e.vendorId === vendorId && beforeRange(e.date, ctx.from)),
    fuelAmount
  );
  const paidBefore = sumBy(
    vendorPaymentsOf(ctx.allPayments, vendorId).filter((p) => beforeRange(p.date, ctx.from)),
    (p) => p.amount
  );
  return opening + boughtBefore - paidBefore;
}

/** Same idea for a factory client (DB): opening + steam sold − receipts. */
export function clientOpeningBFOf(ctx: ReportContext, siteId: string): number {
  const opening = ctx.sites.find((s) => s.id === siteId)?.openingBalance ?? 0;
  const soldBefore = sumBy(
    ctx.approvedSteam.filter((e) => e.siteId === siteId && beforeRange(e.date, ctx.from)),
    steamAmount
  );
  const receivedBefore = sumBy(
    clientReceiptsOf(ctx.allPayments, siteId).filter((p) => beforeRange(p.date, ctx.from)),
    (p) => p.amount
  );
  return opening + soldBefore - receivedBefore;
}

/** Destructured locals shared by every *Data function. */
function ctxLocals(ctx: ReportContext) {
  const siteById = new Map(ctx.sites.map((s) => [s.id, s]));
  const vendorById = new Map(ctx.vendors.map((v) => [v.id, v]));
  const itemById = new Map(ctx.fuelItems.map((i) => [i.id, i]));
  const accountById = new Map(ctx.accounts.map((a) => [a.id, a]));
  return {
    ...ctx,
    siteById,
    vendorById,
    itemById,
    accountById,
    siteName: (id: string): string => siteById.get(id)?.name ?? "Unknown factory",
    vendorName: (id: string): string => vendorById.get(id)?.name ?? "Unknown vendor",
    itemName: (id: string): string => itemById.get(id)?.name ?? "Unknown item",
    accountName: (id: string): string => accountById.get(id)?.name ?? "Unknown account",
    vendorOpeningBF: (vendorId: string): number => vendorOpeningBFOf(ctx, vendorId),
    clientOpeningBF: (siteId: string): number => clientOpeningBFOf(ctx, siteId),
  };
}

export function rawData(ctx: ReportContext, rawMode: "vendor" | "factory", rawParty: string) {
  const {
    sites, vendors, fuel, siteById, vendorById, siteName, vendorName, itemName,
  } = ctxLocals(ctx);

    const vendorWise = rawMode === "vendor";
    const outerLabel = vendorWise ? "Vendor" : "Factory";
    const subLabel = vendorWise ? "Factory" : "Vendor";
    const outerOf = (e: FuelEntry): string => (vendorWise ? e.vendorId : e.siteId);
    const subOf = (e: FuelEntry): string => (vendorWise ? e.siteId : e.vendorId);
    const outerName = (id: string): string => (vendorWise ? vendorName(id) : siteName(id));
    const subName = (id: string): string => (vendorWise ? siteName(id) : vendorName(id));
    const outerCode = (id: string): string =>
      vendorWise ? (vendorById.get(id)?.code ?? "") : (siteById.get(id)?.code ?? "");

    const scoped = rawParty === "all" ? fuel : fuel.filter((e) => outerOf(e) === rawParty);


    const groupMap = new Map<string, Map<string, Map<string, ItemAgg>>>();
    for (const e of scoped) {
      const o = outerOf(e);
      const s = subOf(e);
      if (!groupMap.has(o)) groupMap.set(o, new Map());
      const subMap = groupMap.get(o) as Map<string, Map<string, ItemAgg>>;
      if (!subMap.has(s)) subMap.set(s, new Map());
      const itemMap = subMap.get(s) as Map<string, ItemAgg>;
      const cur = itemMap.get(e.fuelItemId) ?? { itemId: e.fuelItemId, loads: 0, qty: 0, value: 0 };
      cur.loads += 1;
      cur.qty += e.qtyMonds;
      cur.value += fuelAmount(e);
      itemMap.set(e.fuelItemId, cur);
    }

    const groups: GroupAgg[] = Array.from(groupMap.entries())
      .map(([id, subMap]) => {
        const subs: SubAgg[] = Array.from(subMap.entries())
          .map(([subId, itemMap]) => {
            const items = Array.from(itemMap.values()).sort((a, b) =>
              itemName(a.itemId).localeCompare(itemName(b.itemId))
            );
            return {
              id: subId,
              items,
              loads: sumBy(items, (i) => i.loads),
              qty: sumBy(items, (i) => i.qty),
              value: sumBy(items, (i) => i.value),
            };
          })
          .sort((a, b) => subName(a.id).localeCompare(subName(b.id)));
        return {
          id,
          subs,
          loads: sumBy(subs, (s) => s.loads),
          qty: sumBy(subs, (s) => s.qty),
          value: sumBy(subs, (s) => s.value),
        };
      })
      .sort((a, b) => outerName(a.id).localeCompare(outerName(b.id)));

    const totalLoads = sumBy(groups, (g) => g.loads);
    const totalQty = sumBy(groups, (g) => g.qty);
    const totalValue = sumBy(groups, (g) => g.value);
    const topGroup = [...groups].sort((a, b) => b.value - a.value)[0];

    const itemTotals = new Map<string, { qty: number; value: number }>();
    for (const e of scoped) {
      const cur = itemTotals.get(e.fuelItemId) ?? { qty: 0, value: 0 };
      cur.qty += e.qtyMonds;
      cur.value += fuelAmount(e);
      itemTotals.set(e.fuelItemId, cur);
    }

    const r3 = (n: number): number => Math.round(n * 1000) / 1000;
    const csvRows: CsvCell[][] = [
      [outerLabel, subLabel, "Item", "Loads", "Qty (Monds)", "Avg Rate (Rs/Mond)", "Value (Rs.)"],
    ];
    for (const g of groups) {
      for (const s of g.subs) {
        for (const i of s.items) {
          csvRows.push([
            outerName(g.id), subName(s.id), itemName(i.itemId), i.loads,
            r3(i.qty), i.qty > 0 ? round2(i.value / i.qty) : 0, round2(i.value),
          ]);
        }
        csvRows.push([
          outerName(g.id), subName(s.id), `Subtotal — ${subName(s.id)}`, s.loads,
          r3(s.qty), s.qty > 0 ? round2(s.value / s.qty) : 0, round2(s.value),
        ]);
      }
      csvRows.push([
        outerName(g.id), "", `TOTAL — ${outerName(g.id)}`, g.loads,
        r3(g.qty), g.qty > 0 ? round2(g.value / g.qty) : 0, round2(g.value),
      ]);
    }
    csvRows.push([
      "GRAND TOTAL", "", "", totalLoads, r3(totalQty),
      totalQty > 0 ? round2(totalValue / totalQty) : 0, round2(totalValue),
    ]);

    const partyOptions = [
      { value: "all", label: vendorWise ? "All vendors" : "All factories" },
      ...(vendorWise
        ? vendors.map((v) => ({ value: v.id, label: `${v.name} (${v.code})` }))
        : sites.map((s) => ({ value: s.id, label: `${s.name} (${s.code})` }))),
    ];

  return { vendorWise, outerLabel, subLabel, outerName, subName, outerCode, scoped, groups, totalLoads, totalQty, totalValue, topGroup, itemTotals, csvRows, partyOptions };
}


export function vendorData(ctx: ReportContext) {
  const {
    vendors, fuel, payments, siteName, vendorName, itemName, vendorOpeningBF,
  } = ctxLocals(ctx);

    const rows = vendors
      .map((v) => {
        const loads = fuel.filter((e) => e.vendorId === v.id);
        const pays = vendorPaymentsOf(payments, v.id);
        const qty = sumBy(loads, (e) => e.qtyMonds);
        const value = sumBy(loads, fuelAmount);
        const paid = sumBy(pays, (p) => p.amount);
        const opening = vendorOpeningBF(v.id);
        return {
          vendor: v, loads, pays, qty, value, paid, opening,
          balance: opening + value - paid,
        };
      })
      .sort((a, b) => b.balance - a.balance);

    const totalQty = sumBy(rows, (r) => r.qty);
    const totalValue = sumBy(rows, (r) => r.value);
    const totalPaid = sumBy(rows, (r) => r.paid);
    const totalOpening = sumBy(rows, (r) => r.opening);
    const totalBalance = sumBy(rows, (r) => r.balance);
    const totalLoads = sumBy(rows, (r) => r.loads.length);
    const top = rows[0];

    const csvRows: CsvCell[][] = [
      ["Code", "Vendor", "Loads", "Qty (Monds)", "Purchases Value (Rs.)", "Payments (Rs.)", "Opening B/F (Rs.)", "Balance (Rs.)", "Balance Type"],
      ...rows.map((r) => [
        r.vendor.code, r.vendor.name, r.loads.length,
        Math.round(r.qty * 1000) / 1000, round2(r.value), round2(r.paid),
        round2(r.opening), round2(Math.abs(r.balance)), r.balance >= 0 ? "CR" : "DB",
      ]),
      ["", "TOTAL", totalLoads, Math.round(totalQty * 1000) / 1000, round2(totalValue), round2(totalPaid), round2(totalOpening), round2(Math.abs(totalBalance)), totalBalance >= 0 ? "CR" : "DB"],
      [],
      ["Load detail"],
      ["Date", "Entry No", "Vendor", "Factory", "Item", "Vehicle No", "Voucher", "Qty (Monds)", "Rate / Mond (Rs.)", "Value (Rs.)"],
      ...fuel.map((e) => [
        fmtDate(e.date), e.entryNo, vendorName(e.vendorId), siteName(e.siteId),
        itemName(e.fuelItemId), e.vehicleNo, e.voucherNo ?? "",
        Math.round(e.qtyMonds * 1000) / 1000,
        e.ratePerMond !== null ? round2(e.ratePerMond) : "",
        round2(fuelAmount(e)),
      ]),
    ];

  return { rows, totalQty, totalValue, totalPaid, totalOpening, totalBalance, totalLoads, top, csvRows };
}


export function factoryData(ctx: ReportContext) {
  const {
    sites, fuel, steam, expenses, payments, itemName, clientOpeningBF,
  } = ctxLocals(ctx);

    const rows = sites.map((s) => {
      const loads = fuel.filter((e) => e.siteId === s.id);
      const steamRows = steam.filter((e) => e.siteId === s.id);
      const expRows = expenses.filter((e) => e.siteId === s.id);
      const receipts = clientReceiptsOf(payments, s.id);
      const fuelQty = sumBy(loads, (e) => e.qtyMonds);
      const fuelValue = sumBy(loads, fuelAmount);
      const steamTons = sumBy(steamRows, (e) => e.tons);
      const steamValue = sumBy(steamRows, steamAmount);
      const expenseTotal = sumBy(expRows, (e) => e.amount);
      const receiptTotal = sumBy(receipts, (p) => p.amount);
      const opening = clientOpeningBF(s.id);

      const byItemMap = new Map<string, { loads: number; qty: number; value: number }>();
      for (const e of loads) {
        const cur = byItemMap.get(e.fuelItemId) ?? { loads: 0, qty: 0, value: 0 };
        cur.loads += 1;
        cur.qty += e.qtyMonds;
        cur.value += fuelAmount(e);
        byItemMap.set(e.fuelItemId, cur);
      }
      const byShiftMap = new Map<string, { entries: number; tons: number; value: number }>();
      for (const e of steamRows) {
        const cur = byShiftMap.get(e.shift) ?? { entries: 0, tons: 0, value: 0 };
        cur.entries += 1;
        cur.tons += e.tons;
        cur.value += steamAmount(e);
        byShiftMap.set(e.shift, cur);
      }
      const byCatMap = new Map<string, { count: number; total: number }>();
      for (const e of expRows) {
        const cur = byCatMap.get(e.category) ?? { count: 0, total: 0 };
        cur.count += 1;
        cur.total += e.amount;
        byCatMap.set(e.category, cur);
      }

      return {
        site: s, loads, steamRows, expRows, receipts,
        fuelQty, fuelValue, steamTons, steamValue,
        expenseTotal, receiptTotal, opening,
        balance: opening + steamValue - receiptTotal,
        byItem: Array.from(byItemMap.entries())
          .map(([itemId, v]) => ({ itemId, ...v }))
          .sort((a, b) => itemName(a.itemId).localeCompare(itemName(b.itemId))),
        byShift: (["Morning", "Evening", "Night"] as const)
          .filter((sh) => byShiftMap.has(sh))
          .map((sh) => ({ shift: sh, ...(byShiftMap.get(sh) as { entries: number; tons: number; value: number }) })),
        byCat: Array.from(byCatMap.entries())
          .map(([category, v]) => ({ category, ...v }))
          .sort((a, b) => b.total - a.total),
      };
    });

    const totalFuelQty = sumBy(rows, (r) => r.fuelQty);
    const totalFuelValue = sumBy(rows, (r) => r.fuelValue);
    const totalSteamTons = sumBy(rows, (r) => r.steamTons);
    const totalSteamValue = sumBy(rows, (r) => r.steamValue);
    const totalExpenses = sumBy(rows, (r) => r.expenseTotal);
    const totalReceipts = sumBy(rows, (r) => r.receiptTotal);
    const totalOpening = sumBy(rows, (r) => r.opening);
    const totalBalance = sumBy(rows, (r) => r.balance);
    const topSteam = [...rows].sort((a, b) => b.steamValue - a.steamValue)[0];

    const csvRows: CsvCell[][] = [
      ["Code", "Factory", "City", "Fuel Qty (Monds)", "Fuel Value (Rs.)", "Steam (Tons)", "Steam Value (Rs.)", "Expenses (Rs.)", "Receipts (Rs.)", "Opening B/F (Rs.)", "Client Balance (Rs.)", "Balance Type"],
      ...rows.map((r) => [
        r.site.code, r.site.name, r.site.city,
        Math.round(r.fuelQty * 1000) / 1000, round2(r.fuelValue),
        round2(r.steamTons), round2(r.steamValue), round2(r.expenseTotal),
        round2(r.receiptTotal), round2(r.opening),
        round2(Math.abs(r.balance)), r.balance >= 0 ? "DB" : "CR",
      ]),
      ["", "TOTAL", "", Math.round(totalFuelQty * 1000) / 1000, round2(totalFuelValue), round2(totalSteamTons), round2(totalSteamValue), round2(totalExpenses), round2(totalReceipts), round2(totalOpening), round2(Math.abs(totalBalance)), totalBalance >= 0 ? "DB" : "CR"],
      [],
      ["Fuel received by item"],
      ["Factory", "Item", "Loads", "Qty (Monds)", "Avg Rate (Rs/Mond)", "Value (Rs.)"],
      ...rows.flatMap((r) =>
        r.byItem.map((i) => [
          r.site.name, itemName(i.itemId), i.loads,
          Math.round(i.qty * 1000) / 1000,
          i.qty > 0 ? round2(i.value / i.qty) : 0, round2(i.value),
        ])
      ),
    ];

  return { rows, totalFuelQty, totalFuelValue, totalSteamTons, totalSteamValue, totalExpenses, totalReceipts, totalOpening, totalBalance, topSteam, csvRows };
}


export function matrixData(ctx: ReportContext) {
  const {
    sites, vendors, fuel,
  } = ctxLocals(ctx);

    const cellMap = new Map<string, Cell>();
    for (const e of fuel) {
      const key = `${e.vendorId}|${e.siteId}`;
      const cur = cellMap.get(key) ?? { loads: 0, qty: 0, value: 0 };
      cur.loads += 1;
      cur.qty += e.qtyMonds;
      cur.value += fuelAmount(e);
      cellMap.set(key, cur);
    }
    const cell = (vendorId: string, siteId: string): Cell =>
      cellMap.get(`${vendorId}|${siteId}`) ?? { loads: 0, qty: 0, value: 0 };

    const activeVendors = vendors
      .filter((v) => fuel.some((e) => e.vendorId === v.id))
      .sort((a, b) => a.name.localeCompare(b.name));
    const rowTotal = (vendorId: string): Cell =>
      sites.reduce<Cell>(
        (acc, s) => {
          const c = cell(vendorId, s.id);
          return { loads: acc.loads + c.loads, qty: acc.qty + c.qty, value: acc.value + c.value };
        },
        { loads: 0, qty: 0, value: 0 }
      );
    const colTotal = (siteId: string): Cell =>
      activeVendors.reduce<Cell>(
        (acc, v) => {
          const c = cell(v.id, siteId);
          return { loads: acc.loads + c.loads, qty: acc.qty + c.qty, value: acc.value + c.value };
        },
        { loads: 0, qty: 0, value: 0 }
      );
    const grand: Cell = {
      loads: fuel.length,
      qty: sumBy(fuel, (e) => e.qtyMonds),
      value: sumBy(fuel, fuelAmount),
    };
    const maxCellValue = Array.from(cellMap.values()).reduce((m, c) => Math.max(m, c.value), 0);
    const pairs = Array.from(cellMap.entries())
      .map(([key, c]) => {
        const [vendorId, siteId] = key.split("|") as [string, string];
        return { vendorId, siteId, ...c };
      })
      .sort((a, b) => b.value - a.value);
    const topPair = pairs[0];

    const matrixBlock = (label: string, pick: (c: Cell) => number): CsvCell[][] => [
      [label, ...sites.map((s) => s.name), "TOTAL"],
      ...activeVendors.map((v) => [
        v.name,
        ...sites.map((s) => round2(pick(cell(v.id, s.id)))),
        round2(pick(rowTotal(v.id))),
      ]),
      ["TOTAL", ...sites.map((s) => round2(pick(colTotal(s.id)))), round2(pick(grand))],
    ];
    const csvRows: CsvCell[][] = [
      ...matrixBlock("Qty (Monds) — Vendor \\ Factory", (c) => Math.round(c.qty * 1000) / 1000),
      [],
      ...matrixBlock("Value (Rs.) — Vendor \\ Factory", (c) => c.value),
    ];

  return { cell, activeVendors, rowTotal, colTotal, grand, maxCellValue, pairs, topPair, csvRows };
}


export function expenseData(ctx: ReportContext, expenseView: string, expenseCat: string, expenseSite: string, ledgerCat: ExpenseCategory) {
  const {
    sites, expenses, approvedExpenses, from, to, siteName,
  } = ctxLocals(ctx);

    const total = sumBy(expenses, (e) => e.amount);
    const catRows = EXPENSE_CATEGORIES.map((category) => {
      const list = expenses.filter((e) => e.category === category);
      return { category, count: list.length, total: sumBy(list, (e) => e.amount) };
    })
      .filter((r) => r.count > 0)
      .sort((a, b) => b.total - a.total);
    const siteRows = sites
      .map((s) => {
        const list = expenses.filter((e) => e.siteId === s.id);
        return { site: s, count: list.length, total: sumBy(list, (e) => e.amount) };
      })
      .sort((a, b) => b.total - a.total);

    /* Daily totals — zero-filled when the range is a bounded month-ish span. */
    const dailyMap = new Map<string, { count: number; total: number }>();
    for (const e of expenses) {
      const k = dateKey(e.date);
      const cur = dailyMap.get(k) ?? { count: 0, total: 0 };
      cur.count += 1;
      cur.total += e.amount;
      dailyMap.set(k, cur);
    }
    const span = rangeDays(from, to);
    const dayKeys =
      span !== null && span <= 62
        ? eachDay(from, to)
        : Array.from(dailyMap.keys()).sort();
    let running = 0;
    const dailyRows = dayKeys.map((k) => {
      const d = dailyMap.get(k) ?? { count: 0, total: 0 };
      running += d.total;
      return { date: k, count: d.count, total: d.total, cumulative: running };
    });
    const activeDays = dailyMap.size;
    const avgPerDay = span !== null && span > 0 ? total / span : activeDays > 0 ? total / activeDays : 0;
    const topCat = catRows[0];

    const filteredEntries = expenses.filter(
      (e) =>
        (expenseCat === "all" || e.category === expenseCat) &&
        (expenseSite === "all" || e.siteId === expenseSite)
    );
    const filteredTotal = sumBy(filteredEntries, (e) => e.amount);

    /* Per-category ledger with opening brought-forward + running total. */
    const ledgerOpening = sumBy(
      approvedExpenses.filter((e) => e.category === ledgerCat && beforeRange(e.date, from)),
      (e) => e.amount
    );
    let ledgerRunning = ledgerOpening;
    const ledgerRows = expenses
      .filter((e) => e.category === ledgerCat)
      .map((e) => {
        ledgerRunning += e.amount;
        return { entry: e, runningTotal: ledgerRunning };
      });
    const ledgerTotal = sumBy(ledgerRows, (r) => r.entry.amount);

    const entryCsv = (list: Expense[]): CsvCell[][] => [
      ["Date", "Entry No", "Factory", "Category", "Note", "Entered By", "Via", "Paid From", "Amount (Rs.)"],
      ...list.map((e) => [
        fmtDate(e.date), e.entryNo, siteName(e.siteId), e.category, e.note,
        e.enteredBy, e.enteredVia, e.paidFrom, round2(e.amount),
      ]),
      ["", "", "", "", "", "", "", "TOTAL", round2(sumBy(list, (e) => e.amount))],
    ];

    let csvRows: CsvCell[][];
    if (expenseView === "daily") {
      csvRows = [
        ["Date", "Entries", "Daily Total (Rs.)", "Cumulative (Rs.)"],
        ...dailyRows.map((d) => [fmtDate(d.date), d.count, round2(d.total), round2(d.cumulative)]),
        ["TOTAL", expenses.length, round2(total), ""],
      ];
    } else if (expenseView === "entries") {
      csvRows = entryCsv(filteredEntries);
    } else if (expenseView === "ledger") {
      csvRows = [
        [`Category ledger — ${ledgerCat}`],
        ["Date", "Entry No", "Factory", "Note", "Entered By", "Amount (Rs.)", "Running Total (Rs.)"],
        ...(ledgerOpening !== 0
          ? [[fmtDate(from), "", "", "Opening brought forward", "", "", round2(ledgerOpening)] as CsvCell[]]
          : []),
        ...ledgerRows.map((r) => [
          fmtDate(r.entry.date), r.entry.entryNo, siteName(r.entry.siteId), r.entry.note,
          r.entry.enteredBy, round2(r.entry.amount), round2(r.runningTotal),
        ]),
        ["", "", "", `Total — ${ledgerCat} (period)`, "", round2(ledgerTotal), round2(ledgerOpening + ledgerTotal)],
      ];
    } else {
      csvRows = [
        ["Category", "Entries", "Total (Rs.)", "Share %", "Average (Rs.)"],
        ...catRows.map((r) => [
          r.category, r.count, round2(r.total),
          total > 0 ? round2((r.total / total) * 100) : 0,
          r.count > 0 ? round2(r.total / r.count) : 0,
        ]),
        ["TOTAL", expenses.length, round2(total), 100, expenses.length > 0 ? round2(total / expenses.length) : 0],
        [],
        ["Factory", "Entries", "Total (Rs.)", "Share %"],
        ...siteRows.map((r) => [
          r.site.name, r.count, round2(r.total),
          total > 0 ? round2((r.total / total) * 100) : 0,
        ]),
        ["TOTAL", expenses.length, round2(total), 100],
      ];
    }

  return { total, catRows, siteRows, dailyRows, span, activeDays, avgPerDay, topCat, filteredEntries, filteredTotal, ledgerOpening, ledgerRows, ledgerTotal, csvRows };
}


export function warehouseData(ctx: ReportContext) {
  const {
    sites, fuelItems, movements, allMovements, from, to, siteName, itemName,
  } = ctxLocals(ctx);

    const rows: StockRow[] = [];
    for (const s of sites) {
      for (const item of fuelItems) {
        const all = allMovements.filter((m) => m.siteId === s.id && m.fuelItemId === item.id);
        const opening = sumBy(
          all.filter((m) => beforeRange(m.date, from)),
          (m) => (m.type === "in" ? m.qtyMonds : -m.qtyMonds)
        );
        const moves = movements.filter((m) => m.siteId === s.id && m.fuelItemId === item.id);
        const received = sumBy(moves.filter((m) => m.type === "in"), (m) => m.qtyMonds);
        const dispatched = sumBy(moves.filter((m) => m.type === "out"), (m) => m.qtyMonds);
        const balance = opening + received - dispatched;
        if (opening !== 0 || received !== 0 || dispatched !== 0 || balance !== 0) {
          rows.push({ siteId: s.id, itemId: item.id, opening, received, dispatched, balance, moves });
        }
      }
    }
    rows.sort(
      (a, b) =>
        siteName(a.siteId).localeCompare(siteName(b.siteId)) ||
        itemName(a.itemId).localeCompare(itemName(b.itemId))
    );

    const totalOpening = sumBy(rows, (r) => r.opening);
    const totalReceived = sumBy(rows, (r) => r.received);
    const totalDispatched = sumBy(rows, (r) => r.dispatched);
    const totalBalance = sumBy(rows, (r) => r.balance);
    const stockedRows = rows.filter((r) => r.balance > 0);
    const biggest = [...rows].sort((a, b) => b.balance - a.balance)[0];
    const asAt = to ? fmtDate(to) : fmtDate(isoOf(new Date()));

    const siteAgg = sites
      .map((s) => ({
        site: s,
        received: sumBy(rows.filter((r) => r.siteId === s.id), (r) => r.received),
        dispatched: sumBy(rows.filter((r) => r.siteId === s.id), (r) => r.dispatched),
        balance: sumBy(rows.filter((r) => r.siteId === s.id), (r) => r.balance),
      }))
      .filter((r) => r.received > 0 || r.dispatched > 0 || r.balance !== 0);
    const itemBalance = fuelItems
      .map((item) => ({
        item,
        balance: sumBy(rows.filter((r) => r.itemId === item.id), (r) => r.balance),
      }))
      .filter((r) => r.balance > 0)
      .sort((a, b) => b.balance - a.balance);

    const sourceLabel = (m: WarehouseMovement): string =>
      m.source === "fuel_entry"
        ? "Fuel load received"
        : m.source === "consumption"
          ? "Consumption"
          : m.source === "transfer"
            ? "Transfer"
            : "Adjustment";

    const csvRows: CsvCell[][] = [
      ["Factory", "Item", "Opening B/F (Monds)", "Received (Monds)", "Dispatched (Monds)", "Balance (Monds)"],
      ...rows.map((r) => [
        siteName(r.siteId), itemName(r.itemId),
        Math.round(r.opening * 1000) / 1000,
        Math.round(r.received * 1000) / 1000,
        Math.round(r.dispatched * 1000) / 1000,
        Math.round(r.balance * 1000) / 1000,
      ]),
      [
        "TOTAL", "",
        Math.round(totalOpening * 1000) / 1000,
        Math.round(totalReceived * 1000) / 1000,
        Math.round(totalDispatched * 1000) / 1000,
        Math.round(totalBalance * 1000) / 1000,
      ],
    ];

    /* Group rows by site for subtotals. */
    const siteGroups = sites
      .map((s) => ({ site: s, rows: rows.filter((r) => r.siteId === s.id) }))
      .filter((g) => g.rows.length > 0);

  return { rows, totalOpening, totalReceived, totalDispatched, totalBalance, stockedRows, biggest, asAt, siteAgg, itemBalance, sourceLabel, csvRows, siteGroups };
}


export function steamData(ctx: ReportContext) {
  const {
    sites, steam, from, to,
  } = ctxLocals(ctx);

    const totalTons = sumBy(steam, (e) => e.tons);
    const totalValue = sumBy(steam, steamAmount);
    const factoryRows = sites
      .map((s) => {
        const list = steam.filter((e) => e.siteId === s.id);
        return {
          site: s,
          entries: list,
          tons: sumBy(list, (e) => e.tons),
          value: sumBy(list, steamAmount),
        };
      })
      .filter((r) => r.entries.length > 0)
      .sort((a, b) => b.value - a.value);
    const shiftRows = (["Morning", "Evening", "Night"] as const).map((shift) => {
      const list = steam.filter((e) => e.shift === shift);
      return {
        shift,
        count: list.length,
        tons: sumBy(list, (e) => e.tons),
        value: sumBy(list, steamAmount),
      };
    });

    const dailyMap = new Map<string, { count: number; tons: number; value: number }>();
    for (const e of steam) {
      const k = dateKey(e.date);
      const cur = dailyMap.get(k) ?? { count: 0, tons: 0, value: 0 };
      cur.count += 1;
      cur.tons += e.tons;
      cur.value += steamAmount(e);
      dailyMap.set(k, cur);
    }
    const span = rangeDays(from, to);
    const dayKeys =
      span !== null && span <= 62 ? eachDay(from, to) : Array.from(dailyMap.keys()).sort();
    let cumTons = 0;
    const dailyRows = dayKeys.map((k) => {
      const d = dailyMap.get(k) ?? { count: 0, tons: 0, value: 0 };
      cumTons += d.tons;
      return { date: k, ...d, cumulativeTons: cumTons };
    });
    const activeDays = dailyMap.size;
    const avgTonsPerDay =
      span !== null && span > 0 ? totalTons / span : activeDays > 0 ? totalTons / activeDays : 0;
    const topFactory = factoryRows[0];
    const topShift = [...shiftRows].sort((a, b) => b.tons - a.tons)[0];

    const csvRows: CsvCell[][] = [
      ["By factory"],
      ["Code", "Factory", "Entries", "Steam (Tons)", "Avg Rate / Ton (Rs.)", "Value (Rs.)", "Share %"],
      ...factoryRows.map((r) => [
        r.site.code, r.site.name, r.entries.length, round2(r.tons),
        r.tons > 0 ? round2(r.value / r.tons) : 0, round2(r.value),
        totalValue > 0 ? round2((r.value / totalValue) * 100) : 0,
      ]),
      ["", "TOTAL", steam.length, round2(totalTons), totalTons > 0 ? round2(totalValue / totalTons) : 0, round2(totalValue), 100],
      [],
      ["By shift"],
      ["Shift", "Entries", "Steam (Tons)", "Value (Rs.)", "Share of Tons %"],
      ...shiftRows.map((r) => [
        r.shift, r.count, round2(r.tons), round2(r.value),
        totalTons > 0 ? round2((r.tons / totalTons) * 100) : 0,
      ]),
      ["TOTAL", steam.length, round2(totalTons), round2(totalValue), 100],
      [],
      ["Daily"],
      ["Date", "Entries", "Steam (Tons)", "Value (Rs.)", "Cumulative Tons"],
      ...dailyRows.map((d) => [fmtDate(d.date), d.count, round2(d.tons), round2(d.value), round2(d.cumulativeTons)]),
    ];

  return { totalTons, totalValue, factoryRows, shiftRows, dailyRows, span, activeDays, avgTonsPerDay, topFactory, topShift, csvRows };
}


export function paymentData(ctx: ReportContext, payKind: string, payAccount: string) {
  const {
    accounts, payments, accountName,
  } = ctxLocals(ctx);

    const kindLabel = (p: Payment): string =>
      p.kind === "vendor_payment"
        ? "Vendor Payment"
        : p.kind === "client_receipt"
          ? "Client Receipt"
          : p.kind === "other_in"
            ? "Other Receipt"
            : "Other Payment";

    const filtered = payments.filter((p) => {
      const kindOk =
        payKind === "all" ||
        (payKind === "other" ? p.kind === "other_in" || p.kind === "other_out" : p.kind === payKind);
      const accountOk = payAccount === "all" || p.accountId === payAccount;
      return kindOk && accountOk;
    });

    const totalIn = sumBy(filtered.filter(isMoneyIn), (p) => p.amount);
    const totalOut = sumBy(filtered.filter((p) => !isMoneyIn(p)), (p) => p.amount);
    const net = totalIn - totalOut;
    const chequeCount = filtered.filter((p) => p.chequeNo !== null && p.chequeNo !== "").length;

    const accountRows = accounts
      .map((a) => {
        const list = filtered.filter((p) => p.accountId === a.id);
        return {
          account: a,
          count: list.length,
          moneyIn: sumBy(list.filter(isMoneyIn), (p) => p.amount),
          moneyOut: sumBy(list.filter((p) => !isMoneyIn(p)), (p) => p.amount),
        };
      })
      .filter((r) => r.count > 0);

    const kindRows = (
      [
        ["vendor_payment", "Vendor Payments"],
        ["client_receipt", "Client Receipts"],
        ["other_in", "Other Receipts"],
        ["other_out", "Other Payments"],
      ] as const
    )
      .map(([kind, label]) => ({
        kind,
        label,
        count: filtered.filter((p) => p.kind === kind).length,
        total: sumBy(filtered.filter((p) => p.kind === kind), (p) => p.amount),
      }))
      .filter((r) => r.count > 0);

    const csvRows: CsvCell[][] = [
      ["Date", "Voucher", "Party", "Type", "Cheque No", "Account", "Money In (Rs.)", "Money Out (Rs.)", "Note"],
      ...filtered.map((p) => [
        fmtDate(p.date), p.voucherNo, p.partyName, kindLabel(p),
        p.chequeNo ?? "", accountName(p.accountId),
        isMoneyIn(p) ? round2(p.amount) : "",
        isMoneyIn(p) ? "" : round2(p.amount),
        p.note,
      ]),
      ["", "", "", "TOTAL", "", "", round2(totalIn), round2(totalOut), `Net ${round2(net)}`],
    ];

  return { kindLabel, filtered, totalIn, totalOut, net, chequeCount, accountRows, kindRows, csvRows };
}


export function headlinesData(ctx: ReportContext) {
  const {
    vendors, fuel, steam, expenses, payments, movements, allMovements, from,
    vendorOpeningBF,
  } = ctxLocals(ctx);
  const fuelQtyTotal = sumBy(fuel, (e) => e.qtyMonds);
  const fuelValueTotal = sumBy(fuel, fuelAmount);
  const steamTonsTotal = sumBy(steam, (e) => e.tons);
  const steamValueTotal = sumBy(steam, steamAmount);
  const expenseTotalAll = sumBy(expenses, (e) => e.amount);
  const vendorBalanceTotal =
    sumBy(vendors, (v) => vendorOpeningBF(v.id)) +
    fuelValueTotal -
    sumBy(payments.filter((p) => p.kind === "vendor_payment"), (p) => p.amount);
  const stockBalanceTotal =
    sumBy(
      allMovements.filter((m) => beforeRange(m.date, from)),
      (m) => (m.type === "in" ? m.qtyMonds : -m.qtyMonds)
    ) +
    sumBy(movements, (m) => (m.type === "in" ? m.qtyMonds : -m.qtyMonds));
  const moneyInTotal = sumBy(payments.filter(isMoneyIn), (p) => p.amount);
  const moneyOutTotal = sumBy(payments.filter((p) => !isMoneyIn(p)), (p) => p.amount);
  const netTotal = moneyInTotal - moneyOutTotal;

  const headlines = {
    raw: {
      headline: fmtRs(fuelValueTotal),
      sub: `${fmtMonds(fuelQtyTotal)} Monds · ${fuel.length} loads`,
    },
    vendors: {
      headline: balanceText(vendorBalanceTotal, "CR"),
      sub: "still owed to vendors",
    },
    factories: {
      headline: fmtRs(steamValueTotal),
      sub: `${fmtTons(steamTonsTotal)} of steam sold`,
    },
    matrix: {
      headline: `${fmtMonds(fuelQtyTotal)} Monds`,
      sub: `${fmtRs(fuelValueTotal)} supplied`,
    },
    expenses: {
      headline: fmtRs(expenseTotalAll),
      sub: `${expenses.length} approved entries`,
    },
    warehouse: {
      headline: `${fmtMonds(stockBalanceTotal)} Monds`,
      sub: "closing stock balance",
    },
    steam: {
      headline: fmtTons(steamTonsTotal),
      sub: `${fmtRs(steamValueTotal)} sold`,
    },
    payments: {
      headline: netTotal >= 0 ? `${fmtRs(netTotal)} net in` : `${fmtRs(-netTotal)} net out`,
      sub: `${fmtRs(moneyInTotal)} in · ${fmtRs(moneyOutTotal)} out`,
    },
  };

  return headlines;
}
