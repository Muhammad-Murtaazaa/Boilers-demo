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
export type SeriesPrefix = "FE" | "SE" | "EX" | "PV" | "SV" | "CP" | "CR";
export interface AppSettings {
  companyName: string;
  /** Persisted high-water marks per entry/voucher series, so a number
   *  is never reissued after its record is deleted. Optional: live
   *  settings saved before counters existed simply have none, and the
   *  next number then defaults from the current series maximum. */
  counters?: Partial<Record<SeriesPrefix, number>>;
}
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
export interface WarehouseTransferInput {
  date: string; fromSiteId: string; toSiteId: string; fuelItemId: string;
  qtyMonds: number; note?: string; enteredBy: string;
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
  // Read-your-writes: a value whose localStorage write failed (quota)
  // lives in memoryFallback and is newer than the stale local copy,
  // so it wins. Sync clears the entry when it later lands a server
  // copy in localStorage (__clearMemoryFallback).
  const memory = memoryFallback.get(key);
  if (memory !== undefined) return memory;
  if (canUseLocalStorage()) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Persist a value. Returns false only when localStorage exists but
 * the write failed (quota/blocked): the value is kept in
 * memoryFallback so getters + the sync engine's quota capture still
 * see it, but callers must not claim durable success. With no
 * localStorage at all (SSR/harness) memory IS the store, so true.
 */
function storageSet(key: string, value: string): boolean {
  if (canUseLocalStorage()) {
    try {
      localStorage.setItem(key, value);
      memoryFallback.delete(key);
      return true;
    } catch {
      memoryFallback.set(key, value);
      return false;
    }
  }
  memoryFallback.set(key, value);
  return true;
}

/** Sync landed a server copy in localStorage: stop shadowing it. */
export function __clearMemoryFallback(key: string): void {
  memoryFallback.delete(key);
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Read a collection, seeding localStorage with the factory default on
 * first read. Shape-validated (audit E3): a malformed synced/local
 * value ({}, null, 123, "hello", [null], unparseable) must never crash
 * a getter or spread into garbage records — it falls back to the seed
 * for that collection and the stored value is repaired. Inside an
 * otherwise valid array, null/non-object records are filtered out; an
 * array whose records are ALL invalid is treated as malformed (seed),
 * while a genuinely empty array stays empty.
 */
function readCollection<T>(key: string, initial: T): T {
  const saved = storageGet(key);
  if (saved === null) {
    storageSet(key, JSON.stringify(initial));
    return initial;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(saved);
  } catch {
    storageSet(key, JSON.stringify(initial));
    return initial;
  }
  if (Array.isArray(initial)) {
    if (!Array.isArray(parsed)) {
      storageSet(key, JSON.stringify(initial));
      return initial;
    }
    const records = parsed.filter(isPlainObject);
    if (parsed.length > 0 && records.length === 0) {
      storageSet(key, JSON.stringify(initial));
      return initial;
    }
    if (records.length !== parsed.length) {
      storageSet(key, JSON.stringify(records));
    }
    return records as T;
  }
  // Settings (the only non-array collection): must be a plain object;
  // seed defaults fill any missing/garbled fields (e.g. companyName).
  if (!isPlainObject(parsed)) {
    storageSet(key, JSON.stringify(initial));
    return initial;
  }
  const merged: Record<string, unknown> = {
    ...(initial as Record<string, unknown>),
    ...parsed,
  };
  if (typeof merged.companyName !== "string" || !merged.companyName.trim()) {
    merged.companyName = (initial as Record<string, unknown>).companyName;
  }
  if (merged.counters !== undefined && !isPlainObject(merged.counters)) {
    delete merged.counters;
  }
  return merged as T;
}

function writeCollection(key: string, value: unknown): boolean {
  const persisted = storageSet(key, JSON.stringify(value));
  // Notify either way: on quota failure the memory copy is what
  // getters now return, and subscribers (incl. sync push) must see it.
  notify();
  return persisted;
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
// Sane finite maxima: far above any real load/rate/amount in this
// business, far below overflow. Anything beyond is refused, never
// stored as an Infinity/huge amount.
const MAX_QTY = 1e6; // Monds or tons per entry
const MAX_RATE = 1e7; // Rs per Mond / per ton
const MAX_AMOUNT = 1e12; // Rs per payment/expense/approved amount/opening
const MAX_NAME = 200;
const MAX_NOTE = 1000;
const MAX_PHOTO_CHARS = 600_000;
/** Real calendar date (2026-02-31 / 2026-13-01 refused), not just shape. */
const isDateStr = (d: string): boolean => {
  if (typeof d !== "string") return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), day = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, day));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === day;
};
const isMonthStr = (m: string): boolean =>
  typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
/** Today in Asia/Karachi (all ERP dates are PKT), as yyyy-mm-dd. */
const todayPKT = (): string => {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }
};
/** Real calendar date, not in the future (PKT). Entries, payments,
 *  expenses, steam, warehouse movements and opening dates are records
 *  of things that already happened — a future date is a typo. */
const isPastOrTodayDate = (d: string): boolean => isDateStr(d) && d <= todayPKT();
/** Non-empty (after trim) string within a length cap. */
const isShortStr = (v: unknown, max: number = MAX_NAME): v is string =>
  typeof v === "string" && v.trim().length > 0 && v.trim().length <= max;
/** Optional string within a length cap (undefined/null/empty allowed). */
const isOptStr = (v: unknown, max: number): boolean =>
  v === undefined || v === null || (typeof v === "string" && v.length <= max);
const isValidPhoto = (v: unknown): boolean =>
  v === undefined || v === null ||
  (typeof v === "string" && v.length <= MAX_PHOTO_CHARS &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v));
const isEnteredVia = (v: unknown): boolean => v === "app" || v === "admin";
/** Whitelist-copy only the named fields of a patch (unknown fields from
 *  JS callers / corrupted shared state must never persist). */
function pick<T extends object>(patch: Partial<T>, keys: readonly (keyof T)[]): Partial<T> {
  const out: Partial<T> = {};
  for (const k of keys) if (patch[k] !== undefined) out[k] = patch[k];
  return out;
}
/** Codes are unique case-insensitively ("ABC" and "abc" are one code). */
const sameCode = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();
const inRange = (date: string, from?: string, to?: string): boolean =>
  (!from || date >= from) && (!to || date <= to);

let uidCounter = 0;
function uid(prefix: string): string {
  uidCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidCounter.toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;
}

/**
 * Next number in a series like FE-1046 / PV-1043. High-water mark is
 * persisted in settings.counters so deleting the highest record never
 * causes its number to be reissued; when no counter is stored yet
 * (live settings predate counters) it defaults from the existing max.
 * Callers must validate first: minting burns the number.
 */
function nextSeriesNo(existing: (string | null)[], prefix: SeriesPrefix): string {
  let max = 1000;
  for (const v of existing) {
    if (!v) continue;
    const m = new RegExp(`^${prefix}-(\\d+)$`).exec(v);
    if (m) max = Math.max(max, parseInt(m[1] as string, 10));
  }
  const settings = getSettings();
  const stored = settings.counters?.[prefix];
  if (typeof stored === "number" && Number.isFinite(stored)) {
    max = Math.max(max, Math.floor(stored));
  }
  const next = max + 1;
  storageSet(
    STORAGE_KEYS.SETTINGS,
    JSON.stringify({ ...settings, counters: { ...settings.counters, [prefix]: next } })
  );
  return `${prefix}-${next}`;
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
  isOpening?: boolean;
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
    isOpening: true,
  };
  // Opening line is pinned first regardless of entry dates: an entry
  // backdated before openingDate still posts after the opening balance,
  // so the running balance always starts from opening.
  const sorted = [openingLine, ...rawLines].sort(
    (a, b) =>
      Number(b.isOpening ?? false) - Number(a.isOpening ?? false) ||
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
    // Range entirely before the opening date: nothing existed yet, so
    // closing is 0 — the opening amount must not leak into it.
    closingBalance = last ? last.balance : 0;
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
    else {
      const base = p.note ? `${p.partyName} — ${p.note}` : p.partyName;
      particular = p.chequeNo ? `CHQ#(${p.chequeNo}) ${base}` : base;
    }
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
          // Unique per staff member (SAL 2026-11-01), not just per month.
          voucherNo: `SAL ${r.month}-${r.staffId.split("-").pop() ?? r.staffId}`,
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

/**
 * Balance of the (single) account of a kind that expenses/salaries post
 * to, or null when no such account exists. Used to refuse postings that
 * would silently drive bank/cash below zero. NOTE: with a second bank
 * or cash account, expense/salary posting still goes to the FIRST
 * account of the kind (see accountLedger isKindAccount) — the second
 * account only ever moves via explicit payments naming it.
 */
function kindAccountBalance(kind: "bank" | "cash"): number | null {
  const account = getAccounts().find((a) => a.kind === kind);
  if (!account) return null;
  return signedClosing(accountLedger(account.id), "DB");
}
const wouldOverdraw = (balance: number, amount: number): boolean =>
  round2(balance - amount) < 0;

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

/**
 * True when dispatching `qty` on `date` would drive the site/item stock
 * negative in date order (same-day ins before outs, matching ledger
 * priority) at that date or any later date.
 */
function warehouseOutWouldGoNegative(
  siteId: string, fuelItemId: string, date: string, qty: number
): boolean {
  const movements = getWarehouseMovements()
    .filter((m) => m.siteId === siteId && m.fuelItemId === fuelItemId)
    .sort((a, b) =>
      a.date.localeCompare(b.date) ||
      (a.type === "in" ? 0 : 1) - (b.type === "in" ? 0 : 1));
  let running = 0;
  let inserted = false;
  for (const m of movements) {
    if (!inserted && (m.date > date || (m.date === date && m.type === "out"))) {
      running = round3(running - qty);
      inserted = true;
      if (running < -1e-9) return true;
    }
    running = round3(running + (m.type === "in" ? m.qtyMonds : -m.qtyMonds));
    if (inserted && running < -1e-9) return true;
  }
  return !inserted && round3(running - qty) < -1e-9;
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
): T | null {
  // Persist failure (storage full) refuses: never hand back a record
  // as saved when it only exists in this tab's memory.
  return writeCollection(key, [...current, record]) ? record : null;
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
  return writeCollection(key, current.map((x) => (x.id === id ? updated : x)))
    ? updated
    : null;
}

function deleteRecord<T extends { id: string }>(
  key: string,
  current: T[],
  id: string
): T | null {
  const existing = current.find((x) => x.id === id);
  if (!existing) return null;
  return writeCollection(key, current.filter((x) => x.id !== id))
    ? existing
    : null;
}

/**
 * Dual foreman truth, resolved sync-on-save: the assigned Foreman
 * AppUser is the source of truth, Site.foremanName/foremanPhone is the
 * display copy (boilers/payroll/field-home read the site text). Called
 * after a Foreman user is added/edited/deleted so the site copy always
 * follows; with no foreman left at the site the copy is cleared.
 * `preferred` (the just-saved user) wins when a site has several foremen.
 */
function syncSiteForeman(siteId: string | null, preferred?: AppUser): void {
  if (!siteId) return;
  const site = siteById(siteId);
  if (!site) return;
  const candidates = getUsers().filter(
    (u) => u.role === "Foreman" && u.siteId === siteId
  );
  // With several foremen at a site, keep showing the one already
  // displayed (name match) unless the just-saved user is preferred.
  const foreman =
    preferred && preferred.role === "Foreman" && preferred.siteId === siteId
      ? preferred
      : candidates.find((u) => u.name === site.foremanName) ?? candidates[0];
  const foremanName = foreman?.name ?? "";
  const foremanPhone = foreman?.phone ?? "";
  if (site.foremanName !== foremanName || site.foremanPhone !== foremanPhone) {
    updateRecord(STORAGE_KEYS.SITES, getSites(), siteId, { foremanName, foremanPhone });
  }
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
    // Fresh device (no stored id): default to the first user (seed Admin).
    if (!activeId) return users[0] ?? null;
    const found = users.find((u) => u.id === activeId);
    if (found) return found;
    // Stored id points at a deleted user: NEVER silently fall back to
    // users[0] (Admin). Return a synthetic locked user so every role
    // gate denies until a real user is picked again.
    return { id: "locked", name: "No access", role: "Foreman", siteId: null, phone: "" };
  },
  /** Refuses unknown ids. Returns whether the switch happened. */
  setActiveUser(id: string): boolean {
    if (!getUsers().some((u) => u.id === id)) return false;
    const persisted = storageSet(STORAGE_KEYS.ACTIVE_USER_ID, id);
    notify();
    return persisted;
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
    if (!isPastOrTodayDate(input.date)) return null;
    // Validate after rounding: 0.0001 Monds would store a 0-qty entry.
    if (!isPos(input.qtyMonds) || input.qtyMonds > MAX_QTY || round3(input.qtyMonds) <= 0) return null;
    if (!isShortStr(input.vehicleNo) || !isShortStr(input.enteredBy)) return null;
    if (!isOptStr(input.driverName, MAX_NAME) || !isEnteredVia(input.enteredVia)) return null;
    if (!isValidPhoto(input.receiptPhoto)) return null;
    const vendor = vendorById(input.vendorId);
    const site = siteById(input.siteId);
    if (!vendor || vendor.status !== "active") return null;
    if (!site || site.status !== "active") return null;
    if (!fuelItemById(input.fuelItemId)) return null;
    const current = getFuelEntries();
    const entry: FuelEntry = {
      id: uid("fe"),
      entryNo: nextSeriesNo(current.map((e) => e.entryNo), "FE"),
      date: input.date,
      vendorId: input.vendorId,
      siteId: input.siteId,
      fuelItemId: input.fuelItemId,
      vehicleNo: input.vehicleNo.trim(),
      driverName: input.driverName?.trim() ?? "",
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
    if (!isPos(ratePerMond) || ratePerMond > MAX_RATE || !isShortStr(approvedBy)) return null;
    const current = getFuelEntries();
    const entry = current.find((e) => e.id === id);
    if (!entry || entry.status !== "pending") return null;
    const amount = round2(entry.qtyMonds * ratePerMond);
    // Overflow / cap / rounds-to-zero amounts are refused, never posted.
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) return null;
    const approved: FuelEntry = {
      ...entry,
      ratePerMond,
      amount,
      status: "approved",
      voucherNo: nextSeriesNo(current.map((e) => e.voucherNo), "PV"),
      approvedBy,
      approvedAt: new Date().toISOString(),
      rejectionReason: null,
    };
    if (
      !writeCollection(
        STORAGE_KEYS.FUEL_ENTRIES,
        current.map((e) => (e.id === id ? approved : e))
      )
    ) {
      return null;
    }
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
    return writeCollection(STORAGE_KEYS.WAREHOUSE_MOVEMENTS, [
      ...getWarehouseMovements(),
      movement,
    ])
      ? approved
      : null;
  },

  rejectFuelEntry(id: string, reason: string, by: string): FuelEntry | null {
    if (!isShortStr(reason, MAX_NOTE) || !isShortStr(by)) return null;
    const current = getFuelEntries();
    const entry = current.find((e) => e.id === id);
    if (!entry || entry.status !== "pending") return null;
    const rejected: FuelEntry = {
      ...entry,
      status: "rejected",
      rejectionReason: reason.trim(),
      approvedBy: by,
    };
    return writeCollection(
      STORAGE_KEYS.FUEL_ENTRIES,
      current.map((e) => (e.id === id ? rejected : e))
    )
      ? rejected
      : null;
  },

  /** Only pending/rejected entries can be deleted; approved = ledger integrity. */
  deleteFuelEntry(id: string): FuelEntry | null {
    const entry = getFuelEntries().find((e) => e.id === id);
    if (!entry || entry.status === "approved") return null;
    return deleteRecord(STORAGE_KEYS.FUEL_ENTRIES, getFuelEntries(), id);
  },

  // ----- steam entries -----
  addSteamEntry(input: SteamEntryInput): SteamEntry | null {
    if (!isPastOrTodayDate(input.date)) return null;
    if (!isPos(input.tons) || input.tons > MAX_QTY || round3(input.tons) <= 0) return null;
    if (!["Morning", "Evening", "Night"].includes(input.shift)) return null;
    if (!isEnteredVia(input.enteredVia) || !isShortStr(input.enteredBy)) return null;
    const site = siteById(input.siteId);
    if (!site || site.status !== "active") return null;
    if (input.boilerId) {
      const boiler = boilerById(input.boilerId);
      // Boiler must exist AND belong to the entry's site.
      if (!boiler || boiler.siteId !== input.siteId) return null;
    }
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
    if (!isPos(ratePerTon) || ratePerTon > MAX_RATE || !isShortStr(by)) return null;
    const current = getSteamEntries();
    const entry = current.find((e) => e.id === id);
    if (!entry || entry.status !== "pending") return null;
    const amount = round2(entry.tons * ratePerTon);
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) return null;
    const approved: SteamEntry = {
      ...entry,
      ratePerTon,
      amount,
      status: "approved",
      voucherNo: nextSeriesNo(current.map((e) => e.voucherNo), "SV"),
      approvedBy: by,
      approvedAt: new Date().toISOString(),
      rejectionReason: null,
    };
    return writeCollection(
      STORAGE_KEYS.STEAM_ENTRIES,
      current.map((e) => (e.id === id ? approved : e))
    )
      ? approved
      : null;
  },

  rejectSteamEntry(id: string, reason: string, by: string): SteamEntry | null {
    if (!isShortStr(reason, MAX_NOTE) || !isShortStr(by)) return null;
    const current = getSteamEntries();
    const entry = current.find((e) => e.id === id);
    if (!entry || entry.status !== "pending") return null;
    const rejected: SteamEntry = {
      ...entry,
      status: "rejected",
      rejectionReason: reason.trim(),
      approvedBy: by,
    };
    return writeCollection(
      STORAGE_KEYS.STEAM_ENTRIES,
      current.map((e) => (e.id === id ? rejected : e))
    )
      ? rejected
      : null;
  },

  deleteSteamEntry(id: string): SteamEntry | null {
    const entry = getSteamEntries().find((e) => e.id === id);
    if (!entry || entry.status === "approved") return null;
    return deleteRecord(STORAGE_KEYS.STEAM_ENTRIES, getSteamEntries(), id);
  },

  // ----- expenses -----
  addExpense(input: ExpenseInput): Expense | null {
    if (!isPastOrTodayDate(input.date)) return null;
    // Validate after rounding: Rs 0.001 would store a Rs 0 expense.
    if (!isPos(input.amount) || input.amount > MAX_AMOUNT || round2(input.amount) <= 0) return null;
    const site = siteById(input.siteId);
    if (!site || site.status !== "active") return null;
    if (!EXPENSE_CATEGORIES.includes(input.category)) return null;
    if (input.paidFrom !== "cash" && input.paidFrom !== "bank") return null;
    if (!isEnteredVia(input.enteredVia) || !isShortStr(input.enteredBy)) return null;
    if (!isOptStr(input.note, MAX_NOTE) || !isValidPhoto(input.photo)) return null;
    if (input.status !== undefined && !["pending", "approved", "rejected"].includes(input.status)) return null;
    if (input.staffId) {
      const member = staffById(input.staffId);
      // Staff member must exist AND belong to the expense's site.
      if (!member || member.siteId !== input.siteId) return null;
    }
    const current = getExpenses();
    // App entries always wait for approval; admin may post approved.
    const status: EntryStatus =
      input.enteredVia === "admin" && input.status === "approved"
        ? "approved"
        : "pending";
    if (status === "approved") {
      // Approved expense posts immediately: refuse silent overdraft.
      const bal = kindAccountBalance(input.paidFrom);
      if (bal === null || wouldOverdraw(bal, round2(input.amount))) return null;
    }
    const expense: Expense = {
      id: uid("ex"),
      entryNo: nextSeriesNo(current.map((e) => e.entryNo), "EX"),
      date: input.date,
      siteId: input.siteId,
      category: input.category,
      amount: round2(input.amount),
      note: input.note ?? "",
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
    if (!isShortStr(by)) return null;
    const current = getExpenses();
    const expense = current.find((e) => e.id === id);
    if (!expense || expense.status !== "pending") return null;
    if (expense.paidFrom !== "cash" && expense.paidFrom !== "bank") return null;
    // Refuse approval that would silently drive bank/cash below zero.
    const bal = kindAccountBalance(expense.paidFrom);
    if (bal === null || wouldOverdraw(bal, expense.amount)) return null;
    const approved: Expense = {
      ...expense,
      status: "approved",
      approvedBy: by,
      rejectionReason: null,
    };
    return writeCollection(
      STORAGE_KEYS.EXPENSES,
      current.map((e) => (e.id === id ? approved : e))
    )
      ? approved
      : null;
  },

  rejectExpense(id: string, reason: string, by: string): Expense | null {
    if (!isShortStr(reason, MAX_NOTE) || !isShortStr(by)) return null;
    const current = getExpenses();
    const expense = current.find((e) => e.id === id);
    if (!expense || expense.status !== "pending") return null;
    const rejected: Expense = {
      ...expense,
      status: "rejected",
      rejectionReason: reason.trim(),
      approvedBy: by,
    };
    return writeCollection(
      STORAGE_KEYS.EXPENSES,
      current.map((e) => (e.id === id ? rejected : e))
    )
      ? rejected
      : null;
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
    if (!isPastOrTodayDate(input.date)) return null;
    // Validate after rounding: Rs 0.004 would mint a voucher for Rs 0.
    if (!isPos(input.amount) || input.amount > MAX_AMOUNT || round2(input.amount) <= 0) return null;
    if (!isShortStr(input.enteredBy) || !isOptStr(input.note, MAX_NOTE)) return null;
    if (!isOptStr(input.chequeNo, MAX_NAME) || !isOptStr(input.partyName, MAX_NAME)) return null;
    // Kind <-> partyType must agree, else party and account ledgers
    // post opposite directions and the books diverge.
    const KIND_PARTY: Record<Payment["kind"], Payment["partyType"]> = {
      vendor_payment: "vendor",
      client_receipt: "client",
      other_in: "other",
      other_out: "other",
    };
    if (!(input.kind in KIND_PARTY) || KIND_PARTY[input.kind] !== input.partyType) return null;
    const account = accountById(input.accountId);
    if (!account) return null;
    const chequeNo = input.chequeNo?.trim() ? input.chequeNo.trim() : null;
    if (account.kind === "bank" && !chequeNo) return null;
    let partyName = input.partyName?.trim() ?? "";
    if (input.partyType === "vendor") {
      const vendor = input.partyId ? vendorById(input.partyId) : undefined;
      if (!vendor) return null;
      partyName = vendor.name; // canonical: party/account ledgers agree
    } else if (input.partyType === "client") {
      const site = input.partyId ? siteById(input.partyId) : undefined;
      if (!site) return null;
      partyName = site.name;
    } else if (!partyName) {
      return null;
    }
    const isOut = input.kind === "vendor_payment" || input.kind === "other_out";
    if (isOut) {
      // Refuse silent overdraft of the paying account. (Vendor
      // overpayment/advance stays allowed — only the money account
      // is protected; receipts of any amount stay allowed.)
      const bal = signedClosing(accountLedger(account.id), "DB");
      if (wouldOverdraw(bal, round2(input.amount))) return null;
    }
    const current = getPayments();
    const payment: Payment = {
      id: uid("pay"),
      date: input.date,
      kind: input.kind,
      partyType: input.partyType,
      partyId: input.partyType === "other" ? null : input.partyId ?? null,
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

  /**
   * Delete a payment/receipt outright (mistaken entry correction).
   * Ledgers and balances are derived from the payments collection, so
   * removing the record corrects the party ledger AND the account
   * ledger together — nothing else to unwind. Unknown id refused.
   * The CP/CR voucher number is never reissued (settings counters).
   */
  deletePayment(id: string): Payment | null {
    return deleteRecord(STORAGE_KEYS.PAYMENTS, getPayments(), id);
  },

  // ----- warehouse dispatch / consumption -----
  addWarehouseOut(input: WarehouseOutInput): WarehouseMovement | null {
    if (!isPastOrTodayDate(input.date)) return null;
    if (!isPos(input.qtyMonds) || input.qtyMonds > MAX_QTY || round3(input.qtyMonds) <= 0) return null;
    if (!isShortStr(input.enteredBy) || !isOptStr(input.note, MAX_NOTE)) return null;
    if (input.source !== undefined &&
        !["consumption", "transfer", "adjustment"].includes(input.source)) return null;
    if (!siteById(input.siteId) || !fuelItemById(input.fuelItemId)) return null;
    const qty = round3(input.qtyMonds);
    if (warehouseOutWouldGoNegative(input.siteId, input.fuelItemId, input.date, qty)) return null;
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

  /**
   * Transfer stock between sites: out-leg at source + in-leg at
   * destination, written atomically in one collection write (both or
   * neither), source "transfer" on both, linked by a shared refId
   * (the transfer id). Refuses same-site, qty <= 0 (after rounding),
   * and over-balance at the source as of the transfer date.
   */
  transferWarehouse(
    input: WarehouseTransferInput
  ): { out: WarehouseMovement; in: WarehouseMovement } | null {
    if (!isPastOrTodayDate(input.date)) return null;
    if (!isPos(input.qtyMonds) || input.qtyMonds > MAX_QTY || round3(input.qtyMonds) <= 0) return null;
    if (!isShortStr(input.enteredBy) || !isOptStr(input.note, MAX_NOTE)) return null;
    if (input.fromSiteId === input.toSiteId) return null;
    const fromSite = siteById(input.fromSiteId);
    const toSite = siteById(input.toSiteId);
    if (!fromSite || !toSite || !fuelItemById(input.fuelItemId)) return null;
    const qty = round3(input.qtyMonds);
    if (warehouseOutWouldGoNegative(input.fromSiteId, input.fuelItemId, input.date, qty)) return null;
    const transferId = uid("trf");
    const createdAt = new Date().toISOString();
    const suffix = input.note?.trim() ? ` — ${input.note.trim()}` : "";
    const out: WarehouseMovement = {
      id: uid("wm"), date: input.date, siteId: input.fromSiteId,
      fuelItemId: input.fuelItemId, type: "out", qtyMonds: qty,
      source: "transfer", refId: transferId,
      note: `Transfer to ${toSite.name}${suffix}`,
      enteredBy: input.enteredBy, createdAt,
    };
    const inn: WarehouseMovement = {
      id: uid("wm"), date: input.date, siteId: input.toSiteId,
      fuelItemId: input.fuelItemId, type: "in", qtyMonds: qty,
      source: "transfer", refId: transferId,
      note: `Transfer from ${fromSite.name}${suffix}`,
      enteredBy: input.enteredBy, createdAt,
    };
    return writeCollection(STORAGE_KEYS.WAREHOUSE_MOVEMENTS, [
      ...getWarehouseMovements(), out, inn,
    ])
      ? { out, in: inn }
      : null;
  },

  /**
   * Delete a manually entered warehouse movement (consumption /
   * adjustment / one transfer leg). Fuel-entry stock-ins are refused:
   * they are the warehouse side of an approved purchase and deleting
   * one would silently break stock vs vendor ledger. Also refused
   * when the removal would drive the site/item stock negative in
   * date order (same-day ins before outs) at any point.
   */
  deleteWarehouseMovement(id: string): WarehouseMovement | null {
    const current = getWarehouseMovements();
    const target = current.find((m) => m.id === id);
    if (!target) return null;
    if (!["consumption", "adjustment", "transfer"].includes(target.source)) return null;
    const minBalance = (rows: WarehouseMovement[]): number => {
      const sorted = rows
        .filter((m) => m.siteId === target.siteId && m.fuelItemId === target.fuelItemId)
        .sort((a, b) =>
          a.date.localeCompare(b.date) ||
          (a.type === "in" ? 0 : 1) - (b.type === "in" ? 0 : 1));
      let running = 0;
      let min = 0;
      for (const m of sorted) {
        running = round3(running + (m.type === "in" ? m.qtyMonds : -m.qtyMonds));
        if (running < min) min = running;
      }
      return min;
    };
    const before = minBalance(current);
    const after = minBalance(current.filter((m) => m.id !== id));
    if (after < -1e-9 && after < before - 1e-9) return null;
    return deleteRecord(STORAGE_KEYS.WAREHOUSE_MOVEMENTS, current, id);
  },

  // ----- vendors / sites / boilers -----
  // add* builds records field-by-field and update* whitelists patch
  // fields, so unknown/arbitrary fields never persist.
  addVendor(input: VendorInput): Vendor | null {
    if (!isShortStr(input.name) || !isOptStr(input.phone, MAX_NAME) || !isOptStr(input.city, MAX_NAME)) return null;
    if (!Number.isFinite(input.openingBalance) || Math.abs(input.openingBalance) > MAX_AMOUNT) return null;
    if (!isPastOrTodayDate(input.openingDate)) return null;
    if (!isPos(input.usualRatePerMond) || input.usualRatePerMond > MAX_RATE) return null;
    if (input.status !== "active" && input.status !== "inactive") return null;
    if (input.code !== undefined && !isShortStr(input.code)) return null;
    const current = getVendors();
    const code = input.code?.trim() || nextCode(current.map((v) => v.code));
    if (current.some((v) => sameCode(v.code, code))) return null;
    // Exact duplicate name (case-insensitive) refused: two ledger
    // parties with one name are indistinguishable in the books.
    if (current.some((v) => v.name.trim().toLowerCase() === input.name.trim().toLowerCase())) return null;
    return addRecord(STORAGE_KEYS.VENDORS, current, {
      id: uid("ven"), code, name: input.name.trim(), phone: input.phone?.trim() ?? "",
      city: input.city?.trim() ?? "", openingBalance: round2(input.openingBalance),
      openingDate: input.openingDate, usualRatePerMond: input.usualRatePerMond,
      status: input.status,
    });
  },
  updateVendor(id: string, patch: Partial<Vendor>): Vendor | null {
    const clean = pick(patch, ["code", "name", "phone", "city", "openingBalance",
      "openingDate", "usualRatePerMond", "status"] as const);
    if (clean.name !== undefined && !isShortStr(clean.name)) return null;
    if (!isOptStr(clean.phone, MAX_NAME) || !isOptStr(clean.city, MAX_NAME)) return null;
    if (clean.openingBalance !== undefined &&
        (!Number.isFinite(clean.openingBalance) || Math.abs(clean.openingBalance) > MAX_AMOUNT)) return null;
    if (clean.openingDate !== undefined && !isPastOrTodayDate(clean.openingDate)) return null;
    if (clean.usualRatePerMond !== undefined &&
        (!isPos(clean.usualRatePerMond) || clean.usualRatePerMond > MAX_RATE)) return null;
    if (clean.status !== undefined && clean.status !== "active" && clean.status !== "inactive") return null;
    if (clean.code !== undefined) {
      if (!isShortStr(clean.code)) return null;
      clean.code = clean.code.trim();
      if (getVendors().some((v) => v.id !== id && sameCode(v.code, clean.code as string))) return null;
    }
    if (clean.name !== undefined) {
      clean.name = clean.name.trim();
      if (getVendors().some((v) => v.id !== id &&
          v.name.trim().toLowerCase() === (clean.name as string).toLowerCase())) return null;
    }
    if (clean.phone !== undefined) clean.phone = clean.phone?.trim() ?? "";
    if (clean.city !== undefined) clean.city = clean.city?.trim() ?? "";
    if (clean.openingBalance !== undefined) clean.openingBalance = round2(clean.openingBalance);
    return updateRecord(STORAGE_KEYS.VENDORS, getVendors(), id, clean);
  },

  addSite(input: SiteInput): Site | null {
    if (!isShortStr(input.name) || !isOptStr(input.city, MAX_NAME) ||
        !isOptStr(input.clientName, MAX_NAME) || !isOptStr(input.foremanName, MAX_NAME) ||
        !isOptStr(input.foremanPhone, MAX_NAME)) return null;
    if (!Number.isFinite(input.openingBalance) || Math.abs(input.openingBalance) > MAX_AMOUNT) return null;
    if (!isPastOrTodayDate(input.openingDate)) return null;
    if (!isPos(input.steamRatePerTon) || input.steamRatePerTon > MAX_RATE) return null;
    if (input.status !== "active" && input.status !== "inactive") return null;
    if (input.code !== undefined && !isShortStr(input.code)) return null;
    const current = getSites();
    const code = input.code?.trim() || nextCode(current.map((x) => x.code));
    if (current.some((x) => sameCode(x.code, code))) return null;
    if (current.some((x) => x.name.trim().toLowerCase() === input.name.trim().toLowerCase())) return null;
    return addRecord(STORAGE_KEYS.SITES, current, {
      id: uid("site"), code, name: input.name.trim(), city: input.city?.trim() ?? "",
      clientName: input.clientName?.trim() ?? "", steamRatePerTon: input.steamRatePerTon,
      foremanName: input.foremanName?.trim() ?? "", foremanPhone: input.foremanPhone?.trim() ?? "",
      openingBalance: round2(input.openingBalance), openingDate: input.openingDate,
      status: input.status,
    });
  },
  updateSite(id: string, patch: Partial<Site>): Site | null {
    const clean = pick(patch, ["code", "name", "city", "clientName", "steamRatePerTon",
      "foremanName", "foremanPhone", "openingBalance", "openingDate", "status"] as const);
    if (clean.name !== undefined && !isShortStr(clean.name)) return null;
    if (!isOptStr(clean.city, MAX_NAME) || !isOptStr(clean.clientName, MAX_NAME) ||
        !isOptStr(clean.foremanName, MAX_NAME) || !isOptStr(clean.foremanPhone, MAX_NAME)) return null;
    if (clean.openingBalance !== undefined &&
        (!Number.isFinite(clean.openingBalance) || Math.abs(clean.openingBalance) > MAX_AMOUNT)) return null;
    if (clean.openingDate !== undefined && !isPastOrTodayDate(clean.openingDate)) return null;
    if (clean.steamRatePerTon !== undefined &&
        (!isPos(clean.steamRatePerTon) || clean.steamRatePerTon > MAX_RATE)) return null;
    if (clean.status !== undefined && clean.status !== "active" && clean.status !== "inactive") return null;
    if (clean.code !== undefined) {
      if (!isShortStr(clean.code)) return null;
      clean.code = clean.code.trim();
      if (getSites().some((x) => x.id !== id && sameCode(x.code, clean.code as string))) return null;
    }
    if (clean.name !== undefined) {
      clean.name = clean.name.trim();
      if (getSites().some((x) => x.id !== id &&
          x.name.trim().toLowerCase() === (clean.name as string).toLowerCase())) return null;
    }
    if (clean.city !== undefined) clean.city = clean.city?.trim() ?? "";
    if (clean.clientName !== undefined) clean.clientName = clean.clientName?.trim() ?? "";
    if (clean.foremanName !== undefined) clean.foremanName = clean.foremanName?.trim() ?? "";
    if (clean.foremanPhone !== undefined) clean.foremanPhone = clean.foremanPhone?.trim() ?? "";
    if (clean.openingBalance !== undefined) clean.openingBalance = round2(clean.openingBalance);
    // Sync-on-save: an assigned Foreman user owns the site display copy,
    // so a site edit can never diverge it from the login user. With no
    // foreman user assigned, the typed text stands as-is.
    const siteForemen = getUsers().filter(
      (u) => u.role === "Foreman" && u.siteId === id
    );
    const assignedForeman =
      siteForemen.find((u) => u.name === siteById(id)?.foremanName) ??
      siteForemen[0];
    if (assignedForeman) {
      clean.foremanName = assignedForeman.name;
      clean.foremanPhone = assignedForeman.phone;
    }
    return updateRecord(STORAGE_KEYS.SITES, getSites(), id, clean);
  },

  addBoiler(input: BoilerInput): Boiler | null {
    if (!isShortStr(input.model) || !siteById(input.siteId)) return null;
    if (!isNonNeg(input.capacityTph) || input.capacityTph > MAX_QTY) return null;
    if (!Number.isInteger(input.installedYear) ||
        input.installedYear < 1950 || input.installedYear > 2100) return null;
    if (!["operational", "maintenance", "standby"].includes(input.status)) return null;
    if (!Array.isArray(input.fuelItems) ||
        !input.fuelItems.every((f) => typeof f === "string" && f.length <= MAX_NAME)) return null;
    if (input.code !== undefined && !isShortStr(input.code)) return null;
    const current = getBoilers();
    const code = input.code?.trim() || `BLR-${String(current.length + 1).padStart(2, "0")}`;
    if (current.some((b) => sameCode(b.code, code))) return null;
    return addRecord(STORAGE_KEYS.BOILERS, current, {
      id: uid("blr"), siteId: input.siteId, code, model: input.model.trim(),
      capacityTph: input.capacityTph, fuelItems: [...input.fuelItems],
      status: input.status, installedYear: input.installedYear,
    });
  },
  updateBoiler(id: string, patch: Partial<Boiler>): Boiler | null {
    const clean = pick(patch, ["siteId", "code", "model", "capacityTph",
      "fuelItems", "status", "installedYear"] as const);
    if (clean.siteId !== undefined && !siteById(clean.siteId)) return null;
    if (clean.model !== undefined && !isShortStr(clean.model)) return null;
    if (clean.capacityTph !== undefined &&
        (!isNonNeg(clean.capacityTph) || clean.capacityTph > MAX_QTY)) return null;
    if (clean.installedYear !== undefined &&
        (!Number.isInteger(clean.installedYear) ||
         clean.installedYear < 1950 || clean.installedYear > 2100)) return null;
    if (clean.status !== undefined &&
        !["operational", "maintenance", "standby"].includes(clean.status)) return null;
    if (clean.fuelItems !== undefined &&
        (!Array.isArray(clean.fuelItems) ||
         !clean.fuelItems.every((f) => typeof f === "string" && f.length <= MAX_NAME))) return null;
    if (clean.code !== undefined) {
      if (!isShortStr(clean.code)) return null;
      clean.code = clean.code.trim();
      if (getBoilers().some((b) => b.id !== id && sameCode(b.code, clean.code as string))) return null;
    }
    return updateRecord(STORAGE_KEYS.BOILERS, getBoilers(), id, clean);
  },

  // ----- fuel items / accounts (settings CRUD) -----
  /** Refuses duplicate code or duplicate name (case-insensitive). */
  addFuelItem(input: FuelItemInput): FuelItem | null {
    if (!isShortStr(input.name)) return null;
    if (input.code !== undefined && !isShortStr(input.code)) return null;
    const name = input.name.trim();
    const current = getFuelItems();
    const code = input.code?.trim() || nextCode(current.map((x) => x.code));
    if (current.some((x) => sameCode(x.code, code))) return null;
    if (current.some((x) => x.name.toLowerCase() === name.toLowerCase())) return null;
    return addRecord(STORAGE_KEYS.FUEL_ITEMS, current, { id: uid("item"), code, name });
  },
  updateFuelItem(id: string, patch: Partial<FuelItem>): FuelItem | null {
    const clean = pick(patch, ["code", "name"] as const);
    const current = getFuelItems();
    if (clean.name !== undefined) {
      if (!isShortStr(clean.name)) return null;
      clean.name = clean.name.trim();
      if (current.some((x) => x.id !== id &&
          x.name.toLowerCase() === (clean.name as string).toLowerCase())) return null;
    }
    if (clean.code !== undefined) {
      if (!isShortStr(clean.code)) return null;
      clean.code = clean.code.trim();
      if (current.some((x) => x.id !== id && sameCode(x.code, clean.code as string))) return null;
    }
    return updateRecord(STORAGE_KEYS.FUEL_ITEMS, current, id, clean);
  },
  /**
   * Delete a fuel item only when nothing references it: refused while
   * any fuel entry, warehouse movement or boiler fuelItems[] names it,
   * so ledgers/stock never orphan to a raw id. Unused typo items go.
   */
  deleteFuelItem(id: string): FuelItem | null {
    const current = getFuelItems();
    if (!current.some((x) => x.id === id)) return null;
    if (getFuelEntries().some((e) => e.fuelItemId === id)) return null;
    if (getWarehouseMovements().some((m) => m.fuelItemId === id)) return null;
    if (getBoilers().some((b) => b.fuelItems.includes(id))) return null;
    return deleteRecord(STORAGE_KEYS.FUEL_ITEMS, current, id);
  },

  addAccount(input: AccountInput): MoneyAccount | null {
    if (!isShortStr(input.name) || !isOptStr(input.accountNo, MAX_NAME)) return null;
    if (input.kind !== "bank" && input.kind !== "cash") return null;
    if (!Number.isFinite(input.openingBalance) || Math.abs(input.openingBalance) > MAX_AMOUNT) return null;
    if (!isPastOrTodayDate(input.openingDate)) return null;
    if (input.code !== undefined && !isShortStr(input.code)) return null;
    const current = getAccounts();
    const code = input.code?.trim() || nextCode(current.map((a) => a.code));
    if (current.some((a) => sameCode(a.code, code))) return null;
    return addRecord(STORAGE_KEYS.ACCOUNTS, current, {
      id: uid("acc"), code, name: input.name.trim(), accountNo: input.accountNo?.trim() ?? "",
      kind: input.kind, openingBalance: round2(input.openingBalance),
      openingDate: input.openingDate,
    });
  },
  /** Opening-balance/date edits for Settings; also accepts Partial<MoneyAccount>. */
  updateAccount(id: string, patch: Partial<MoneyAccount>): MoneyAccount | null {
    const clean = pick(patch, ["code", "name", "accountNo", "kind",
      "openingBalance", "openingDate"] as const);
    if (clean.openingBalance !== undefined &&
        (!Number.isFinite(clean.openingBalance) || Math.abs(clean.openingBalance) > MAX_AMOUNT)) return null;
    if (clean.openingDate !== undefined && !isPastOrTodayDate(clean.openingDate)) return null;
    if (clean.name !== undefined && !isShortStr(clean.name)) return null;
    if (!isOptStr(clean.accountNo, MAX_NAME)) return null;
    if (clean.kind !== undefined && clean.kind !== "bank" && clean.kind !== "cash") return null;
    if (clean.code !== undefined) {
      if (!isShortStr(clean.code)) return null;
      clean.code = clean.code.trim();
      if (getAccounts().some((a) => a.id !== id && sameCode(a.code, clean.code as string))) return null;
    }
    if (clean.name !== undefined) clean.name = clean.name.trim();
    if (clean.accountNo !== undefined) clean.accountNo = clean.accountNo?.trim() ?? "";
    if (clean.openingBalance !== undefined) clean.openingBalance = round2(clean.openingBalance);
    return updateRecord(STORAGE_KEYS.ACCOUNTS, getAccounts(), id, clean);
  },

  // ----- staff & salary -----
  addStaff(input: StaffInput): StaffMember | null {
    if (!isShortStr(input.name) || !siteById(input.siteId)) return null;
    if (!isOptStr(input.role, MAX_NAME) || !isOptStr(input.phone, MAX_NAME)) return null;
    if (!isPos(input.monthlySalary) || input.monthlySalary > MAX_RATE || round2(input.monthlySalary) <= 0) return null;
    if (input.status !== "active" && input.status !== "left") return null;
    if (!isDateStr(input.joinedDate)) return null;
    return addRecord(STORAGE_KEYS.STAFF, getStaff(), {
      id: uid("stf"), name: input.name.trim(), siteId: input.siteId,
      role: input.role ?? "", monthlySalary: round2(input.monthlySalary),
      phone: input.phone ?? "", status: input.status, joinedDate: input.joinedDate,
    });
  },
  updateStaff(id: string, patch: Partial<StaffMember>): StaffMember | null {
    const clean = pick(patch, ["name", "siteId", "role", "monthlySalary",
      "phone", "status", "joinedDate"] as const);
    if (clean.siteId !== undefined && !siteById(clean.siteId)) return null;
    if (clean.monthlySalary !== undefined &&
        (!isPos(clean.monthlySalary) || clean.monthlySalary > MAX_RATE || round2(clean.monthlySalary) <= 0)) return null;
    if (clean.name !== undefined && !isShortStr(clean.name)) return null;
    if (!isOptStr(clean.role, MAX_NAME) || !isOptStr(clean.phone, MAX_NAME)) return null;
    if (clean.status !== undefined && clean.status !== "active" && clean.status !== "left") return null;
    if (clean.joinedDate !== undefined && !isDateStr(clean.joinedDate)) return null;
    if (clean.name !== undefined) clean.name = clean.name.trim();
    return updateRecord(STORAGE_KEYS.STAFF, getStaff(), id, clean);
  },

  addSalaryRecord(input: SalaryRecordInput): SalaryRecord | null {
    const member = staffById(input.staffId);
    if (!member) return null;
    // Amount must be > 0 (after rounding): a Rs 0 salary record is a
    // data-entry mistake, never a payable.
    if (!isMonthStr(input.month) || !isPos(input.amount) || input.amount > MAX_RATE || round2(input.amount) <= 0) return null;
    // No salary for months before the staff member joined.
    if (input.month < member.joinedDate.slice(0, 7)) return null;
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
    if (!member || !isMonthStr(month)) return null;
    // Staff are not counted/created pending for pre-joining months.
    if (month < member.joinedDate.slice(0, 7)) return null;
    const existing = getSalaryRecords().find(
      (r) => r.staffId === staffId && r.month === month
    );
    // A legacy Rs 0 record is not a payable — refuse rather than
    // hand payroll a zero amount to "pay".
    if (existing) return existing.amount > 0 ? existing : null;
    return this.addSalaryRecord({ staffId, month, amount: member.monthlySalary });
  },

  /**
   * Paid salary posts as a cash-out line in the cash account ledger.
   * Double-pay refused (already-paid record returns null); a payment
   * that would silently drive cash below zero is also refused.
   */
  markSalaryPaid(id: string, paidBy: string, date: string): SalaryRecord | null {
    if (!isPastOrTodayDate(date) || !isShortStr(paidBy)) return null;
    const current = getSalaryRecords();
    const record = current.find((r) => r.id === id);
    if (!record || record.status === "paid" || !(record.amount > 0)) return null;
    // Refuse paying a future month's salary early (month after paidDate).
    if (record.month > date.slice(0, 7)) return null;
    const bal = kindAccountBalance("cash");
    if (bal === null || wouldOverdraw(bal, record.amount)) return null;
    const paid: SalaryRecord = { ...record, status: "paid", paidDate: date, paidBy };
    return writeCollection(
      STORAGE_KEYS.SALARY_RECORDS,
      current.map((r) => (r.id === id ? paid : r))
    )
      ? paid
      : null;
  },

  // ----- work orders -----
  addWorkOrder(input: WorkOrderInput): WorkOrder | null {
    if (!isShortStr(input.title) || !siteById(input.siteId)) return null;
    if (!isOptStr(input.description, MAX_NOTE) || !isShortStr(input.createdBy)) return null;
    if (!["Low", "Medium", "High"].includes(input.priority)) return null;
    if (!["Open", "In Progress", "Done"].includes(input.status)) return null;
    if (input.boilerId) {
      const boiler = boilerById(input.boilerId);
      if (!boiler || boiler.siteId !== input.siteId) return null;
    }
    if (!isDateStr(input.date) || !isNonNeg(input.cost) || input.cost > MAX_AMOUNT) return null;
    return addRecord(STORAGE_KEYS.WORK_ORDERS, getWorkOrders(), {
      id: uid("wo"), siteId: input.siteId, boilerId: input.boilerId ?? null,
      title: input.title.trim(), description: input.description ?? "",
      priority: input.priority, status: input.status, date: input.date,
      cost: round2(input.cost), createdBy: input.createdBy,
    });
  },
  updateWorkOrder(id: string, patch: Partial<WorkOrder>): WorkOrder | null {
    const clean = pick(patch, ["siteId", "boilerId", "title", "description",
      "priority", "status", "date", "cost", "createdBy"] as const);
    const existing = getWorkOrders().find((x) => x.id === id);
    if (!existing) return null;
    if (clean.siteId !== undefined && !siteById(clean.siteId)) return null;
    if (clean.title !== undefined && !isShortStr(clean.title)) return null;
    if (!isOptStr(clean.description, MAX_NOTE)) return null;
    if (clean.createdBy !== undefined && !isShortStr(clean.createdBy)) return null;
    if (clean.priority !== undefined && !["Low", "Medium", "High"].includes(clean.priority)) return null;
    if (clean.status !== undefined && !["Open", "In Progress", "Done"].includes(clean.status)) return null;
    if (clean.date !== undefined && !isDateStr(clean.date)) return null;
    if (clean.cost !== undefined && (!isNonNeg(clean.cost) || clean.cost > MAX_AMOUNT)) return null;
    const effSite = clean.siteId ?? existing.siteId;
    const effBoiler = clean.boilerId !== undefined ? clean.boilerId : existing.boilerId;
    if (effBoiler) {
      const boiler = boilerById(effBoiler);
      if (!boiler || boiler.siteId !== effSite) return null;
    }
    if (clean.title !== undefined) clean.title = clean.title.trim();
    return updateRecord(STORAGE_KEYS.WORK_ORDERS, getWorkOrders(), id, clean);
  },
  deleteWorkOrder(id: string): WorkOrder | null {
    return deleteRecord(STORAGE_KEYS.WORK_ORDERS, getWorkOrders(), id);
  },

  // ----- users & settings -----
  addUser(input: UserInput): AppUser | null {
    if (!isShortStr(input.name) || !isOptStr(input.phone, MAX_NAME)) return null;
    if (!["Admin", "Accounts", "Plant Manager", "Foreman"].includes(input.role)) return null;
    // Foreman <=> site: a foreman must have a real site (field-app home);
    // every other role is stored with siteId null, whatever was passed.
    const siteId = input.role === "Foreman" ? input.siteId : null;
    if (input.role === "Foreman" && (!siteId || !siteById(siteId))) return null;
    const name = input.name.trim();
    // Unique names (case-insensitive): login picker must be unambiguous.
    if (getUsers().some((u) => u.name.toLowerCase() === name.toLowerCase())) return null;
    const created = addRecord(STORAGE_KEYS.USERS, getUsers(), {
      id: uid("usr"), name, role: input.role,
      siteId, phone: input.phone?.trim() ?? "",
    });
    if (!created) return null;
    if (created.role === "Foreman") syncSiteForeman(created.siteId, created);
    return created;
  },
  updateUser(id: string, patch: Partial<AppUser>): AppUser | null {
    const clean = pick(patch, ["name", "role", "siteId", "phone"] as const);
    const users = getUsers();
    const existing = users.find((u) => u.id === id);
    if (!existing) return null;
    if (clean.siteId !== undefined && clean.siteId !== null && !siteById(clean.siteId)) return null;
    if (!isOptStr(clean.phone, MAX_NAME)) return null;
    if (clean.role !== undefined &&
        !["Admin", "Accounts", "Plant Manager", "Foreman"].includes(clean.role)) return null;
    // Never demote the sole remaining Admin.
    if (existing.role === "Admin" && clean.role !== undefined && clean.role !== "Admin" &&
        users.filter((u) => u.role === "Admin").length <= 1) return null;
    if (clean.name !== undefined) {
      if (!isShortStr(clean.name)) return null;
      clean.name = clean.name.trim();
      if (users.some((u) => u.id !== id &&
          u.name.toLowerCase() === (clean.name as string).toLowerCase())) return null;
    }
    if (clean.phone !== undefined) clean.phone = clean.phone?.trim() ?? "";
    // Foreman <=> site on the EFFECTIVE record: a partial patch (e.g.
    // demote Foreman->Admin omitting siteId, or promote to Foreman
    // without one) can never leave a foreman siteless or an Admin sited.
    const effectiveRole = clean.role ?? existing.role;
    const effectiveSiteId =
      clean.siteId !== undefined ? clean.siteId : existing.siteId;
    if (effectiveRole === "Foreman") {
      if (!effectiveSiteId || !siteById(effectiveSiteId)) return null;
      clean.siteId = effectiveSiteId;
    } else {
      clean.siteId = null;
    }
    const updated = updateRecord(STORAGE_KEYS.USERS, users, id, clean);
    if (!updated) return null;
    // Keep the site display copy in step (new site from this user; old
    // site from any remaining foreman there, else cleared).
    if (updated.role === "Foreman") syncSiteForeman(updated.siteId, updated);
    if (existing.siteId && existing.siteId !== updated.siteId) {
      syncSiteForeman(existing.siteId);
    }
    return updated;
  },
  /** Refuses to delete the active user or the sole remaining Admin. */
  deleteUser(id: string): AppUser | null {
    if (storageGet(STORAGE_KEYS.ACTIVE_USER_ID) === id) return null;
    if (this.getActiveUser()?.id === id) return null;
    const users = getUsers();
    const target = users.find((u) => u.id === id);
    if (!target) return null;
    if (target.role === "Admin" &&
        users.filter((u) => u.role === "Admin").length <= 1) return null;
    const deleted = deleteRecord(STORAGE_KEYS.USERS, users, id);
    if (deleted && deleted.role === "Foreman") syncSiteForeman(deleted.siteId);
    return deleted;
  },

  updateSettings(patch: Partial<AppSettings>): AppSettings | null {
    // Only companyName is updatable here; counters are store-managed
    // high-water marks and must not be resettable via a settings patch.
    const clean = pick(patch, ["companyName"] as const);
    if (clean.companyName !== undefined && !isShortStr(clean.companyName)) return null;
    const next: AppSettings = {
      ...getSettings(),
      ...(clean.companyName !== undefined
        ? { companyName: clean.companyName.trim() }
        : {}),
    };
    return writeCollection(STORAGE_KEYS.SETTINGS, next) ? next : null;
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
export {
  getSyncStatus,
  subscribeSyncStatus,
  getSyncDetail,
  subscribeSyncDetail,
  forceSyncNow,
  photoEntryBlockReason,
  awaitSharedReset,
} from "./demo-store-sync";
export type { SyncStatus, SyncDetail } from "./demo-store-sync";

if (typeof window !== "undefined") {
  startSharedSync();
}
