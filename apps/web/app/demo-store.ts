"use client";

// =====================================================================
// Stoker Boilers — client-model demo store (2026-12-19 rework)
// =====================================================================
//
// Model: vendors deliver fuel by vehicle load (Monds) to factory sites;
// foreman enters the load from the field app (no rate), admin adds the
// rate and approves -> vendor ledger credit (PV) + warehouse stock-in.
// Steam sold to the factory client (tons x rate, SV) debits the client
// ledger. Money moves by cheque through Alfalah Bank BPT (CP payments
// to vendors, CR receipts from clients) or Cash. Site expenses by
// category are entered by the foreman and approved by admin. Staff
// salary is disbursed per month. No POs, no invoices module, no GL.
//
// RECONCILIATION BY CONSTRUCTION: collections store no balances except
// openings. Every ledger/balance below is derived from opening +
// approved postings, so vendor/client/account closings always equal
// opening + sum of ledger lines, and warehouse balance always equals
// stock-in minus stock-out. Pending/rejected entries post nothing.
//
// Reactive pattern (unchanged from the previous store so layout/pages
// keep working): DemoStore.subscribe(callback) -> unsubscribe, fired by
// DemoStore.notify() on every mutation and on cross-tab storage
// events; getVersion()/getSnapshot() expose a monotonically increasing
// version number for useSyncExternalStore-style consumers.
//
// Persistence: localStorage is the instant cache; demo-store-sync.ts
// mirrors the sb2_* collections to the server (shared live state).
// The active user id is personal and never synced.

import { startSharedSync } from "./demo-store-sync";
import {
  INITIAL_SITES,
  INITIAL_BOILERS,
  INITIAL_VENDORS,
  INITIAL_FUEL_ITEMS,
  INITIAL_FUEL_ENTRIES,
  INITIAL_STEAM_ENTRIES,
  INITIAL_EXPENSES,
  INITIAL_PAYMENTS,
  INITIAL_ACCOUNTS,
  INITIAL_WAREHOUSE_MOVEMENTS,
  INITIAL_STAFF,
  INITIAL_SALARY_RECORDS,
  INITIAL_WORK_ORDERS,
  INITIAL_USERS,
  INITIAL_SETTINGS,
} from "./demo-store-seed";

export {
  INITIAL_SITES,
  INITIAL_BOILERS,
  INITIAL_VENDORS,
  INITIAL_FUEL_ITEMS,
  INITIAL_FUEL_ENTRIES,
  INITIAL_STEAM_ENTRIES,
  INITIAL_EXPENSES,
  INITIAL_PAYMENTS,
  INITIAL_ACCOUNTS,
  INITIAL_WAREHOUSE_MOVEMENTS,
  INITIAL_STAFF,
  INITIAL_SALARY_RECORDS,
  INITIAL_WORK_ORDERS,
  INITIAL_USERS,
  INITIAL_SETTINGS,
} from "./demo-store-seed";

// ===== Types (shared build contract — do not rename) =====

export type Role = "Admin" | "Accounts" | "Plant Manager" | "Foreman";
export interface Site { id: string; code: string; name: string; city: string; clientName: string; steamRatePerTon: number; foremanName: string; foremanPhone: string; openingBalance: number; openingDate: string; status: "active" | "inactive"; }
export interface Boiler { id: string; siteId: string; code: string; model: string; capacityTph: number; fuelItems: string[]; status: "operational" | "maintenance" | "standby"; installedYear: number; }
export interface Vendor { id: string; code: string; name: string; phone: string; city: string; openingBalance: number; openingDate: string; usualRatePerMond: number; status: "active" | "inactive"; }
export interface FuelItem { id: string; code: string; name: string; }
export type EntryStatus = "pending" | "approved" | "rejected";
export interface FuelEntry { id: string; entryNo: string; date: string; vendorId: string; siteId: string; fuelItemId: string; vehicleNo: string; driverName: string; qtyMonds: number; ratePerMond: number | null; amount: number | null; status: EntryStatus; enteredBy: string; enteredVia: "app" | "admin"; receiptPhoto: string | null; voucherNo: string | null; approvedBy: string | null; approvedAt: string | null; rejectionReason: string | null; createdAt: string; }
export interface SteamEntry { id: string; entryNo: string; date: string; siteId: string; boilerId: string | null; shift: "Morning" | "Evening" | "Night"; tons: number; ratePerTon: number | null; amount: number | null; status: EntryStatus; enteredBy: string; enteredVia: "app" | "admin"; voucherNo: string | null; approvedBy: string | null; approvedAt: string | null; rejectionReason: string | null; createdAt: string; }
export type ExpenseCategory = "Diesel" | "Fuel" | "Food" | "Purchase" | "Salary" | "Entertainment" | "Misc";
export interface Expense { id: string; entryNo: string; date: string; siteId: string; category: ExpenseCategory; amount: number; note: string; enteredBy: string; enteredVia: "app" | "admin"; status: EntryStatus; photo: string | null; paidFrom: "cash" | "bank"; staffId: string | null; approvedBy: string | null; rejectionReason: string | null; createdAt: string; }
export interface Payment { id: string; date: string; kind: "vendor_payment" | "client_receipt" | "other_in" | "other_out"; partyType: "vendor" | "client" | "other"; partyId: string | null; partyName: string; accountId: string; chequeNo: string | null; amount: number; note: string; voucherNo: string; enteredBy: string; createdAt: string; }
export interface MoneyAccount { id: string; code: string; name: string; accountNo: string; kind: "bank" | "cash"; openingBalance: number; openingDate: string; }
export interface WarehouseMovement { id: string; date: string; siteId: string; fuelItemId: string; type: "in" | "out"; qtyMonds: number; source: "fuel_entry" | "consumption" | "transfer" | "adjustment"; refId: string | null; note: string; enteredBy: string; createdAt: string; }
export interface StaffMember { id: string; name: string; siteId: string; role: string; monthlySalary: number; phone: string; status: "active" | "left"; joinedDate: string; }
export interface SalaryRecord { id: string; staffId: string; month: string; amount: number; status: "pending" | "paid"; paidDate: string | null; paidBy: string | null; }
export interface WorkOrder { id: string; siteId: string; boilerId: string | null; title: string; description: string; priority: "Low" | "Medium" | "High"; status: "Open" | "In Progress" | "Done"; date: string; cost: number; createdBy: string; }
export interface AppUser { id: string; name: string; role: Role; siteId: string | null; phone: string; }
export interface AppSettings { companyName: string; }
export interface LedgerLine { date: string; particular: string; bookNo: string; voucherNo: string; qty: number | null; qtyUnit: string; rate: number | null; debit: number; credit: number; balance: number; balanceType: "CR" | "DB"; refId: string | null; }
export interface LedgerResult { lines: LedgerLine[]; totalDebit: number; totalCredit: number; closingBalance: number; closingType: "CR" | "DB"; totalQty: number; itemsSummary: { itemName: string; qty: number; amount: number }[]; }

// ===== Mutation input types =====

export interface FuelEntryInput {
  date: string; vendorId: string; siteId: string; fuelItemId: string;
  vehicleNo: string; driverName?: string; qtyMonds: number;
  enteredBy: string; enteredVia: "app" | "admin"; receiptPhoto?: string | null;
}
export interface SteamEntryInput {
  date: string; siteId: string; boilerId?: string | null;
  shift: "Morning" | "Evening" | "Night"; tons: number;
  enteredBy: string; enteredVia: "app" | "admin";
}
export interface ExpenseInput {
  date: string; siteId: string; category: ExpenseCategory; amount: number;
  note: string; enteredBy: string; enteredVia: "app" | "admin";
  photo?: string | null; paidFrom: "cash" | "bank"; staffId?: string | null;
  /** Admin-entered expenses may pass "approved"; app entries are always pending. */
  status?: EntryStatus;
}
export interface PaymentInput {
  date: string; kind: Payment["kind"]; partyType: Payment["partyType"];
  partyId?: string | null; partyName?: string; accountId: string;
  chequeNo?: string | null; amount: number; note?: string; enteredBy: string;
}
export interface WarehouseOutInput {
  date: string; siteId: string; fuelItemId: string; qtyMonds: number;
  source?: "consumption" | "transfer" | "adjustment"; note?: string; enteredBy: string;
}
export type VendorInput = Omit<Vendor, "id" | "code"> & { code?: string };
export type SiteInput = Omit<Site, "id" | "code"> & { code?: string };
export type BoilerInput = Omit<Boiler, "id" | "code"> & { code?: string };
export type StaffInput = Omit<StaffMember, "id">;
export type WorkOrderInput = Omit<WorkOrder, "id">;
export type UserInput = Omit<AppUser, "id">;
export type FuelItemInput = Omit<FuelItem, "id" | "code"> & { code?: string };
export type AccountInput = Omit<MoneyAccount, "id" | "code"> & { code?: string };
export interface SalaryRecordInput { staffId: string; month: string; amount: number; }

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "Diesel", "Fuel", "Food", "Purchase", "Salary", "Entertainment", "Misc",
];

// ===== Storage keys (sb2_ prefix: stale browsers reseed cleanly) =====

export const STORAGE_KEYS = {
  SITES: "sb2_sites_v1",
  BOILERS: "sb2_boilers_v1",
  VENDORS: "sb2_vendors_v1",
  FUEL_ITEMS: "sb2_fuel_items_v1",
  FUEL_ENTRIES: "sb2_fuel_entries_v1",
  STEAM_ENTRIES: "sb2_steam_entries_v1",
  EXPENSES: "sb2_expenses_v1",
  PAYMENTS: "sb2_payments_v1",
  ACCOUNTS: "sb2_accounts_v1",
  WAREHOUSE_MOVEMENTS: "sb2_warehouse_movements_v1",
  STAFF: "sb2_staff_v1",
  SALARY_RECORDS: "sb2_salary_records_v1",
  WORK_ORDERS: "sb2_work_orders_v1",
  USERS: "sb2_users_v1",
  SETTINGS: "sb2_settings_v1",
  ACTIVE_USER_ID: "sb2_active_user_id_v1",
};

// Set by the shared-sync engine (./demo-store-sync.ts) so resetDemo()
// can also reset the server-shared state for everyone, not just here.
let sharedResetHandler: (() => void) | null = null;

export function __setSharedResetHandler(fn: (() => void) | null): void {
  sharedResetHandler = fn;
}

// ===== Low-level storage =====
// localStorage when usable (browser; the sync engine reads/writes the
// same keys), otherwise an in-memory map (SSR / blocked storage) so
// getters still return the seed and mutations never fake-crash.

const memoryFallback = new Map<string, string>();
let storageProbed = false;
let storageUsable = false;

function canUseLocalStorage(): boolean {
  if (storageProbed) return storageUsable;
  storageProbed = true;
  try {
    if (typeof localStorage === "undefined") return false;
    const probe = "__sb2_probe__";
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    storageUsable = true;
  } catch {
    storageUsable = false;
  }
  return storageUsable;
}

function storageGet(key: string): string | null {
  if (canUseLocalStorage()) {
    try {
      return localStorage.getItem(key);
    } catch {
      return memoryFallback.get(key) ?? null;
    }
  }
  return memoryFallback.get(key) ?? null;
}

function storageSet(key: string, value: string): void {
  if (canUseLocalStorage()) {
    try {
      localStorage.setItem(key, value);
      return;
    } catch {
      // quota/blocked — fall through to memory so the session still works
    }
  }
  memoryFallback.set(key, value);
}

/** Read a collection, seeding localStorage with the factory default on first read. */
function readCollection<T>(key: string, initial: T): T {
  const saved = storageGet(key);
  if (saved === null) {
    storageSet(key, JSON.stringify(initial));
    return initial;
  }
  try {
    return JSON.parse(saved) as T;
  } catch {
    return initial;
  }
}

function writeCollection(key: string, value: unknown): void {
  storageSet(key, JSON.stringify(value));
  notify();
}

// ===== Reactive core (subscribe / notify / version) =====

const listeners = new Set<() => void>();
let version = 0;
let storageListenerAttached = false;

function notify(): void {
  version += 1;
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // listener errors must never break the store
    }
  });
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new Event("stoker_demo_store_changed"));
    } catch {
      // non-browser shim without Event — listeners above already fired
    }
  }
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  if (typeof window !== "undefined" && !storageListenerAttached) {
    storageListenerAttached = true;
    // Another tab changed shared data -> refresh this tab's subscribers.
    window.addEventListener("storage", () => notify());
  }
  return () => {
    listeners.delete(callback);
  };
}

// ===== Small helpers =====

const round2 = (n: number): number => Math.round(n * 100) / 100;
const round3 = (n: number): number => Math.round(n * 1000) / 1000;
const isPos = (n: number): boolean => Number.isFinite(n) && n > 0;
const isNonNeg = (n: number): boolean => Number.isFinite(n) && n >= 0;
const isDateStr = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d);
const inRange = (date: string, from?: string, to?: string): boolean =>
  (!from || date >= from) && (!to || date <= to);

let uidCounter = 0;
function uid(prefix: string): string {
  uidCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidCounter.toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;
}

/** Next number in a series like FE-1046 / PV-1043, from the existing max. */
function nextSeriesNo(existing: (string | null)[], prefix: string): string {
  let max = 1000;
  for (const v of existing) {
    if (!v) continue;
    const m = new RegExp(`^${prefix}-(\\d+)$`).exec(v);
    if (m) max = Math.max(max, parseInt(m[1] as string, 10));
  }
  return `${prefix}-${max + 1}`;
}

/** Next free numeric code (vendor/site/item/account) above the existing max. */
function nextCode(existing: string[]): string {
  let max = 0;
  for (const c of existing) {
    const n = parseInt(c, 10);
    if (Number.isFinite(n)) max = Math.max(max, n);
  }
  return String(max + 1);
}

// ===== Collection getters (internal; DemoStore re-exposes them) =====

const getSites = (): Site[] => [...readCollection(STORAGE_KEYS.SITES, INITIAL_SITES)];
const getBoilers = (): Boiler[] => [...readCollection(STORAGE_KEYS.BOILERS, INITIAL_BOILERS)];
const getVendors = (): Vendor[] => [...readCollection(STORAGE_KEYS.VENDORS, INITIAL_VENDORS)];
const getFuelItems = (): FuelItem[] => [...readCollection(STORAGE_KEYS.FUEL_ITEMS, INITIAL_FUEL_ITEMS)];
const getFuelEntries = (): FuelEntry[] => [...readCollection(STORAGE_KEYS.FUEL_ENTRIES, INITIAL_FUEL_ENTRIES)];
const getSteamEntries = (): SteamEntry[] => [...readCollection(STORAGE_KEYS.STEAM_ENTRIES, INITIAL_STEAM_ENTRIES)];
const getExpenses = (): Expense[] => [...readCollection(STORAGE_KEYS.EXPENSES, INITIAL_EXPENSES)];
const getPayments = (): Payment[] => [...readCollection(STORAGE_KEYS.PAYMENTS, INITIAL_PAYMENTS)];
const getAccounts = (): MoneyAccount[] => [...readCollection(STORAGE_KEYS.ACCOUNTS, INITIAL_ACCOUNTS)];
const getWarehouseMovements = (): WarehouseMovement[] =>
  [...readCollection(STORAGE_KEYS.WAREHOUSE_MOVEMENTS, INITIAL_WAREHOUSE_MOVEMENTS)];
const getStaff = (): StaffMember[] => [...readCollection(STORAGE_KEYS.STAFF, INITIAL_STAFF)];
const getSalaryRecords = (): SalaryRecord[] => [...readCollection(STORAGE_KEYS.SALARY_RECORDS, INITIAL_SALARY_RECORDS)];
const getWorkOrders = (): WorkOrder[] => [...readCollection(STORAGE_KEYS.WORK_ORDERS, INITIAL_WORK_ORDERS)];
const getUsers = (): AppUser[] => [...readCollection(STORAGE_KEYS.USERS, INITIAL_USERS)];
const getSettings = (): AppSettings => ({ ...readCollection(STORAGE_KEYS.SETTINGS, INITIAL_SETTINGS) });

const siteById = (id: string): Site | undefined => getSites().find((x) => x.id === id);
const vendorById = (id: string): Vendor | undefined => getVendors().find((x) => x.id === id);
const fuelItemById = (id: string): FuelItem | undefined => getFuelItems().find((x) => x.id === id);
const accountById = (id: string): MoneyAccount | undefined => getAccounts().find((x) => x.id === id);
const staffById = (id: string): StaffMember | undefined => getStaff().find((x) => x.id === id);
const boilerById = (id: string): Boiler | undefined => getBoilers().find((x) => x.id === id);

// ===== Ledger construction =====
// One builder for vendor (CR-positive), client and account (DB-positive)
// ledgers. Lines carry a running balance as magnitude + CR/DB type
// (client ledger format); the signed closing is opening + credits -
// debits for vendors, opening + debits - credits for client/account.
// Same-date ordering: opening first, then `prio` (postings that raise
// the balance before postings that lower it, so a same-day receipt
// covers a same-day payment), then voucher number.

interface RawLine {
  date: string;
  particular: string;
  bookNo: string;
  voucherNo: string;
  qty: number | null;
  qtyUnit: string;
  rate: number | null;
  debit: number;
  credit: number;
  refId: string | null;
  prio: number;
}

function buildLedger(
  opening: { date: string; amount: number; bookNo: string },
  rawLines: RawLine[],
  positiveType: "CR" | "DB",
  from: string | undefined,
  to: string | undefined,
  itemsSummary: LedgerResult["itemsSummary"],
  totalQty: number
): LedgerResult {
  const sign = positiveType === "CR" ? 1 : -1; // credit adds for CR ledgers
  const openingLine: RawLine = {
    date: opening.date,
    particular: "Opening Balance",
    bookNo: opening.bookNo,
    voucherNo: "OV",
    qty: null,
    qtyUnit: "",
    rate: null,
    debit: positiveType === "DB" ? opening.amount : 0,
    credit: positiveType === "CR" ? opening.amount : 0,
    refId: null,
    prio: -1,
  };
  const sorted = [openingLine, ...rawLines].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.prio - b.prio ||
      a.voucherNo.localeCompare(b.voucherNo, undefined, { numeric: true })
  );
  let running = 0;
  const allLines: LedgerLine[] = sorted.map((l) => {
    running = round2(running + sign * (l.credit - l.debit));
    const type: "CR" | "DB" =
      running >= 0 ? positiveType : positiveType === "CR" ? "DB" : "CR";
    return {
      date: l.date,
      particular: l.particular,
      bookNo: l.bookNo,
      voucherNo: l.voucherNo,
      qty: l.qty,
      qtyUnit: l.qtyUnit,
      rate: l.rate,
      debit: round2(l.debit),
      credit: round2(l.credit),
      balance: Math.abs(running),
      balanceType: type,
      refId: l.refId,
    };
  });
  // Date-range view: running balances stay true (they include postings
  // before `from`); totals are the sums of the lines shown.
  const lines =
    from || to ? allLines.filter((l) => inRange(l.date, from, to)) : allLines;
  const totalDebit = round2(lines.reduce((t, l) => t + l.debit, 0));
  const totalCredit = round2(lines.reduce((t, l) => t + l.credit, 0));
  const lastShown = lines[lines.length - 1];
  let closingBalance: number;
  let closingType: "CR" | "DB";
  if (lastShown) {
    closingBalance = lastShown.balance;
    closingType = lastShown.balanceType;
  } else {
    // Nothing in range: balance as of `to` (or full closing).
    const upto = to ? allLines.filter((l) => l.date <= to) : allLines;
    const last = upto[upto.length - 1];
    closingBalance = last ? last.balance : Math.abs(opening.amount);
    closingType = last ? last.balanceType : positiveType;
  }
  return {
    lines,
    totalDebit,
    totalCredit,
    closingBalance,
    closingType,
    totalQty: round3(totalQty),
    itemsSummary,
  };
}

function vendorLedger(vendorId: string, from?: string, to?: string): LedgerResult {
  const vendor = vendorById(vendorId);
  if (!vendor) {
    return { lines: [], totalDebit: 0, totalCredit: 0, closingBalance: 0, closingType: "CR", totalQty: 0, itemsSummary: [] };
  }
  const sites = getSites();
  const items = getFuelItems();
  const accounts = getAccounts();
  const siteName = (id: string): string => sites.find((x) => x.id === id)?.name ?? id;
  const itemName = (id: string): string => items.find((x) => x.id === id)?.name ?? id;
  const accountName = (id: string): string => accounts.find((x) => x.id === id)?.name ?? id;
  const accountKind = (id: string): string => accounts.find((x) => x.id === id)?.kind ?? "bank";

  const approved = getFuelEntries().filter(
    (e) => e.vendorId === vendorId && e.status === "approved" && e.amount !== null
  );
  const lines: RawLine[] = approved.map((e) => ({
    date: e.date,
    particular: `Purchase of ${itemName(e.fuelItemId)} From ${vendor.name} For ${siteName(e.siteId)} Vehicle #${e.vehicleNo}`,
    bookNo: vendor.code,
    voucherNo: e.voucherNo ?? "",
    qty: e.qtyMonds,
    qtyUnit: "Monds",
    rate: e.ratePerMond,
    debit: 0,
    credit: e.amount as number,
    refId: e.id,
    prio: 0,
  }));
  for (const p of getPayments()) {
    if (p.partyType !== "vendor" || p.partyId !== vendorId) continue;
    const isCash = accountKind(p.accountId) === "cash";
    lines.push({
      date: p.date,
      particular: isCash
        ? `Cash Paid To ${vendor.name}`
        : `CHQ#(${p.chequeNo ?? ""}) Paid To ${vendor.name} by ${accountName(p.accountId)}`,
      bookNo: vendor.code,
      voucherNo: p.voucherNo,
      qty: null,
      qtyUnit: "",
      rate: null,
      debit: p.amount,
      credit: 0,
      refId: p.id,
      prio: 1,
    });
  }
  const inRangeApproved = approved.filter((e) => inRange(e.date, from, to));
  const byItem = new Map<string, { itemName: string; qty: number; amount: number }>();
  for (const e of inRangeApproved) {
    const name = itemName(e.fuelItemId);
    const cur = byItem.get(name) ?? { itemName: name, qty: 0, amount: 0 };
    cur.qty = round3(cur.qty + e.qtyMonds);
    cur.amount = round2(cur.amount + (e.amount as number));
    byItem.set(name, cur);
  }
  return buildLedger(
    { date: vendor.openingDate, amount: vendor.openingBalance, bookNo: vendor.code },
    lines,
    "CR",
    from,
    to,
    [...byItem.values()].sort((a, b) => a.itemName.localeCompare(b.itemName)),
    inRangeApproved.reduce((t, e) => t + e.qtyMonds, 0)
  );
}

function clientLedger(siteId: string, from?: string, to?: string): LedgerResult {
  const site = siteById(siteId);
  if (!site) {
    return { lines: [], totalDebit: 0, totalCredit: 0, closingBalance: 0, closingType: "DB", totalQty: 0, itemsSummary: [] };
  }
  const accounts = getAccounts();
  const accountName = (id: string): string => accounts.find((x) => x.id === id)?.name ?? id;
  const accountKind = (id: string): string => accounts.find((x) => x.id === id)?.kind ?? "bank";

  const approved = getSteamEntries().filter(
    (e) => e.siteId === siteId && e.status === "approved" && e.amount !== null
  );
  const lines: RawLine[] = approved.map((e) => ({
    date: e.date,
    particular: `Sale of Bio Steam To ${site.name}`,
    bookNo: site.code,
    voucherNo: e.voucherNo ?? "",
    qty: e.tons,
    qtyUnit: "Tons",
    rate: e.ratePerTon,
    debit: e.amount as number,
    credit: 0,
    refId: e.id,
    prio: 0,
  }));
  for (const p of getPayments()) {
    if (p.partyType !== "client" || p.partyId !== siteId) continue;
    const isCash = accountKind(p.accountId) === "cash";
    lines.push({
      date: p.date,
      particular: isCash
        ? `Cash BILL Received From ${site.name}`
        : `CHQ#(${p.chequeNo ?? ""}) BILL Received From ${site.name} debited to ${accountName(p.accountId)}`,
      bookNo: site.code,
      voucherNo: p.voucherNo,
      qty: null,
      qtyUnit: "",
      rate: null,
      debit: 0,
      credit: p.amount,
      refId: p.id,
      prio: 1,
    });
  }
  const inRangeApproved = approved.filter((e) => inRange(e.date, from, to));
  const tons = inRangeApproved.reduce((t, e) => t + e.tons, 0);
  const amount = inRangeApproved.reduce((t, e) => t + (e.amount as number), 0);
  return buildLedger(
    { date: site.openingDate, amount: site.openingBalance, bookNo: site.code },
    lines,
    "DB",
    from,
    to,
    tons > 0 ? [{ itemName: "Bio Steam", qty: round3(tons), amount: round2(amount) }] : [],
    tons
  );
}

function accountLedger(accountId: string, from?: string, to?: string): LedgerResult {
  const account = accountById(accountId);
  if (!account) {
    return { lines: [], totalDebit: 0, totalCredit: 0, closingBalance: 0, closingType: "DB", totalQty: 0, itemsSummary: [] };
  }
  const accounts = getAccounts();
  const sites = getSites();
  const staff = getStaff();
  // Approved expenses / paid salaries post to the (single) account of
  // their kind: bank expenses to the bank account, cash expenses and
  // salaries to the cash account.
  const isKindAccount = accounts.find((a) => a.kind === account.kind)?.id === account.id;
  const siteName = (id: string): string => sites.find((x) => x.id === id)?.name ?? id;

  const lines: RawLine[] = [];
  for (const p of getPayments()) {
    if (p.accountId !== accountId) continue;
    const isIn = p.kind === "client_receipt" || p.kind === "other_in";
    const chq = p.chequeNo ? `CHQ#(${p.chequeNo}) ` : "Cash ";
    let particular: string;
    if (p.kind === "vendor_payment") particular = `${chq}Paid To ${p.partyName}`;
    else if (p.kind === "client_receipt") particular = `${chq}BILL Received From ${p.partyName}`;
    else particular = p.note ? `${p.partyName} — ${p.note}` : p.partyName;
    lines.push({
      date: p.date,
      particular,
      bookNo: account.code,
      voucherNo: p.voucherNo,
      qty: null,
      qtyUnit: "",
      rate: null,
      debit: isIn ? p.amount : 0,
      credit: isIn ? 0 : p.amount,
      refId: p.id,
      prio: isIn ? 0 : 1,
    });
  }
  if (isKindAccount) {
    for (const e of getExpenses()) {
      if (e.status !== "approved" || e.paidFrom !== account.kind) continue;
      lines.push({
        date: e.date,
        particular: `Expense — ${e.category} (${siteName(e.siteId)}) ${e.note}`.trim(),
        bookNo: account.code,
        voucherNo: `EXP ${e.entryNo}`,
        qty: null,
        qtyUnit: "",
        rate: null,
        debit: 0,
        credit: e.amount,
        refId: e.id,
        prio: 1,
      });
    }
    if (account.kind === "cash") {
      for (const r of getSalaryRecords()) {
        if (r.status !== "paid" || !r.paidDate) continue;
        const member = staff.find((x) => x.id === r.staffId);
        lines.push({
          date: r.paidDate,
          particular: `Salary — ${member?.name ?? r.staffId} ${r.month}`,
          bookNo: account.code,
          voucherNo: `SAL ${r.month}`,
          qty: null,
          qtyUnit: "",
          rate: null,
          debit: 0,
          credit: r.amount,
          refId: r.id,
          prio: 1,
        });
      }
    }
  }
  return buildLedger(
    { date: account.openingDate, amount: account.openingBalance, bookNo: account.code },
    lines,
    "DB",
    from,
    to,
    [],
    0
  );
}

/** Signed closing from a ledger result: positive in its natural type. */
function signedClosing(result: LedgerResult, naturalType: "CR" | "DB"): number {
  return result.closingType === naturalType
    ? result.closingBalance
    : -result.closingBalance;
}

// ===== Warehouse / expense derived helpers =====

function warehouseBalance(siteId: string, fuelItemId: string): number {
  let bal = 0;
  for (const m of getWarehouseMovements()) {
    if (m.siteId !== siteId || m.fuelItemId !== fuelItemId) continue;
    bal += m.type === "in" ? m.qtyMonds : -m.qtyMonds;
  }
  return round3(bal);
}

function warehouseSummary(): { siteId: string; fuelItemId: string; received: number; dispatched: number; balance: number }[] {
  const map = new Map<string, { siteId: string; fuelItemId: string; received: number; dispatched: number; balance: number }>();
  for (const m of getWarehouseMovements()) {
    const k = `${m.siteId}|${m.fuelItemId}`;
    const cur = map.get(k) ?? { siteId: m.siteId, fuelItemId: m.fuelItemId, received: 0, dispatched: 0, balance: 0 };
    if (m.type === "in") cur.received = round3(cur.received + m.qtyMonds);
    else cur.dispatched = round3(cur.dispatched + m.qtyMonds);
    cur.balance = round3(cur.received - cur.dispatched);
    map.set(k, cur);
  }
  const siteCode = (id: string): string => siteById(id)?.code ?? id;
  const itemCode = (id: string): string => fuelItemById(id)?.code ?? id;
  return [...map.values()].sort(
    (a, b) =>
      siteCode(a.siteId).localeCompare(siteCode(b.siteId), undefined, { numeric: true }) ||
      itemCode(a.fuelItemId).localeCompare(itemCode(b.fuelItemId), undefined, { numeric: true })
  );
}

function expenseTotals(from?: string, to?: string): { category: ExpenseCategory; total: number; count: number }[] {
  const approved = getExpenses().filter(
    (e) => e.status === "approved" && inRange(e.date, from, to)
  );
  return EXPENSE_CATEGORIES.map((category) => {
    const rows = approved.filter((e) => e.category === category);
    return {
      category,
      total: round2(rows.reduce((t, e) => t + e.amount, 0)),
      count: rows.length,
    };
  });
}

// ===== Generic CRUD helpers =====
// addX takes Omit<T, "id"> (code optional where the store can mint the
// next numeric code); updateX takes Partial<T> and ignores any id in
// the patch. Every mutation validates first and writes nothing on
// refusal (returns null).

function addRecord<T extends { id: string }>(
  key: string,
  current: T[],
  record: T
): T {
  writeCollection(key, [...current, record]);
  return record;
}

function updateRecord<T extends { id: string }>(
  key: string,
  current: T[],
  id: string,
  patch: Partial<T>
): T | null {
  const existing = current.find((x) => x.id === id);
  if (!existing) return null;
  const { id: _ignored, ...rest } = patch;
  const updated: T = { ...existing, ...rest, id: existing.id };
  writeCollection(key, current.map((x) => (x.id === id ? updated : x)));
  return updated;
}

function deleteRecord<T extends { id: string }>(
  key: string,
  current: T[],
  id: string
): T | null {
  const existing = current.find((x) => x.id === id);
  if (!existing) return null;
  writeCollection(key, current.filter((x) => x.id !== id));
  return existing;
}

// ===== DemoStore =====

export const DemoStore = {
  // ----- reactive pattern (kept from the previous store) -----
  subscribe,
  notify,
  getVersion(): number {
    return version;
  },
  /** Snapshot for useSyncExternalStore: the store version number. */
  getSnapshot(): number {
    return version;
  },

  // ----- getters -----
  getSites,
  getBoilers,
  getVendors,
  getFuelItems,
  getFuelEntries,
  getSteamEntries,
  getExpenses,
  getPayments,
  getAccounts,
  getWarehouseMovements,
  getStaff,
  getSalaryRecords,
  getWorkOrders,
  getUsers,
  getSettings,

  // ----- lookups (T | undefined) -----
  siteById,
  vendorById,
  fuelItemById,
  accountById,
  staffById,
  boilerById,

  // ----- active user (personal, never synced) -----
  getActiveUser(): AppUser | null {
    const users = getUsers();
    const activeId = storageGet(STORAGE_KEYS.ACTIVE_USER_ID);
    return users.find((u) => u.id === activeId) ?? users[0] ?? null;
  },
  setActiveUser(id: string): void {
    storageSet(STORAGE_KEYS.ACTIVE_USER_ID, id);
    notify();
  },

  // ----- pending queues -----
  pendingFuelEntries(): FuelEntry[] {
    return getFuelEntries().filter((e) => e.status === "pending");
  },
  pendingSteamEntries(): SteamEntry[] {
    return getSteamEntries().filter((e) => e.status === "pending");
  },
  pendingExpenses(): Expense[] {
    return getExpenses().filter((e) => e.status === "pending");
  },
  pendingCount(): number {
    return (
      this.pendingFuelEntries().length +
      this.pendingSteamEntries().length +
      this.pendingExpenses().length
    );
  },

  // ----- ledgers & balances (all derived; see header) -----
  vendorLedger,
  clientLedger,
  accountLedger,
  /** CR-positive: what we owe the vendor. */
  vendorBalance(vendorId: string): number {
    return signedClosing(vendorLedger(vendorId), "CR");
  },
  /** DB-positive: what the client owes us. */
  clientBalance(siteId: string): number {
    return signedClosing(clientLedger(siteId), "DB");
  },
  accountBalance(accountId: string): number {
    return signedClosing(accountLedger(accountId), "DB");
  },
  warehouseBalance,
  warehouseSummary,
  expenseTotals,

  // ----- fuel entries -----
  addFuelEntry(input: FuelEntryInput): FuelEntry | null {
    if (!isDateStr(input.date) || !isPos(input.qtyMonds)) return null;
    if (!input.vehicleNo.trim() || !input.enteredBy.trim()) return null;
    if (!vendorById(input.vendorId) || !siteById(input.siteId) || !fuelItemById(input.fuelItemId)) return null;
    const current = getFuelEntries();
    const entry: FuelEntry = {
      id: uid("fe"),
      entryNo: nextSeriesNo(current.map((e) => e.entryNo), "FE"),
      date: input.date,
      vendorId: input.vendorId,
      siteId: input.siteId,
      fuelItemId: input.fuelItemId,
      vehicleNo: input.vehicleNo.trim(),
      driverName: input.driverName ?? "",
      qtyMonds: round3(input.qtyMonds),
      ratePerMond: null,
      amount: null,
      status: "pending",
      enteredBy: input.enteredBy,
      enteredVia: input.enteredVia,
      receiptPhoto: input.receiptPhoto ?? null,
      voucherNo: null,
      approvedBy: null,
      approvedAt: null,
      rejectionReason: null,
      createdAt: new Date().toISOString(),
    };
    return addRecord(STORAGE_KEYS.FUEL_ENTRIES, current, entry);
  },

  /**
   * Approve a pending fuel load: set rate, amount = qty x rate, mint
   * the next PV voucher, and post the warehouse stock-in at the site.
   * Refuses (null, nothing written) when not pending or rate <= 0, so
   * approving twice can never double-post.
   */
  approveFuelEntry(id: string, ratePerMond: number, approvedBy: string): FuelEntry | null {
    if (!isPos(ratePerMond)) return null;
    const current = getFuelEntries();
    const entry = current.find((e) => e.id === id);
    if (!entry || entry.status !== "pending") return null;
    const approved: FuelEntry = {
      ...entry,
      ratePerMond,
      amount: round2(entry.qtyMonds * ratePerMond),
      status: "approved",
      voucherNo: nextSeriesNo(current.map((e) => e.voucherNo), "PV"),
      approvedBy,
      approvedAt: new Date().toISOString(),
      rejectionReason: null,
    };
    writeCollection(
      STORAGE_KEYS.FUEL_ENTRIES,
      current.map((e) => (e.id === id ? approved : e))
    );
    const movement: WarehouseMovement = {
      id: uid("wm"),
      date: entry.date,
      siteId: entry.siteId,
      fuelItemId: entry.fuelItemId,
      type: "in",
      qtyMonds: entry.qtyMonds,
      source: "fuel_entry",
      refId: entry.id,
      note: `Received — Vehicle #${entry.vehicleNo}`,
      enteredBy: approvedBy,
      createdAt: new Date().toISOString(),
    };
    writeCollection(STORAGE_KEYS.WAREHOUSE_MOVEMENTS, [
      ...getWarehouseMovements(),
      movement,
    ]);
    return approved;
  },

  rejectFuelEntry(id: string, reason: string, by: string): FuelEntry | null {
    const current = getFuelEntries();
    const entry = current.find((e) => e.id === id);
    if (!entry || entry.status !== "pending") return null;
    const rejected: FuelEntry = {
      ...entry,
      status: "rejected",
      rejectionReason: reason,
      approvedBy: by,
    };
    writeCollection(
      STORAGE_KEYS.FUEL_ENTRIES,
      current.map((e) => (e.id === id ? rejected : e))
    );
    return rejected;
  },

  /** Only pending/rejected entries can be deleted; approved = ledger integrity. */
  deleteFuelEntry(id: string): FuelEntry | null {
    const entry = getFuelEntries().find((e) => e.id === id);
    if (!entry || entry.status === "approved") return null;
    return deleteRecord(STORAGE_KEYS.FUEL_ENTRIES, getFuelEntries(), id);
  },

  // ----- steam entries -----
  addSteamEntry(input: SteamEntryInput): SteamEntry | null {
    if (!isDateStr(input.date) || !isPos(input.tons)) return null;
    if (!siteById(input.siteId)) return null;
    if (input.boilerId && !boilerById(input.boilerId)) return null;
    const current = getSteamEntries();
    const entry: SteamEntry = {
      id: uid("se"),
      entryNo: nextSeriesNo(current.map((e) => e.entryNo), "SE"),
      date: input.date,
      siteId: input.siteId,
      boilerId: input.boilerId ?? null,
      shift: input.shift,
      tons: round3(input.tons),
      ratePerTon: null,
      amount: null,
      status: "pending",
      enteredBy: input.enteredBy,
      enteredVia: input.enteredVia,
      voucherNo: null,
      approvedBy: null,
      approvedAt: null,
      rejectionReason: null,
      createdAt: new Date().toISOString(),
    };
    return addRecord(STORAGE_KEYS.STEAM_ENTRIES, current, entry);
  },

  approveSteamEntry(id: string, ratePerTon: number, by: string): SteamEntry | null {
    if (!isPos(ratePerTon)) return null;
    const current = getSteamEntries();
    const entry = current.find((e) => e.id === id);
    if (!entry || entry.status !== "pending") return null;
    const approved: SteamEntry = {
      ...entry,
      ratePerTon,
      amount: round2(entry.tons * ratePerTon),
      status: "approved",
      voucherNo: nextSeriesNo(current.map((e) => e.voucherNo), "SV"),
      approvedBy: by,
      approvedAt: new Date().toISOString(),
      rejectionReason: null,
    };
    writeCollection(
      STORAGE_KEYS.STEAM_ENTRIES,
      current.map((e) => (e.id === id ? approved : e))
    );
    return approved;
  },

  rejectSteamEntry(id: string, reason: string, by: string): SteamEntry | null {
    const current = getSteamEntries();
    const entry = current.find((e) => e.id === id);
    if (!entry || entry.status !== "pending") return null;
    const rejected: SteamEntry = {
      ...entry,
      status: "rejected",
      rejectionReason: reason,
      approvedBy: by,
    };
    writeCollection(
      STORAGE_KEYS.STEAM_ENTRIES,
      current.map((e) => (e.id === id ? rejected : e))
    );
    return rejected;
  },

  deleteSteamEntry(id: string): SteamEntry | null {
    const entry = getSteamEntries().find((e) => e.id === id);
    if (!entry || entry.status === "approved") return null;
    return deleteRecord(STORAGE_KEYS.STEAM_ENTRIES, getSteamEntries(), id);
  },

  // ----- expenses -----
  addExpense(input: ExpenseInput): Expense | null {
    if (!isDateStr(input.date) || !isPos(input.amount)) return null;
    if (!siteById(input.siteId)) return null;
    if (!EXPENSE_CATEGORIES.includes(input.category)) return null;
    if (input.staffId && !staffById(input.staffId)) return null;
    const current = getExpenses();
    // App entries always wait for approval; admin may post approved.
    const status: EntryStatus =
      input.enteredVia === "admin" && input.status === "approved"
        ? "approved"
        : "pending";
    const expense: Expense = {
      id: uid("ex"),
      entryNo: nextSeriesNo(current.map((e) => e.entryNo), "EX"),
      date: input.date,
      siteId: input.siteId,
      category: input.category,
      amount: round2(input.amount),
      note: input.note,
      enteredBy: input.enteredBy,
      enteredVia: input.enteredVia,
      status,
      photo: input.photo ?? null,
      paidFrom: input.paidFrom,
      staffId: input.staffId ?? null,
      approvedBy: status === "approved" ? input.enteredBy : null,
      rejectionReason: null,
      createdAt: new Date().toISOString(),
    };
    return addRecord(STORAGE_KEYS.EXPENSES, current, expense);
  },

  approveExpense(id: string, by: string): Expense | null {
    const current = getExpenses();
    const expense = current.find((e) => e.id === id);
    if (!expense || expense.status !== "pending") return null;
    const approved: Expense = {
      ...expense,
      status: "approved",
      approvedBy: by,
      rejectionReason: null,
    };
    writeCollection(
      STORAGE_KEYS.EXPENSES,
      current.map((e) => (e.id === id ? approved : e))
    );
    return approved;
  },

  rejectExpense(id: string, reason: string, by: string): Expense | null {
    const current = getExpenses();
    const expense = current.find((e) => e.id === id);
    if (!expense || expense.status !== "pending") return null;
    const rejected: Expense = {
      ...expense,
      status: "rejected",
      rejectionReason: reason,
      approvedBy: by,
    };
    writeCollection(
      STORAGE_KEYS.EXPENSES,
      current.map((e) => (e.id === id ? rejected : e))
    );
    return rejected;
  },

  deleteExpense(id: string): Expense | null {
    const expense = getExpenses().find((e) => e.id === id);
    if (!expense || expense.status === "approved") return null;
    return deleteRecord(STORAGE_KEYS.EXPENSES, getExpenses(), id);
  },

  // ----- payments / receipts -----
  /**
   * Record a money movement. Voucher series: CP for vendor_payment /
   * other_out, CR for client_receipt / other_in. Cheque number is
   * required for bank accounts (cash may omit it). The same record
   * posts to the party ledger and the account ledger, so both move
   * by the same amount by construction.
   */
  addPayment(input: PaymentInput): Payment | null {
    if (!isDateStr(input.date) || !isPos(input.amount)) return null;
    const account = accountById(input.accountId);
    if (!account) return null;
    const chequeNo = input.chequeNo?.trim() ? input.chequeNo.trim() : null;
    if (account.kind === "bank" && !chequeNo) return null;
    let partyName = input.partyName?.trim() ?? "";
    if (input.partyType === "vendor") {
      const vendor = input.partyId ? vendorById(input.partyId) : undefined;
      if (!vendor) return null;
      partyName = partyName || vendor.name;
    } else if (input.partyType === "client") {
      const site = input.partyId ? siteById(input.partyId) : undefined;
      if (!site) return null;
      partyName = partyName || site.name;
    } else if (!partyName) {
      return null;
    }
    const current = getPayments();
    const isOut = input.kind === "vendor_payment" || input.kind === "other_out";
    const payment: Payment = {
      id: uid("pay"),
      date: input.date,
      kind: input.kind,
      partyType: input.partyType,
      partyId: input.partyId ?? null,
      partyName,
      accountId: input.accountId,
      chequeNo,
      amount: round2(input.amount),
      note: input.note ?? "",
      voucherNo: nextSeriesNo(current.map((p) => p.voucherNo), isOut ? "CP" : "CR"),
      enteredBy: input.enteredBy,
      createdAt: new Date().toISOString(),
    };
    return addRecord(STORAGE_KEYS.PAYMENTS, current, payment);
  },

  // ----- warehouse dispatch / consumption -----
  addWarehouseOut(input: WarehouseOutInput): WarehouseMovement | null {
    if (!isDateStr(input.date) || !isPos(input.qtyMonds)) return null;
    if (!siteById(input.siteId) || !fuelItemById(input.fuelItemId)) return null;
    const qty = round3(input.qtyMonds);
    if (qty > warehouseBalance(input.siteId, input.fuelItemId) + 1e-9) return null;
    const movement: WarehouseMovement = {
      id: uid("wm"),
      date: input.date,
      siteId: input.siteId,
      fuelItemId: input.fuelItemId,
      type: "out",
      qtyMonds: qty,
      source: input.source ?? "consumption",
      refId: null,
      note: input.note ?? "Boiler consumption",
      enteredBy: input.enteredBy,
      createdAt: new Date().toISOString(),
    };
    return addRecord(STORAGE_KEYS.WAREHOUSE_MOVEMENTS, getWarehouseMovements(), movement);
  },

  // ----- vendors / sites / boilers -----
  addVendor(input: VendorInput): Vendor | null {
    if (!input.name.trim()) return null;
    if (!Number.isFinite(input.openingBalance) || !isDateStr(input.openingDate)) return null;
    const current = getVendors();
    const code = input.code?.trim() || nextCode(current.map((v) => v.code));
    if (current.some((v) => v.code === code)) return null;
    return addRecord(STORAGE_KEYS.VENDORS, current, {
      ...input, id: uid("ven"), code, name: input.name.trim(),
    });
  },
  updateVendor(id: string, patch: Partial<Vendor>): Vendor | null {
    if (patch.name !== undefined && !patch.name.trim()) return null;
    if (patch.openingBalance !== undefined && !Number.isFinite(patch.openingBalance)) return null;
    if (patch.openingDate !== undefined && !isDateStr(patch.openingDate)) return null;
    if (
      patch.code !== undefined &&
      getVendors().some((v) => v.id !== id && v.code === patch.code)
    ) return null;
    return updateRecord(STORAGE_KEYS.VENDORS, getVendors(), id, patch);
  },

  addSite(input: SiteInput): Site | null {
    if (!input.name.trim()) return null;
    if (!Number.isFinite(input.openingBalance) || !isDateStr(input.openingDate)) return null;
    if (!isNonNeg(input.steamRatePerTon)) return null;
    const current = getSites();
    const code = input.code?.trim() || nextCode(current.map((x) => x.code));
    if (current.some((x) => x.code === code)) return null;
    return addRecord(STORAGE_KEYS.SITES, current, {
      ...input, id: uid("site"), code, name: input.name.trim(),
    });
  },
  updateSite(id: string, patch: Partial<Site>): Site | null {
    if (patch.name !== undefined && !patch.name.trim()) return null;
    if (patch.openingBalance !== undefined && !Number.isFinite(patch.openingBalance)) return null;
    if (patch.openingDate !== undefined && !isDateStr(patch.openingDate)) return null;
    if (patch.steamRatePerTon !== undefined && !isNonNeg(patch.steamRatePerTon)) return null;
    if (
      patch.code !== undefined &&
      getSites().some((x) => x.id !== id && x.code === patch.code)
    ) return null;
    return updateRecord(STORAGE_KEYS.SITES, getSites(), id, patch);
  },

  addBoiler(input: BoilerInput): Boiler | null {
    if (!input.model.trim() || !siteById(input.siteId)) return null;
    const current = getBoilers();
    const code = input.code?.trim() || `BLR-${String(current.length + 1).padStart(2, "0")}`;
    if (current.some((b) => b.code === code)) return null;
    return addRecord(STORAGE_KEYS.BOILERS, current, {
      ...input, id: uid("blr"), code,
    });
  },
  updateBoiler(id: string, patch: Partial<Boiler>): Boiler | null {
    if (patch.siteId !== undefined && !siteById(patch.siteId)) return null;
    if (
      patch.code !== undefined &&
      getBoilers().some((b) => b.id !== id && b.code === patch.code)
    ) return null;
    return updateRecord(STORAGE_KEYS.BOILERS, getBoilers(), id, patch);
  },

  // ----- fuel items / accounts (settings CRUD) -----
  /** Refuses duplicate code or duplicate name (case-insensitive). */
  addFuelItem(input: FuelItemInput): FuelItem | null {
    const name = input.name.trim();
    if (!name) return null;
    const current = getFuelItems();
    const code = input.code?.trim() || nextCode(current.map((x) => x.code));
    if (current.some((x) => x.code === code)) return null;
    if (current.some((x) => x.name.toLowerCase() === name.toLowerCase())) return null;
    return addRecord(STORAGE_KEYS.FUEL_ITEMS, current, { id: uid("item"), code, name });
  },
  updateFuelItem(id: string, patch: Partial<FuelItem>): FuelItem | null {
    const current = getFuelItems();
    if (patch.name !== undefined) {
      const name = patch.name.trim();
      if (!name) return null;
      if (current.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) return null;
    }
    if (
      patch.code !== undefined &&
      current.some((x) => x.id !== id && x.code === patch.code)
    ) return null;
    return updateRecord(STORAGE_KEYS.FUEL_ITEMS, current, id, patch);
  },

  addAccount(input: AccountInput): MoneyAccount | null {
    if (!input.name.trim()) return null;
    if (!Number.isFinite(input.openingBalance) || !isDateStr(input.openingDate)) return null;
    const current = getAccounts();
    const code = input.code?.trim() || nextCode(current.map((a) => a.code));
    if (current.some((a) => a.code === code)) return null;
    return addRecord(STORAGE_KEYS.ACCOUNTS, current, {
      ...input, id: uid("acc"), code, name: input.name.trim(),
    });
  },
  /** Opening-balance/date edits for Settings; also accepts Partial<MoneyAccount>. */
  updateAccount(id: string, patch: Partial<MoneyAccount>): MoneyAccount | null {
    if (patch.openingBalance !== undefined && !Number.isFinite(patch.openingBalance)) return null;
    if (patch.openingDate !== undefined && !isDateStr(patch.openingDate)) return null;
    if (patch.name !== undefined && !patch.name.trim()) return null;
    if (
      patch.code !== undefined &&
      getAccounts().some((a) => a.id !== id && a.code === patch.code)
    ) return null;
    return updateRecord(STORAGE_KEYS.ACCOUNTS, getAccounts(), id, patch);
  },

  // ----- staff & salary -----
  addStaff(input: StaffInput): StaffMember | null {
    if (!input.name.trim() || !siteById(input.siteId)) return null;
    if (!isNonNeg(input.monthlySalary)) return null;
    return addRecord(STORAGE_KEYS.STAFF, getStaff(), {
      ...input, id: uid("stf"), name: input.name.trim(),
    });
  },
  updateStaff(id: string, patch: Partial<StaffMember>): StaffMember | null {
    if (patch.siteId !== undefined && !siteById(patch.siteId)) return null;
    if (patch.monthlySalary !== undefined && !isNonNeg(patch.monthlySalary)) return null;
    if (patch.name !== undefined && !patch.name.trim()) return null;
    return updateRecord(STORAGE_KEYS.STAFF, getStaff(), id, patch);
  },

  addSalaryRecord(input: SalaryRecordInput): SalaryRecord | null {
    if (!staffById(input.staffId)) return null;
    if (!/^\d{4}-\d{2}$/.test(input.month) || !isNonNeg(input.amount)) return null;
    const current = getSalaryRecords();
    if (current.some((r) => r.staffId === input.staffId && r.month === input.month)) return null;
    return addRecord(STORAGE_KEYS.SALARY_RECORDS, current, {
      id: uid("sal"),
      staffId: input.staffId,
      month: input.month,
      amount: round2(input.amount),
      status: "pending",
      paidDate: null,
      paidBy: null,
    });
  },

  /**
   * Return the staff member's salary record for the month, creating a
   * pending one at their current monthlySalary if none exists yet.
   * Null only when the staff member (or month format) is invalid.
   */
  ensureSalaryRecord(staffId: string, month: string): SalaryRecord | null {
    const member = staffById(staffId);
    if (!member || !/^\d{4}-\d{2}$/.test(month)) return null;
    const existing = getSalaryRecords().find(
      (r) => r.staffId === staffId && r.month === month
    );
    if (existing) return existing;
    return this.addSalaryRecord({ staffId, month, amount: member.monthlySalary });
  },

  /** Paid salary posts as a cash-out line in the cash account ledger. */
  markSalaryPaid(id: string, paidBy: string, date: string): SalaryRecord | null {
    if (!isDateStr(date)) return null;
    const current = getSalaryRecords();
    const record = current.find((r) => r.id === id);
    if (!record || record.status === "paid") return null;
    const paid: SalaryRecord = { ...record, status: "paid", paidDate: date, paidBy };
    writeCollection(
      STORAGE_KEYS.SALARY_RECORDS,
      current.map((r) => (r.id === id ? paid : r))
    );
    return paid;
  },

  // ----- work orders -----
  addWorkOrder(input: WorkOrderInput): WorkOrder | null {
    if (!input.title.trim() || !siteById(input.siteId)) return null;
    if (input.boilerId && !boilerById(input.boilerId)) return null;
    if (!isDateStr(input.date) || !isNonNeg(input.cost)) return null;
    return addRecord(STORAGE_KEYS.WORK_ORDERS, getWorkOrders(), {
      ...input, id: uid("wo"), title: input.title.trim(),
    });
  },
  updateWorkOrder(id: string, patch: Partial<WorkOrder>): WorkOrder | null {
    if (patch.siteId !== undefined && !siteById(patch.siteId)) return null;
    if (patch.title !== undefined && !patch.title.trim()) return null;
    return updateRecord(STORAGE_KEYS.WORK_ORDERS, getWorkOrders(), id, patch);
  },
  deleteWorkOrder(id: string): WorkOrder | null {
    return deleteRecord(STORAGE_KEYS.WORK_ORDERS, getWorkOrders(), id);
  },

  // ----- users & settings -----
  addUser(input: UserInput): AppUser | null {
    if (!input.name.trim()) return null;
    if (input.siteId && !siteById(input.siteId)) return null;
    return addRecord(STORAGE_KEYS.USERS, getUsers(), {
      ...input, id: uid("usr"), name: input.name.trim(),
    });
  },
  updateUser(id: string, patch: Partial<AppUser>): AppUser | null {
    if (patch.siteId !== undefined && patch.siteId !== null && !siteById(patch.siteId)) return null;
    if (patch.name !== undefined && !patch.name.trim()) return null;
    return updateRecord(STORAGE_KEYS.USERS, getUsers(), id, patch);
  },
  /** Refuses to delete the active user (this device's signed-in view). */
  deleteUser(id: string): AppUser | null {
    if (storageGet(STORAGE_KEYS.ACTIVE_USER_ID) === id) return null;
    if (this.getActiveUser()?.id === id) return null;
    return deleteRecord(STORAGE_KEYS.USERS, getUsers(), id);
  },

  updateSettings(patch: Partial<AppSettings>): AppSettings | null {
    if (patch.companyName !== undefined && !patch.companyName.trim()) return null;
    const next: AppSettings = { ...getSettings(), ...patch };
    writeCollection(STORAGE_KEYS.SETTINGS, next);
    return next;
  },

  // ----- reset -----
  /** Factory reset: every collection back to seed, for everyone (sync). */
  resetDemo(): void {
    const RESET_MAP: Array<[string, unknown]> = [
      [STORAGE_KEYS.SITES, INITIAL_SITES],
      [STORAGE_KEYS.BOILERS, INITIAL_BOILERS],
      [STORAGE_KEYS.VENDORS, INITIAL_VENDORS],
      [STORAGE_KEYS.FUEL_ITEMS, INITIAL_FUEL_ITEMS],
      [STORAGE_KEYS.FUEL_ENTRIES, INITIAL_FUEL_ENTRIES],
      [STORAGE_KEYS.STEAM_ENTRIES, INITIAL_STEAM_ENTRIES],
      [STORAGE_KEYS.EXPENSES, INITIAL_EXPENSES],
      [STORAGE_KEYS.PAYMENTS, INITIAL_PAYMENTS],
      [STORAGE_KEYS.ACCOUNTS, INITIAL_ACCOUNTS],
      [STORAGE_KEYS.WAREHOUSE_MOVEMENTS, INITIAL_WAREHOUSE_MOVEMENTS],
      [STORAGE_KEYS.STAFF, INITIAL_STAFF],
      [STORAGE_KEYS.SALARY_RECORDS, INITIAL_SALARY_RECORDS],
      [STORAGE_KEYS.WORK_ORDERS, INITIAL_WORK_ORDERS],
      [STORAGE_KEYS.USERS, INITIAL_USERS],
      [STORAGE_KEYS.SETTINGS, INITIAL_SETTINGS],
    ];
    for (const [key, initial] of RESET_MAP) {
      storageSet(key, JSON.stringify(initial));
    }
    storageSet(STORAGE_KEYS.ACTIVE_USER_ID, INITIAL_USERS[0]?.id ?? "usr-admin");
    notify();
    // Propagate the reset to the shared server state (all users/devices).
    if (sharedResetHandler) sharedResetHandler();
  },
  /** Back-compat alias for the previous store's reset name. */
  resetStore(): void {
    this.resetDemo();
  },
};

// Shared live sync lives in ./demo-store-sync.ts. It is started once
// from here (this module is imported by every surface — console and
// field app), and its status helpers are re-exported so existing
// imports from "../demo-store" keep working.
export { getSyncStatus, subscribeSyncStatus } from "./demo-store-sync";
export type { SyncStatus } from "./demo-store-sync";

if (typeof window !== "undefined") {
  startSharedSync();
}
