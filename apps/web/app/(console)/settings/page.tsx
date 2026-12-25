"use client";

import { useEffect, useState } from "react";
import { Panel, Button } from "@stoker/ui";
import {
  Building2,
  Flame,
  Landmark,
  Pencil,
  Plus,
  Trash2,
  Truck,
  UserCog,
  X,
} from "lucide-react";
import {
  DemoStore,
  type AppUser,
  type FuelItem,
  type MoneyAccount,
  type Role,
  type Site,
  type Vendor,
} from "../../demo-store";
import SharedModal from "../_components/Modal";

// Settings — simple CRUD for the client model: vendors, factory sites and
// steam rates, fuel items, Alfalah/Cash account openings, users & roles,
// company name. Vendors/sites are deactivated rather than deleted so their
// ledgers stay intact (the store has no delete for them, by design).
// Fuel items can be edited, and deleted only while nothing references
// them (store refuses otherwise). The assigned Foreman user is the
// source of truth for a site's foreman name/phone display copy; saving
// either side syncs the site copy from the user (store-enforced).

function fmtRs(n: number): string {
  return `Rs. ${n.toLocaleString("en-PK", { maximumFractionDigits: Number.isInteger(n) ? 0 : 2 })}`;
}

/** Signed balance with its CR/DB side, e.g. "Rs. 5,000 DB". */
function fmtSide(balance: number, natural: "CR" | "DB"): string {
  const side = balance >= 0 ? natural : natural === "CR" ? "DB" : "CR";
  return `${fmtRs(Math.abs(balance))} ${side}`;
}

function fmtDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return d && m && y ? `${d}/${m}/${y}` : iso;
}

/** Today in Asia/Karachi as YYYY-MM-DD (opening-date default; never hardcoded). */
function todayIso(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }
}

/** Real calendar date check (2026-02-31 is not a date). */
function isRealDate(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), day = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, day));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === day;
}

/** Median steam rate of existing sites (new-site default; never hardcoded). */
function medianSiteRate(sites: Site[]): string {
  const rates = sites.map((x) => x.steamRatePerTon).filter((r) => r > 0).sort((a, b) => a - b);
  if (rates.length === 0) return "";
  const mid = Math.floor(rates.length / 2);
  const median = rates.length % 2 ? rates[mid]! : (rates[mid - 1]! + rates[mid]!) / 2;
  return String(Math.round(median));
}

const MAX_TEXT = 200;
const MAX_RATE = 1e7;
const MAX_OPENING = 1e12;

const inputCls =
  "w-full min-h-[44px] px-3 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-[#FF6600]/40";
const labelCls = "block text-xs font-bold text-[var(--ink-2)] mb-1 uppercase tracking-wide";
const editBtnCls =
  "flex items-center gap-1 px-3 min-h-[44px] rounded-full text-xs font-bold bg-white border border-gray-300 text-gray-700 hover:border-[#FF6600] hover:text-[#FF6600]";
const deleteBtnCls =
  "flex items-center gap-1 px-3 min-h-[44px] rounded-full text-xs font-bold border bg-white border-gray-300 text-gray-700 hover:border-red-400 hover:text-red-600 disabled:opacity-40 disabled:hover:border-gray-300 disabled:hover:text-gray-700 disabled:cursor-not-allowed";

type TabId = "vendors" | "sites" | "fuel" | "accounts" | "users" | "company";
const TABS: { id: TabId; label: string; icon: typeof Truck }[] = [
  { id: "vendors", label: "Vendors", icon: Truck },
  { id: "sites", label: "Factories & Rates", icon: Building2 },
  { id: "fuel", label: "Fuel Items", icon: Flame },
  { id: "accounts", label: "Accounts", icon: Landmark },
  { id: "users", label: "Users & Roles", icon: UserCog },
  { id: "company", label: "Company", icon: Building2 },
];

const ROLES: Role[] = ["Admin", "Accounts", "Plant Manager", "Foreman"];

function Modal({
  title,
  onClose,
  onSave,
  saveLabel,
  error,
  children,
}: {
  title: string;
  onClose: () => void;
  onSave: () => void;
  saveLabel: string;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <SharedModal
      label={title}
      onClose={onClose}
      onSubmit={onSave}
      panelClassName="w-full max-w-lg bg-white rounded-3xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-extrabold text-gray-900 font-[family-name:var(--font-display)]">{title}</h2>
        <button
          onClick={onClose}
          aria-label="Close"
          className="w-11 h-11 -my-2 -mr-2 flex items-center justify-center rounded-full hover:bg-gray-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{children}</div>
      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-semibold text-red-700">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2 pt-2">
        <button onClick={onClose}
          className="px-5 min-h-[44px] rounded-full text-sm font-bold bg-white border border-gray-300 text-gray-700">
          Cancel
        </button>
        <button onClick={onSave}
          className="px-5 min-h-[44px] rounded-full text-sm font-bold bg-[#FF6600] text-white hover:bg-[#e55c00]">
          {saveLabel}
        </button>
      </div>
    </SharedModal>
  );
}

function Field({
  label,
  htmlFor,
  wide,
  children,
}: {
  label: string;
  htmlFor: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <label className={labelCls} htmlFor={htmlFor}>{label}</label>
      {children}
    </div>
  );
}

function EmptyRow({ colSpan, text }: { colSpan: number; text: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="py-8 text-center text-sm text-[var(--ink-3)]">{text}</td>
    </tr>
  );
}

export default function SettingsPage() {
  const [, setTick] = useState(0);
  const [tab, setTab] = useState<TabId>("vendors");
  const [notice, setNotice] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  // Two-step confirms for consequential saves (opening edits, negative
  // openings, code rewrites, deactivation, duplicate names...). Keyed so
  // arming one never arms another; any field edit disarms (see effect).
  const [confirmKey, setConfirmKey] = useState<string | null>(null);

  // Vendor form
  const [vendorModal, setVendorModal] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [vendorForm, setVendorForm] = useState({
    code: "", name: "", phone: "", city: "", openingBalance: "0",
    openingDate: todayIso(), usualRatePerMond: "", status: "active" as Vendor["status"],
  });

  // Site form
  const [siteModal, setSiteModal] = useState(false);
  const [editingSite, setEditingSite] = useState<Site | null>(null);
  const [siteForm, setSiteForm] = useState({
    code: "", name: "", city: "", clientName: "", steamRatePerTon: "",
    foremanName: "", foremanPhone: "", openingBalance: "0",
    openingDate: todayIso(), status: "active" as Site["status"],
  });

  // Fuel item add/edit
  const [fuelForm, setFuelForm] = useState({ code: "", name: "" });
  const [editingFuel, setEditingFuel] = useState<FuelItem | null>(null);
  const [confirmDeleteFuelId, setConfirmDeleteFuelId] = useState<string | null>(null);

  // Account opening edits, keyed by account id
  const [accountEdits, setAccountEdits] = useState<Record<string, { openingBalance: string; openingDate: string }>>({});

  // User form
  const [userModal, setUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [userForm, setUserForm] = useState({
    name: "", role: "Foreman" as Role, siteId: "", phone: "",
  });
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Company
  const [companyName, setCompanyName] = useState<string | null>(null);

  useEffect(() => {
    const unsub = DemoStore.subscribe(() => setTick((t) => t + 1));
    return () => unsub();
  }, []);

  const vendors = DemoStore.getVendors();
  const sites = DemoStore.getSites();
  const fuelItems = DemoStore.getFuelItems();
  const accounts = DemoStore.getAccounts();
  const users = DemoStore.getUsers();
  const settings = DemoStore.getSettings();
  const activeUser = DemoStore.getActiveUser();
  const warehouse = DemoStore.warehouseSummary();

  const fail = (msg: string) => setNotice({ kind: "error", text: msg });
  const modalFail = (msg: string) => setModalError(msg);
  const ok = (text: string) => setNotice({ kind: "success", text });
  const adminCount = users.filter((u) => u.role === "Admin").length;
  const openModal = () => {
    setModalError(null);
    setFieldErrors({});
    setConfirmKey(null);
  };
  /** Input class + red border when the field failed validation. */
  const cls = (id: string) =>
    fieldErrors[id] ? `${inputCls} border-red-400 ring-2 ring-red-200` : inputCls;
  /** Specific, field-highlighted refusal (never a generic "refused"). */
  const fieldFail = (id: string, msg: string, modal = true) => {
    setFieldErrors({ [id]: msg });
    if (modal) modalFail(msg);
    else fail(msg);
  };
  const tooLong = (label: string, value: string) =>
    value.trim().length > MAX_TEXT ? `${label} is too long (max ${MAX_TEXT} characters).` : null;
  /** Opening amount: a cleared input is an error, never a silent 0. */
  const parseOpening = (raw: string): number | null => {
    if (raw.trim() === "") return null;
    const n = Number(raw);
    return Number.isFinite(n) && Math.abs(n) <= MAX_OPENING ? n : null;
  };
  const openingDateError = (iso: string): string | null => {
    if (!iso) return "Choose the opening date.";
    if (!isRealDate(iso)) return "Opening date is not a real calendar date.";
    if (iso > todayIso()) return "Opening date cannot be in the future.";
    return null;
  };

  // Any field edit disarms an armed confirm and clears stale errors, so
  // a confirm armed at one amount/role can never save a different one
  // (account openings and role changes included).
  useEffect(() => {
    setConfirmKey(null);
    setModalError(null);
    setFieldErrors({});
  }, [vendorForm, siteForm, userForm, fuelForm, accountEdits]);

  // Success notices expire; errors stay until dismissed/fixed.
  useEffect(() => {
    if (notice?.kind !== "success") return;
    const t = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(t);
  }, [notice]);

  // Armed delete confirms expire on list/tab change and after 15s.
  const userIds = users.map((u) => u.id).join(",");
  const fuelIds = fuelItems.map((f) => f.id).join(",");
  useEffect(() => {
    setConfirmDeleteUserId(null);
    setConfirmDeleteFuelId(null);
  }, [userIds, fuelIds, tab]);
  useEffect(() => {
    if (!confirmDeleteUserId && !confirmDeleteFuelId) return;
    const t = setTimeout(() => {
      setConfirmDeleteUserId(null);
      setConfirmDeleteFuelId(null);
    }, 15000);
    return () => clearTimeout(t);
  }, [confirmDeleteUserId, confirmDeleteFuelId]);

  // ---- Vendors ------------------------------------------------------------
  const openAddVendor = () => {
    setEditingVendor(null);
    setVendorForm({
      code: "", name: "", phone: "", city: "", openingBalance: "0",
      openingDate: todayIso(), usualRatePerMond: "", status: "active",
    });
    openModal();
    setVendorModal(true);
  };
  const openEditVendor = (v: Vendor) => {
    setEditingVendor(v);
    setVendorForm({
      code: v.code, name: v.name, phone: v.phone, city: v.city,
      openingBalance: String(v.openingBalance), openingDate: v.openingDate,
      usualRatePerMond: String(v.usualRatePerMond), status: v.status,
    });
    openModal();
    setVendorModal(true);
  };
  const saveVendor = () => {
    const code = vendorForm.code.trim();
    const name = vendorForm.name.trim();
    if (!code) return fieldFail("vendor-code", "Enter the vendor code.");
    const dupCode = vendors.find(
      (v) => v.id !== editingVendor?.id && v.code.toLowerCase() === code.toLowerCase()
    );
    if (dupCode) return fieldFail("vendor-code", `Code "${code}" is already used by vendor "${dupCode.name}" (codes are case-insensitive).`);
    if (!name) return fieldFail("vendor-name", "Enter the vendor name.");
    for (const [id, label, value] of [
      ["vendor-code", "Code", code], ["vendor-name", "Vendor name", name],
      ["vendor-phone", "Phone", vendorForm.phone], ["vendor-city", "City", vendorForm.city],
    ] as const) {
      const err = tooLong(label, value);
      if (err) return fieldFail(id, err);
    }
    if (vendorForm.usualRatePerMond.trim() === "")
      return fieldFail("vendor-rate", "Enter the usual rate (Rs. per Mond, more than zero).");
    const rate = Number(vendorForm.usualRatePerMond);
    if (!(rate > 0)) return fieldFail("vendor-rate", "Usual rate must be above zero.");
    if (rate > MAX_RATE) return fieldFail("vendor-rate", `Usual rate is too large (max Rs. ${MAX_RATE.toLocaleString("en-PK")} per Mond).`);
    if (vendorForm.openingBalance.trim() === "")
      return fieldFail("vendor-opening", "Enter the opening balance — type 0 if there is no opening balance (a cleared box is not saved as 0).");
    const opening = parseOpening(vendorForm.openingBalance);
    if (opening === null) return fieldFail("vendor-opening", "Opening balance must be a number within a sane range.");
    const dateErr = openingDateError(vendorForm.openingDate);
    if (dateErr) return fieldFail("vendor-opening-date", dateErr);

    const payload = {
      code, name,
      phone: vendorForm.phone.trim(),
      city: vendorForm.city.trim(),
      openingBalance: opening,
      openingDate: vendorForm.openingDate,
      usualRatePerMond: rate,
      status: vendorForm.status,
    };
    if (
      editingVendor &&
      payload.code === editingVendor.code && payload.name === editingVendor.name &&
      payload.phone === editingVendor.phone && payload.city === editingVendor.city &&
      payload.openingBalance === editingVendor.openingBalance &&
      payload.openingDate === editingVendor.openingDate &&
      payload.usualRatePerMond === editingVendor.usualRatePerMond &&
      payload.status === editingVendor.status
    ) return modalFail("No changes to save — the vendor is already exactly like this.");

    const warnings: string[] = [];
    if (editingVendor && code !== editingVendor.code)
      warnings.push(`Code changes ${editingVendor.code} → ${code}: ledger book numbers are derived from the code, so printed historical ledgers will show the new code.`);
    const dupName = vendors.find(
      (v) => v.id !== editingVendor?.id && v.name.toLowerCase() === name.toLowerCase()
    );
    if (dupName) warnings.push(`Another vendor is already named "${dupName.name}" (code ${dupName.code}) — identical names make ledgers and search ambiguous.`);
    if (opening < 0)
      warnings.push(`Negative opening (${fmtSide(opening, "CR")}) means the vendor owes us an advance, not that we owe them.`);
    if (editingVendor && (opening !== editingVendor.openingBalance || vendorForm.openingDate !== editingVendor.openingDate)) {
      const resulting = DemoStore.vendorBalance(editingVendor.id) + (opening - editingVendor.openingBalance);
      warnings.push(`Opening changes ${fmtSide(editingVendor.openingBalance, "CR")} on ${fmtDate(editingVendor.openingDate)} → ${fmtSide(opening, "CR")} on ${fmtDate(vendorForm.openingDate)}; the vendor balance becomes ${fmtSide(resulting, "CR")}. This changes the vendor's ledger from the opening date.`);
    }
    if (editingVendor && editingVendor.status === "active" && vendorForm.status === "inactive") {
      const pending = DemoStore.getFuelEntries().filter(
        (e) => e.vendorId === editingVendor.id && e.status === "pending"
      ).length;
      warnings.push(`Deactivating: ${pending} pending fuel entr${pending === 1 ? "y" : "ies"}, current balance ${fmtSide(DemoStore.vendorBalance(editingVendor.id), "CR")}. New fuel entries will be blocked; payments and approving already-pending entries can still settle the balance.`);
    }
    const key = `vendor:${editingVendor?.id ?? "new"}`;
    if (warnings.length > 0 && confirmKey !== key) {
      setConfirmKey(key);
      modalFail(`${warnings.join(" ")} Click "Confirm & Save" to proceed.`);
      return;
    }
    const result = editingVendor
      ? DemoStore.updateVendor(editingVendor.id, payload)
      : DemoStore.addVendor(payload);
    if (!result) return modalFail("Could not save the vendor — please re-check the code, rate and opening date above.");
    setConfirmKey(null);
    ok(`Vendor "${result.name}" (${result.code}) ${editingVendor ? "updated" : "added"}.`);
    setVendorModal(false);
  };

  // ---- Sites --------------------------------------------------------------
  const openAddSite = () => {
    setEditingSite(null);
    setSiteForm({
      code: "", name: "", city: "", clientName: "",
      steamRatePerTon: medianSiteRate(sites),
      foremanName: "", foremanPhone: "", openingBalance: "0",
      openingDate: todayIso(), status: "active",
    });
    openModal();
    setSiteModal(true);
  };
  const openEditSite = (s: Site) => {
    setEditingSite(s);
    setSiteForm({
      code: s.code, name: s.name, city: s.city, clientName: s.clientName,
      steamRatePerTon: String(s.steamRatePerTon), foremanName: s.foremanName,
      foremanPhone: s.foremanPhone, openingBalance: String(s.openingBalance),
      openingDate: s.openingDate, status: s.status,
    });
    openModal();
    setSiteModal(true);
  };
  const saveSite = () => {
    const code = siteForm.code.trim();
    const name = siteForm.name.trim();
    if (!code) return fieldFail("site-code", "Enter the factory code.");
    const dupCode = sites.find(
      (x) => x.id !== editingSite?.id && x.code.toLowerCase() === code.toLowerCase()
    );
    if (dupCode) return fieldFail("site-code", `Code "${code}" is already used by site "${dupCode.name}" (codes are case-insensitive).`);
    if (!name) return fieldFail("site-name", "Enter the factory name.");
    for (const [id, label, value] of [
      ["site-code", "Code", code], ["site-name", "Site name", name],
      ["site-city", "City", siteForm.city], ["site-client", "Client name", siteForm.clientName],
      ["site-foreman", "Foreman name", siteForm.foremanName],
      ["site-foreman-phone", "Foreman phone", siteForm.foremanPhone],
    ] as const) {
      const err = tooLong(label, value);
      if (err) return fieldFail(id, err);
    }
    if (siteForm.steamRatePerTon.trim() === "")
      return fieldFail("site-rate", "Enter the steam rate (Rs. per ton, more than zero).");
    const rate = Number(siteForm.steamRatePerTon);
    if (!(rate > 0)) return fieldFail("site-rate", "Steam rate must be above zero.");
    if (rate > MAX_RATE) return fieldFail("site-rate", `Steam rate is too large (max Rs. ${MAX_RATE.toLocaleString("en-PK")} per ton).`);
    if (siteForm.openingBalance.trim() === "")
      return fieldFail("site-opening", "Enter the opening balance — type 0 if there is no opening balance (a cleared box is not saved as 0).");
    const opening = parseOpening(siteForm.openingBalance);
    if (opening === null) return fieldFail("site-opening", "Opening balance must be a number within a sane range.");
    const dateErr = openingDateError(siteForm.openingDate);
    if (dateErr) return fieldFail("site-opening-date", dateErr);

    // The assigned Foreman user owns the display copy (sync-on-save).
    const siteForemen = editingSite
      ? users.filter((u) => u.role === "Foreman" && u.siteId === editingSite.id)
      : [];
    const assignedForeman =
      siteForemen.find((u) => u.name === editingSite?.foremanName) ?? siteForemen[0];
    const payload = {
      code, name,
      city: siteForm.city.trim(),
      clientName: siteForm.clientName.trim(),
      steamRatePerTon: rate,
      foremanName: assignedForeman ? assignedForeman.name : siteForm.foremanName.trim(),
      foremanPhone: assignedForeman ? assignedForeman.phone : siteForm.foremanPhone.trim(),
      openingBalance: opening,
      openingDate: siteForm.openingDate,
      status: siteForm.status,
    };
    if (
      editingSite &&
      payload.code === editingSite.code && payload.name === editingSite.name &&
      payload.city === editingSite.city && payload.clientName === editingSite.clientName &&
      payload.steamRatePerTon === editingSite.steamRatePerTon &&
      payload.foremanName === editingSite.foremanName &&
      payload.foremanPhone === editingSite.foremanPhone &&
      payload.openingBalance === editingSite.openingBalance &&
      payload.openingDate === editingSite.openingDate &&
      payload.status === editingSite.status &&
      !assignedForeman
    ) return modalFail("No changes to save — the site is already exactly like this.");
    if (
      editingSite && assignedForeman &&
      payload.code === editingSite.code && payload.name === editingSite.name &&
      payload.city === editingSite.city && payload.clientName === editingSite.clientName &&
      payload.steamRatePerTon === editingSite.steamRatePerTon &&
      payload.openingBalance === editingSite.openingBalance &&
      payload.openingDate === editingSite.openingDate &&
      payload.status === editingSite.status &&
      siteForm.foremanName.trim() === assignedForeman.name &&
      siteForm.foremanPhone.trim() === assignedForeman.phone
    ) return modalFail("No changes to save — the site is already exactly like this.");

    const warnings: string[] = [];
    if (editingSite && code !== editingSite.code)
      warnings.push(`Code changes ${editingSite.code} → ${code}: ledger book numbers are derived from the code, so printed historical ledgers will show the new code.`);
    const dupName = sites.find(
      (x) => x.id !== editingSite?.id && x.name.toLowerCase() === name.toLowerCase()
    );
    if (dupName) warnings.push(`Another site is already named "${dupName.name}" (code ${dupName.code}) — identical names make ledgers and search ambiguous.`);
    if (opening < 0)
      warnings.push(`Negative opening (${fmtSide(opening, "DB")}) means we owe the client, not that the client owes us.`);
    if (assignedForeman &&
        (siteForm.foremanName.trim() !== assignedForeman.name ||
         siteForm.foremanPhone.trim() !== assignedForeman.phone))
      warnings.push(`Foreman display syncs from the assigned user "${assignedForeman.name}" (${assignedForeman.phone || "no phone"}) on save — the typed foreman name/phone will be replaced. Edit the user in Users & Roles to change it.`);
    if (editingSite && (opening !== editingSite.openingBalance || siteForm.openingDate !== editingSite.openingDate)) {
      const resulting = DemoStore.clientBalance(editingSite.id) + (opening - editingSite.openingBalance);
      warnings.push(`Opening changes ${fmtSide(editingSite.openingBalance, "DB")} on ${fmtDate(editingSite.openingDate)} → ${fmtSide(opening, "DB")} on ${fmtDate(siteForm.openingDate)}; the factory balance becomes ${fmtSide(resulting, "DB")}. This changes the factory's ledger from the opening date.`);
    }
    if (editingSite && editingSite.status === "active" && siteForm.status === "inactive") {
      const pendingFuel = DemoStore.getFuelEntries().filter(
        (e) => e.siteId === editingSite.id && e.status === "pending").length;
      const pendingSteam = DemoStore.getSteamEntries().filter(
        (e) => e.siteId === editingSite.id && e.status === "pending").length;
      const pendingExp = DemoStore.getExpenses().filter(
        (e) => e.siteId === editingSite.id && e.status === "pending").length;
      const foremen = users.filter((u) => u.role === "Foreman" && u.siteId === editingSite.id).length;
      const staff = DemoStore.getStaff().filter(
        (m) => m.siteId === editingSite.id && m.status === "active").length;
      const stock = warehouse.filter((w) => w.siteId === editingSite.id)
        .reduce((sum, w) => sum + w.balance, 0);
      warnings.push(`Deactivating: ${pendingFuel + pendingSteam + pendingExp} pending entries (${pendingFuel} fuel, ${pendingSteam} steam, ${pendingExp} expenses), ${foremen} assigned foreman user(s), ${staff} active staff, ${stock.toLocaleString("en-PK", { maximumFractionDigits: 2 })} Monds in warehouse stock, client balance ${fmtSide(DemoStore.clientBalance(editingSite.id), "DB")}. New fuel/steam/expense entries will be blocked (the foreman's field app included); receipts and approving already-pending entries can still settle.`);
    }
    const key = `site:${editingSite?.id ?? "new"}`;
    if (warnings.length > 0 && confirmKey !== key) {
      setConfirmKey(key);
      modalFail(`${warnings.join(" ")} Click "Confirm & Save" to proceed.`);
      return;
    }
    const result = editingSite
      ? DemoStore.updateSite(editingSite.id, payload)
      : DemoStore.addSite(payload);
    if (!result) return modalFail("Could not save the factory — please re-check the code, rate and opening date above.");
    setConfirmKey(null);
    ok(`Site "${result.name}" (${result.code}) ${editingSite ? "updated" : "added"}.`);
    setSiteModal(false);
  };

  // ---- Fuel items ---------------------------------------------------------
  const fuelRefs = (item: FuelItem) => ({
    entries: DemoStore.getFuelEntries().filter((e) => e.fuelItemId === item.id).length,
    movements: DemoStore.getWarehouseMovements().filter((m) => m.fuelItemId === item.id).length,
    boilers: DemoStore.getBoilers().filter((b) => b.fuelItems.includes(item.id)).length,
  });
  const openEditFuel = (item: FuelItem) => {
    setEditingFuel(item);
    setFuelForm({ code: item.code, name: item.name });
    setFieldErrors({});
    setNotice(null);
  };
  const saveFuelItem = () => {
    const code = fuelForm.code.trim();
    const name = fuelForm.name.trim();
    if (!code) return fieldFail("fuel-code", "Enter the fuel item code.", false);
    const dupCode = fuelItems.find(
      (x) => x.id !== editingFuel?.id && x.code.toLowerCase() === code.toLowerCase()
    );
    if (dupCode) return fieldFail("fuel-code", `Code "${code}" is already used by fuel item "${dupCode.name}" (codes are case-insensitive).`, false);
    if (!name) return fieldFail("fuel-name", "Enter the fuel item name.", false);
    const dupName = fuelItems.find(
      (x) => x.id !== editingFuel?.id && x.name.toLowerCase() === name.toLowerCase()
    );
    if (dupName) return fieldFail("fuel-name", `A fuel item named "${dupName.name}" already exists (code ${dupName.code}).`, false);
    for (const [id, label, value] of [["fuel-code", "Code", code], ["fuel-name", "Fuel item name", name]] as const) {
      const err = tooLong(label, value);
      if (err) return fieldFail(id, err, false);
    }
    if (editingFuel && code === editingFuel.code && name === editingFuel.name)
      return fail("No changes to save — the fuel item is already exactly like this.");
    if (editingFuel && code !== editingFuel.code && confirmKey !== `fuel:${editingFuel.id}`) {
      setConfirmKey(`fuel:${editingFuel.id}`);
      return fail(`Code changes ${editingFuel.code} → ${code}: warehouse/ledger references display the current code, so historical printouts will show the new code. Click "Confirm & Save" to proceed.`);
    }
    const result = editingFuel
      ? DemoStore.updateFuelItem(editingFuel.id, { code, name })
      : DemoStore.addFuelItem({ code, name });
    if (!result) return fail("Could not save the fuel item — please re-check the code and name above.");
    setConfirmKey(null);
    ok(`Fuel item "${result.name}" (${result.code}) ${editingFuel ? "updated" : "added"}.`);
    setEditingFuel(null);
    setFuelForm({ code: "", name: "" });
  };
  const deleteFuelItem = (item: FuelItem) => {
    const refs = fuelRefs(item);
    if (refs.entries + refs.movements + refs.boilers > 0) {
      setConfirmDeleteFuelId(null);
      fail(`"${item.name}" cannot be deleted: it is referenced by ${refs.entries} fuel entries, ${refs.movements} warehouse movements and ${refs.boilers} boiler(s). Only unused items can be deleted.`);
      return;
    }
    if (confirmDeleteFuelId !== item.id) {
      setConfirmDeleteFuelId(item.id);
      return;
    }
    const result = DemoStore.deleteFuelItem(item.id);
    setConfirmDeleteFuelId(null);
    if (!result) fail(`Could not delete "${item.name}" — it is used by entries, movements or boilers.`);
    else {
      if (editingFuel?.id === item.id) {
        setEditingFuel(null);
        setFuelForm({ code: "", name: "" });
      }
      ok(`Fuel item "${item.name}" deleted.`);
    }
  };

  // ---- Accounts -----------------------------------------------------------
  const saveAccount = (account: MoneyAccount) => {
    const edit = accountEdits[account.id];
    if (!edit) return;
    if (edit.openingBalance.trim() === "")
      return fieldFail(`acct-open-${account.id}`, `Enter the opening balance for ${account.name} — type 0 if there is no opening balance (a cleared box is not saved as 0).`, false);
    const opening = parseOpening(edit.openingBalance);
    if (opening === null)
      return fieldFail(`acct-open-${account.id}`, "Opening balance must be a number within a sane range.", false);
    const dateErr = openingDateError(edit.openingDate);
    if (dateErr) return fieldFail(`acct-date-${account.id}`, dateErr, false);
    if (opening === account.openingBalance && edit.openingDate === account.openingDate)
      return fail(`No changes to save — ${account.name} opening is already ${fmtSide(opening, "DB")} on ${edit.openingDate}.`);

    const balance = DemoStore.accountBalance(account.id);
    const resulting = balance + (opening - account.openingBalance);
    const warnings: string[] = [];
    if (opening !== account.openingBalance || edit.openingDate !== account.openingDate)
      warnings.push(`Opening for ${account.name} changes ${fmtSide(account.openingBalance, "DB")} on ${fmtDate(account.openingDate)} → ${fmtSide(opening, "DB")} on ${fmtDate(edit.openingDate)}; the current balance becomes ${fmtSide(resulting, "DB")} (from ${fmtSide(balance, "DB")}). This changes the account ledger from the opening date.`);
    if (opening < 0 || resulting < 0)
      warnings.push(`This leaves ${account.name} negative (${fmtSide(resulting, "DB")}): out-payments, expenses and salaries from this account will be blocked by the overdraft guard until money comes in.`);
    const key = `account:${account.id}`;
    if (warnings.length > 0 && confirmKey !== key) {
      setConfirmKey(key);
      fail(`${warnings.join(" ")} Click "Confirm opening change" to save.`);
      return;
    }
    const result = DemoStore.updateAccount(account.id, { openingBalance: opening, openingDate: edit.openingDate });
    if (!result) return fail("Could not save the account opening — please re-check the amount and date above.");
    setConfirmKey(null);
    ok(`${account.name} opening saved — ${fmtSide(opening, "DB")} on ${edit.openingDate}; current balance ${fmtSide(DemoStore.accountBalance(account.id), "DB")}.`);
    setAccountEdits((prev) => {
      const next = { ...prev };
      delete next[account.id];
      return next;
    });
  };

  // ---- Users --------------------------------------------------------------
  const isSoleAdmin = (u: AppUser) => u.role === "Admin" && adminCount <= 1;
  const openAddUser = () => {
    setEditingUser(null);
    // No silent sites[0] default: the site must be picked explicitly
    // (an inactive first site would brick the foreman's field app).
    setUserForm({ name: "", role: "Foreman", siteId: "", phone: "" });
    openModal();
    setUserModal(true);
  };
  const openEditUser = (u: AppUser) => {
    setEditingUser(u);
    setUserForm({ name: u.name, role: u.role, siteId: u.siteId ?? "", phone: u.phone });
    openModal();
    setUserModal(true);
  };
  const saveUser = () => {
    const name = userForm.name.trim();
    if (!name) return fieldFail("user-name", "Enter the user name.");
    const dupName = users.find(
      (u) => u.id !== editingUser?.id && u.name.toLowerCase() === name.toLowerCase()
    );
    if (dupName) return fieldFail("user-name", `A user named "${dupName.name}" already exists — login names must be unique.`);
    for (const [id, label, value] of [["user-name", "Name", name], ["user-phone", "Phone", userForm.phone]] as const) {
      const err = tooLong(label, value);
      if (err) return fieldFail(id, err);
    }
    // Sole-Admin demotion is blocked upfront, never a fake confirm.
    if (editingUser && isSoleAdmin(editingUser) && userForm.role !== "Admin")
      return fieldFail("user-role", `${editingUser.name} is the ONLY Admin and cannot be demoted to ${userForm.role}. Add another Admin first, then demote.`);
    if (userForm.role === "Foreman" && !userForm.siteId)
      return fieldFail("user-site", "A foreman must be assigned to a site — pick one explicitly.");
    const chosenSite = userForm.role === "Foreman"
      ? sites.find((x) => x.id === userForm.siteId)
      : undefined;
    if (userForm.role === "Foreman" && !chosenSite)
      return fieldFail("user-site", "That site no longer exists — pick a site again.");

    const payload = {
      name,
      role: userForm.role,
      siteId: userForm.role === "Foreman" ? userForm.siteId : null,
      phone: userForm.phone.trim(),
    };
    if (
      editingUser &&
      payload.name === editingUser.name && payload.role === editingUser.role &&
      payload.siteId === editingUser.siteId && payload.phone === editingUser.phone
    ) return modalFail("No changes to save — the user is already exactly like this.");

    const warnings: string[] = [];
    if (chosenSite && chosenSite.status === "inactive")
      warnings.push(`Site "${chosenSite.name}" is INACTIVE: this foreman's field entries will be refused until the site is reactivated.`);
    const key = `user:${editingUser?.id ?? "new"}`;
    if (warnings.length > 0 && confirmKey !== key) {
      setConfirmKey(key);
      modalFail(`${warnings.join(" ")} Click "Confirm & Save" to proceed.`);
      return;
    }
    const result = editingUser
      ? DemoStore.updateUser(editingUser.id, payload)
      : DemoStore.addUser(payload);
    if (!result)
      return modalFail(
        userForm.role === "Foreman"
          ? "Could not save the user — a foreman needs a valid factory and a unique name."
          : "Could not save the user — please check the name is unique."
      );
    setConfirmKey(null);
    ok(`User "${result.name}" (${result.role}) ${editingUser ? "updated" : "added"}.`);
    setUserModal(false);
  };
  const deleteUser = (u: AppUser) => {
    // Blocked upfront with the correct reason; never arm a fake confirm.
    if (isSoleAdmin(u)) {
      setConfirmDeleteUserId(null);
      fail(`${u.name} is the ONLY Admin and cannot be deleted. Add another Admin first, then delete.`);
      return;
    }
    if (activeUser?.id === u.id) {
      setConfirmDeleteUserId(null);
      fail(`${u.name} is the active user and cannot be deleted. Switch the active user first.`);
      return;
    }
    if (confirmDeleteUserId !== u.id) {
      setConfirmDeleteUserId(u.id);
      return;
    }
    const result = DemoStore.deleteUser(u.id);
    setConfirmDeleteUserId(null);
    if (!result)
      fail(
        isSoleAdmin(u)
          ? `Could not delete ${u.name} — they are the only Admin. Add another Admin first.`
          : activeUser?.id === u.id
            ? `Could not delete ${u.name} — they are the active user.`
            : `Could not delete ${u.name}. Please check the details and try again.`
      );
    else ok(`User "${u.name}" deleted.`);
  };

  // ---- Company ------------------------------------------------------------
  const companyDirty = companyName !== null && companyName.trim() !== settings.companyName;
  const saveCompany = () => {
    const name = (companyName ?? settings.companyName).trim();
    if (!name) return fieldFail("company-name", "Company name cannot be empty.", false);
    const err = tooLong("Company name", name);
    if (err) return fieldFail("company-name", err, false);
    if (!companyDirty) return fail("No changes to save — the company name is already exactly like this.");
    const result = DemoStore.updateSettings({ companyName: name });
    if (!result) return fail("Could not save the company name. Please check the details and try again.");
    ok(`Company name saved as "${name}".`);
    setCompanyName(null);
  };

  // Tab keyboard navigation (arrow keys / Home / End, roving tabindex).
  const onTabKeyDown = (e: React.KeyboardEvent) => {
    const idx = TABS.findIndex((t) => t.id === tab);
    let next: number | null = null;
    if (e.key === "ArrowRight") next = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    if (next === null) return;
    e.preventDefault();
    const id = TABS[next]!.id;
    setTab(id);
    document.getElementById(`settings-tab-${id}`)?.focus();
  };

  const statusPill = (status: "active" | "inactive") => (
    <span
      className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold border ${
        status === "active"
          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
          : "bg-gray-100 text-gray-500 border-gray-200"
      }`}
    >
      {status === "active" ? "Active" : "Inactive"}
    </span>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)] font-[family-name:var(--font-display)]">
          Settings
        </h1>
        <p className="text-sm text-[var(--ink-3)] mt-1">
          Vendors, factory sites and steam rates, fuel items, account openings, users and roles.
          Opening balances feed the ledgers directly — change them with care.
        </p>
      </div>

      {notice && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
            notice.kind === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-amber-200 bg-amber-50 text-amber-800"
          }`}
        >
          <span>{notice.text}</span>
          <button
            onClick={() => setNotice(null)}
            aria-label="Dismiss"
            className="shrink-0 w-11 h-11 -my-2 -mr-2 flex items-center justify-center rounded-full hover:bg-black/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Settings sections" onKeyDown={onTabKeyDown}>
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            id={`settings-tab-${id}`}
            role="tab"
            aria-selected={tab === id}
            aria-controls={`settings-panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 px-4 min-h-[44px] rounded-full text-sm font-bold border transition-colors ${
              tab === id
                ? "bg-[#181B20] text-white border-[#181B20]"
                : "bg-white text-gray-700 border-gray-300 hover:border-[#FF6600] hover:text-[#FF6600]"
            }`}
          >
            <Icon className={`w-4 h-4 ${tab === id ? "text-[#FF6600]" : ""}`} />
            {label}
          </button>
        ))}
      </div>

      {tab === "vendors" && (
        <div role="tabpanel" id="settings-panel-vendors" aria-labelledby="settings-tab-vendors">
        <Panel
          title={`Vendors (${vendors.length})`}
          description="Fuel vendors paid by cheque. Opening balance is what we owed them (CR — we owe the vendor) at the opening date."
          action={
            <Button variant="primary" onClick={openAddVendor} className="flex items-center gap-2 min-h-[44px]">
              <Plus className="w-4 h-4" /> Add Vendor
            </Button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-gray-200 text-left text-[11px] uppercase tracking-wider text-gray-400">
                  <th scope="col" className="py-2 pr-3 font-bold">Code</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Vendor</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Phone</th>
                  <th scope="col" className="py-2 pr-3 font-bold text-right">Usual Rate / Mond</th>
                  <th scope="col" className="py-2 pr-3 font-bold text-right">Opening (CR — we owe)</th>
                  <th scope="col" className="py-2 pr-3 font-bold text-right">Balance</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Status</th>
                  <th scope="col" className="py-2 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {vendors.length === 0 && <EmptyRow colSpan={8} text="No vendors yet — add the first fuel vendor." />}
                {vendors.map((v) => {
                  const balance = DemoStore.vendorBalance(v.id);
                  return (
                    <tr key={v.id} className={`border-b border-gray-100 ${v.status === "inactive" ? "opacity-50" : ""}`}>
                      <td className="py-2.5 pr-3 font-mono text-xs">{v.code}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-[var(--ink)]">{v.name}</div>
                        <div className="text-xs text-[var(--ink-3)]">{v.city}</div>
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums text-[var(--ink-2)]">{v.phone || "—"}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{fmtRs(v.usualRatePerMond)}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">
                        {fmtSide(v.openingBalance, "CR")}
                        <div className="text-[11px] text-[var(--ink-3)]">{fmtDate(v.openingDate)}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-bold tabular-nums">
                        {fmtRs(Math.abs(balance))} {balance >= 0 ? "CR" : "DB"}
                      </td>
                      <td className="py-2.5 pr-3">{statusPill(v.status)}</td>
                      <td className="py-2.5 text-right">
                        <button onClick={() => openEditVendor(v)} className={editBtnCls} aria-label={`Edit ${v.name}`}>
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-gray-400 mt-3">
            To retire a vendor, edit it and set status to Inactive — the ledger history stays intact.
            Rate edits only change approval prefill and estimates; approved entries keep their snapshot rate.
          </p>
        </Panel>
        </div>
      )}

      {tab === "sites" && (
        <div role="tabpanel" id="settings-panel-sites" aria-labelledby="settings-tab-sites">
        <Panel
          title={`Factories & Steam Rates (${sites.length})`}
          description="Opening balance is what the factory owed us (DB — factory owes us) at the opening date. Steam rate is per ton."
          action={
            <Button variant="primary" onClick={openAddSite} className="flex items-center gap-2 min-h-[44px]">
              <Plus className="w-4 h-4" /> Add Factory
            </Button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-gray-200 text-left text-[11px] uppercase tracking-wider text-gray-400">
                  <th scope="col" className="py-2 pr-3 font-bold">Code</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Factory</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Foreman</th>
                  <th scope="col" className="py-2 pr-3 font-bold text-right">Steam Rate / Ton</th>
                  <th scope="col" className="py-2 pr-3 font-bold text-right">Opening (DB — owes us)</th>
                  <th scope="col" className="py-2 pr-3 font-bold text-right">Client Balance</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Status</th>
                  <th scope="col" className="py-2 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sites.length === 0 && <EmptyRow colSpan={8} text="No factory sites yet — add the first site." />}
                {sites.map((s) => {
                  const balance = DemoStore.clientBalance(s.id);
                  return (
                    <tr key={s.id} className={`border-b border-gray-100 ${s.status === "inactive" ? "opacity-50" : ""}`}>
                      <td className="py-2.5 pr-3 font-mono text-xs">{s.code}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-[var(--ink)]">{s.name}</div>
                        <div className="text-xs text-[var(--ink-3)]">{s.clientName} · {s.city}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--ink-2)]">
                        {s.foremanName || "—"}
                        {s.foremanPhone && <div className="text-xs text-[var(--ink-3)] tabular-nums">{s.foremanPhone}</div>}
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{fmtRs(s.steamRatePerTon)}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">
                        {fmtSide(s.openingBalance, "DB")}
                        <div className="text-[11px] text-[var(--ink-3)]">{fmtDate(s.openingDate)}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-bold tabular-nums">
                        {fmtRs(Math.abs(balance))} {balance >= 0 ? "DB" : "CR"}
                      </td>
                      <td className="py-2.5 pr-3">{statusPill(s.status)}</td>
                      <td className="py-2.5 text-right">
                        <button onClick={() => openEditSite(s)} className={editBtnCls} aria-label={`Edit ${s.name}`}>
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-gray-400 mt-3">
            To retire a site, edit it and set status to Inactive — the client ledger stays intact.
            Rate edits only change approval prefill and estimates; approved entries keep their snapshot rate.
            The foreman shown here syncs from the assigned Foreman user on save.
          </p>
        </Panel>
        </div>
      )}

      {tab === "fuel" && (
        <div role="tabpanel" id="settings-panel-fuel" aria-labelledby="settings-tab-fuel">
        <Panel title={`Fuel Items (${fuelItems.length})`} description="Fuel is bought and stocked by Monds, per item, per site warehouse. Items can be edited; only unused items (no entries, movements or boilers) can be deleted.">
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-gray-200 text-left text-[11px] uppercase tracking-wider text-gray-400">
                  <th scope="col" className="py-2 pr-3 font-bold">Code</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Item</th>
                  <th scope="col" className="py-2 pr-3 font-bold text-right">Warehouse Stock (all sites)</th>
                  <th scope="col" className="py-2 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {fuelItems.length === 0 && <EmptyRow colSpan={4} text="No fuel items yet — add the first item below." />}
                {fuelItems.map((item) => {
                  const stock = warehouse
                    .filter((w) => w.fuelItemId === item.id)
                    .reduce((sum, w) => sum + w.balance, 0);
                  const refs = fuelRefs(item);
                  const inUse = refs.entries + refs.movements + refs.boilers > 0;
                  return (
                    <tr key={item.id} className="border-b border-gray-100">
                      <td className="py-2.5 pr-3 font-mono text-xs">{item.code}</td>
                      <td className="py-2.5 pr-3 font-bold text-[var(--ink)]">
                        {item.name}
                        {inUse && (
                          <div className="text-[11px] font-normal text-[var(--ink-3)]">
                            In use: {refs.entries} entries · {refs.movements} movements · {refs.boilers} boilers
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">
                        {stock.toLocaleString("en-PK", { maximumFractionDigits: 2 })} Monds
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => openEditFuel(item)} className={editBtnCls} aria-label={`Edit ${item.name}`}>
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            onClick={() => deleteFuelItem(item)}
                            disabled={inUse}
                            title={inUse
                              ? `Cannot delete: referenced by ${refs.entries} fuel entries, ${refs.movements} warehouse movements and ${refs.boilers} boiler(s). Only unused items can be deleted.`
                              : `Delete ${item.name}`}
                            className={confirmDeleteFuelId === item.id
                              ? "flex items-center gap-1 px-3 min-h-[44px] rounded-full text-xs font-bold border bg-red-600 border-red-600 text-white"
                              : deleteBtnCls}
                            aria-label={`Delete ${item.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {confirmDeleteFuelId === item.id ? "Confirm delete" : "Delete"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-end gap-3 mt-5 pt-5 border-t border-gray-100">
            <div className="w-28">
              <label className={labelCls} htmlFor="fuel-code">Code</label>
              <input id="fuel-code" className={cls("fuel-code")} value={fuelForm.code} maxLength={MAX_TEXT}
                aria-invalid={!!fieldErrors["fuel-code"]}
                onChange={(e) => setFuelForm({ ...fuelForm, code: e.target.value })} placeholder="21" />
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className={labelCls} htmlFor="fuel-name">{editingFuel ? `Edit Fuel Item — ${editingFuel.name}` : "New Fuel Item"}</label>
              <input id="fuel-name" className={cls("fuel-name")} value={fuelForm.name} maxLength={MAX_TEXT}
                aria-invalid={!!fieldErrors["fuel-name"]}
                onChange={(e) => setFuelForm({ ...fuelForm, name: e.target.value })} placeholder="e.g. Bagasse" />
            </div>
            {editingFuel && (
              <button onClick={() => { setEditingFuel(null); setFuelForm({ code: "", name: "" }); }}
                className="px-5 min-h-[44px] rounded-full text-sm font-bold bg-white border border-gray-300 text-gray-700">
                Cancel Edit
              </button>
            )}
            <button onClick={saveFuelItem}
              className="flex items-center gap-2 px-5 min-h-[44px] rounded-full text-sm font-bold bg-[#FF6600] text-white hover:bg-[#e55c00]">
              {editingFuel
                ? <><Pencil className="w-4 h-4" /> {confirmKey === `fuel:${editingFuel.id}` ? "Confirm & Save" : "Save Item"}</>
                : <><Plus className="w-4 h-4" /> Add Item</>}
            </button>
          </div>
        </Panel>
        </div>
      )}

      {tab === "accounts" && (
        <div role="tabpanel" id="settings-panel-accounts" aria-labelledby="settings-tab-accounts" className="space-y-4">
          {accounts.length === 0 && (
            <Panel title="Accounts (0)" description="No bank or cash accounts exist yet.">
              <p className="text-sm text-[var(--ink-3)]">There are no accounts to set openings for.</p>
            </Panel>
          )}
          {accounts.length > 0 && (
            <p className="text-xs text-gray-400">
              Expenses and salaries always post to the FIRST bank / FIRST cash account below.
              A second account of the same kind only moves via explicit payments naming it.
            </p>
          )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {accounts.map((account) => {
            const edit = accountEdits[account.id] ?? {
              openingBalance: String(account.openingBalance),
              openingDate: account.openingDate,
            };
            const balance = DemoStore.accountBalance(account.id);
            const isFirstOfKind = accounts.find((a) => a.kind === account.kind)?.id === account.id;
            const sameKindCount = accounts.filter((a) => a.kind === account.kind).length;
            const dirty = !!accountEdits[account.id] &&
              (edit.openingBalance.trim() !== String(account.openingBalance) ||
               edit.openingDate !== account.openingDate);
            return (
              <Panel
                key={account.id}
                title={account.name}
                description={`${account.kind === "bank" ? "Bank" : "Cash"} · Code ${account.code}${account.accountNo ? ` · ${account.accountNo}` : ""}${sameKindCount > 1 ? (isFirstOfKind ? ` · Receives expense/salary postings (first ${account.kind})` : ` · Does NOT receive expense/salary postings — those go to the first ${account.kind} account`) : ""}`}
              >
                <div className="space-y-4">
                  <div className="flex items-end justify-between rounded-2xl bg-[#181B20] text-white px-5 py-4">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Current balance</span>
                    <span className="text-xl font-extrabold tabular-nums">
                      {fmtRs(Math.abs(balance))} {balance >= 0 ? "DB" : "CR"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls} htmlFor={`acct-open-${account.id}`}>Opening Balance (Rs.)</label>
                      <input id={`acct-open-${account.id}`} className={cls(`acct-open-${account.id}`)} type="number" inputMode="numeric"
                        aria-invalid={!!fieldErrors[`acct-open-${account.id}`]}
                        value={edit.openingBalance}
                        onChange={(e) =>
                          setAccountEdits((prev) => ({
                            ...prev,
                            [account.id]: { ...edit, openingBalance: e.target.value },
                          }))
                        } />
                    </div>
                    <div>
                      <label className={labelCls} htmlFor={`acct-date-${account.id}`}>Opening Date</label>
                      <input id={`acct-date-${account.id}`} className={cls(`acct-date-${account.id}`)} type="date"
                        aria-invalid={!!fieldErrors[`acct-date-${account.id}`]}
                        value={edit.openingDate}
                        onChange={(e) =>
                          setAccountEdits((prev) => ({
                            ...prev,
                            [account.id]: { ...edit, openingDate: e.target.value },
                          }))
                        } />
                    </div>
                  </div>
                  <p className="text-xs text-gray-400">
                    Opening was {fmtSide(account.openingBalance, "DB")} on {fmtDate(account.openingDate)}. Changing it
                    changes the account ledger from the opening date and shifts the current balance by the same amount.
                    A negative balance blocks out-payments, expenses and salaries from this account.
                  </p>
                  <div className="flex justify-end">
                    <button onClick={() => saveAccount(account)}
                      disabled={!dirty}
                      className="px-5 min-h-[44px] rounded-full text-sm font-bold bg-[#FF6600] text-white hover:bg-[#e55c00] disabled:bg-gray-200 disabled:text-gray-400">
                      {confirmKey === `account:${account.id}` ? "Confirm opening change" : "Save Opening"}
                    </button>
                  </div>
                </div>
              </Panel>
            );
          })}
        </div>
        </div>
      )}

      {tab === "users" && (
        <div role="tabpanel" id="settings-panel-users" aria-labelledby="settings-tab-users">
        <Panel
          title={`Users & Roles (${users.length})`}
          description="Admin sees everything including Maintenance. Foremen work from the field app at their own site."
          action={
            <Button variant="primary" onClick={openAddUser} className="flex items-center gap-2 min-h-[44px]">
              <Plus className="w-4 h-4" /> Add User
            </Button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-gray-200 text-left text-[11px] uppercase tracking-wider text-gray-400">
                  <th scope="col" className="py-2 pr-3 font-bold">User</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Role</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Factory</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Phone</th>
                  <th scope="col" className="py-2 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 && <EmptyRow colSpan={5} text="No users yet — add the first user." />}
                {users.map((u) => {
                  const site = u.siteId ? DemoStore.siteById(u.siteId) : null;
                  return (
                    <tr key={u.id} className="border-b border-gray-100">
                      <td className="py-2.5 pr-3 font-bold text-[var(--ink)]">
                        {u.name}
                        {activeUser?.id === u.id && (
                          <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-[#FF6600]">
                            Active user
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                          u.role === "Admin"
                            ? "bg-[#181B20] text-white border-[#181B20]"
                            : "bg-gray-100 text-gray-700 border-gray-200"
                        }`}>
                          {u.role}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--ink-2)]">
                        {site ? `${site.name}${site.status === "inactive" ? " (inactive)" : ""}` : "—"}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums text-[var(--ink-2)]">{u.phone || "—"}</td>
                      <td className="py-2.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => openEditUser(u)} className={editBtnCls} aria-label={`Edit ${u.name}`}>
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            onClick={() => deleteUser(u)}
                            disabled={isSoleAdmin(u) || activeUser?.id === u.id}
                            title={
                              isSoleAdmin(u)
                                ? `${u.name} is the ONLY Admin and cannot be deleted. Add another Admin first.`
                                : activeUser?.id === u.id
                                  ? `${u.name} is the active user and cannot be deleted. Switch the active user first.`
                                  : `Delete ${u.name}`
                            }
                            className={confirmDeleteUserId === u.id
                              ? "flex items-center gap-1 px-3 min-h-[44px] rounded-full text-xs font-bold border bg-red-600 border-red-600 text-white"
                              : deleteBtnCls}
                            aria-label={`Delete ${u.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {confirmDeleteUserId === u.id ? "Confirm delete" : "Delete"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {adminCount <= 1 && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 mt-3">
              There is only ONE Admin. That Admin cannot be demoted or deleted — add another Admin first.
            </p>
          )}
          <p className="text-xs text-gray-400 mt-3">
            Saving a Foreman user syncs that site&apos;s foreman name/phone display from the user.
          </p>
        </Panel>
        </div>
      )}

      {tab === "company" && (
        <div role="tabpanel" id="settings-panel-company" aria-labelledby="settings-tab-company">
        <Panel title="Company" description="Shown on ledgers, reports and printouts.">
          <div className="max-w-md space-y-4">
            <div>
              <label className={labelCls} htmlFor="company-name">Company Name</label>
              <input id="company-name" className={cls("company-name")} maxLength={MAX_TEXT}
                aria-invalid={!!fieldErrors["company-name"]}
                value={companyName ?? settings.companyName}
                onChange={(e) => setCompanyName(e.target.value)} />
            </div>
            <button onClick={saveCompany}
              disabled={!companyDirty}
              className="px-5 min-h-[44px] rounded-full text-sm font-bold bg-[#FF6600] text-white hover:bg-[#e55c00] disabled:bg-gray-200 disabled:text-gray-400">
              Save Company Name
            </button>
          </div>
        </Panel>
        </div>
      )}

      {vendorModal && (
        <Modal
          title={editingVendor ? `Edit Vendor — ${editingVendor.name}` : "Add Vendor"}
          onClose={() => setVendorModal(false)}
          onSave={saveVendor}
          saveLabel={
            confirmKey === `vendor:${editingVendor?.id ?? "new"}`
              ? "Confirm & Save"
              : editingVendor
                ? "Save Changes"
                : "Add Vendor"
          }
          error={modalError}
        >
          <Field label="Code" htmlFor="vendor-code">
            <input id="vendor-code" className={cls("vendor-code")} aria-invalid={!!fieldErrors["vendor-code"]} maxLength={MAX_TEXT} value={vendorForm.code}
              onChange={(e) => setVendorForm({ ...vendorForm, code: e.target.value })} placeholder="50130" />
          </Field>
          <Field label="Phone" htmlFor="vendor-phone">
            <input id="vendor-phone" className={cls("vendor-phone")} aria-invalid={!!fieldErrors["vendor-phone"]} maxLength={MAX_TEXT} value={vendorForm.phone}
              onChange={(e) => setVendorForm({ ...vendorForm, phone: e.target.value })} placeholder="03xx-xxxxxxx" />
          </Field>
          <Field label="Vendor Name" htmlFor="vendor-name" wide>
            <input id="vendor-name" className={cls("vendor-name")} aria-invalid={!!fieldErrors["vendor-name"]} maxLength={MAX_TEXT} value={vendorForm.name}
              onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })} placeholder="e.g. WAJID KHAN" />
          </Field>
          <Field label="City" htmlFor="vendor-city">
            <input id="vendor-city" className={cls("vendor-city")} aria-invalid={!!fieldErrors["vendor-city"]} maxLength={MAX_TEXT} value={vendorForm.city}
              onChange={(e) => setVendorForm({ ...vendorForm, city: e.target.value })} placeholder="Faisalabad" />
          </Field>
          <Field label="Usual Rate (Rs. / Mond)" htmlFor="vendor-rate">
            <input id="vendor-rate" className={cls("vendor-rate")} aria-invalid={!!fieldErrors["vendor-rate"]} maxLength={MAX_TEXT} type="number" min="0" inputMode="numeric"
              value={vendorForm.usualRatePerMond}
              onChange={(e) => setVendorForm({ ...vendorForm, usualRatePerMond: e.target.value })} placeholder="650" />
          </Field>
          <Field label="Opening Balance CR — we owe the vendor (Rs.)" htmlFor="vendor-opening">
            <input id="vendor-opening" className={cls("vendor-opening")} aria-invalid={!!fieldErrors["vendor-opening"]} maxLength={MAX_TEXT} type="number" inputMode="numeric"
              value={vendorForm.openingBalance}
              onChange={(e) => { setConfirmKey(null); setVendorForm({ ...vendorForm, openingBalance: e.target.value }); }} />
          </Field>
          <Field label="Opening Date" htmlFor="vendor-opening-date">
            <input id="vendor-opening-date" className={cls("vendor-opening-date")} aria-invalid={!!fieldErrors["vendor-opening-date"]} maxLength={MAX_TEXT} type="date" value={vendorForm.openingDate}
              onChange={(e) => { setConfirmKey(null); setVendorForm({ ...vendorForm, openingDate: e.target.value }); }} />
          </Field>
          <Field label="Status" htmlFor="vendor-status">
            <select id="vendor-status" className={inputCls} value={vendorForm.status}
              onChange={(e) => setVendorForm({ ...vendorForm, status: e.target.value as Vendor["status"] })}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </Field>
          <p className="sm:col-span-2 text-xs text-gray-400">
            Usual rate only prefills approvals and estimates; approved entries keep their snapshot rate.
            {editingVendor ? " Changing the code rewrites ledger book numbers, including on historical printouts." : ""}
          </p>
        </Modal>
      )}

      {siteModal && (
        <Modal
          title={editingSite ? `Edit Factory — ${editingSite.name}` : "Add Factory"}
          onClose={() => setSiteModal(false)}
          onSave={saveSite}
          saveLabel={
            confirmKey === `site:${editingSite?.id ?? "new"}`
              ? "Confirm & Save"
              : editingSite
                ? "Save Changes"
                : "Add Factory"
          }
          error={modalError}
        >
          <Field label="Code" htmlFor="site-code">
            <input id="site-code" className={cls("site-code")} aria-invalid={!!fieldErrors["site-code"]} maxLength={MAX_TEXT} value={siteForm.code}
              onChange={(e) => setSiteForm({ ...siteForm, code: e.target.value })} placeholder="27" />
          </Field>
          <Field label="City" htmlFor="site-city">
            <input id="site-city" className={cls("site-city")} aria-invalid={!!fieldErrors["site-city"]} maxLength={MAX_TEXT} value={siteForm.city}
              onChange={(e) => setSiteForm({ ...siteForm, city: e.target.value })} placeholder="Faisalabad" />
          </Field>
          <Field label="Site Name" htmlFor="site-name" wide>
            <input id="site-name" className={cls("site-name")} aria-invalid={!!fieldErrors["site-name"]} maxLength={MAX_TEXT} value={siteForm.name}
              onChange={(e) => setSiteForm({ ...siteForm, name: e.target.value })} placeholder="e.g. Hilal" />
          </Field>
          <Field label="Client Name" htmlFor="site-client" wide>
            <input id="site-client" className={cls("site-client")} aria-invalid={!!fieldErrors["site-client"]} maxLength={MAX_TEXT} value={siteForm.clientName}
              onChange={(e) => setSiteForm({ ...siteForm, clientName: e.target.value })}
              placeholder="e.g. Hilal Foods" />
          </Field>
          <Field label="Steam Rate (Rs. / Ton)" htmlFor="site-rate">
            <input id="site-rate" className={cls("site-rate")} aria-invalid={!!fieldErrors["site-rate"]} maxLength={MAX_TEXT} type="number" min="0" inputMode="numeric"
              value={siteForm.steamRatePerTon}
              onChange={(e) => setSiteForm({ ...siteForm, steamRatePerTon: e.target.value })} />
          </Field>
          <Field label="Status" htmlFor="site-status">
            <select id="site-status" className={inputCls} value={siteForm.status}
              onChange={(e) => setSiteForm({ ...siteForm, status: e.target.value as Site["status"] })}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </Field>
          <Field label="Foreman Name" htmlFor="site-foreman">
            <input id="site-foreman" className={cls("site-foreman")} aria-invalid={!!fieldErrors["site-foreman"]} maxLength={MAX_TEXT} value={siteForm.foremanName}
              onChange={(e) => setSiteForm({ ...siteForm, foremanName: e.target.value })} />
          </Field>
          <Field label="Foreman Phone" htmlFor="site-foreman-phone">
            <input id="site-foreman-phone" className={cls("site-foreman-phone")} aria-invalid={!!fieldErrors["site-foreman-phone"]} maxLength={MAX_TEXT} value={siteForm.foremanPhone}
              onChange={(e) => setSiteForm({ ...siteForm, foremanPhone: e.target.value })} placeholder="03xx-xxxxxxx" />
          </Field>
          <Field label="Opening Balance DB — factory owes us (Rs.)" htmlFor="site-opening">
            <input id="site-opening" className={cls("site-opening")} aria-invalid={!!fieldErrors["site-opening"]} maxLength={MAX_TEXT} type="number" inputMode="numeric"
              value={siteForm.openingBalance}
              onChange={(e) => { setConfirmKey(null); setSiteForm({ ...siteForm, openingBalance: e.target.value }); }} />
          </Field>
          <Field label="Opening Date" htmlFor="site-opening-date">
            <input id="site-opening-date" className={cls("site-opening-date")} aria-invalid={!!fieldErrors["site-opening-date"]} maxLength={MAX_TEXT} type="date" value={siteForm.openingDate}
              onChange={(e) => { setConfirmKey(null); setSiteForm({ ...siteForm, openingDate: e.target.value }); }} />
          </Field>
          <p className="sm:col-span-2 text-xs text-gray-400">
            Steam rate only prefills approvals and estimates; approved entries keep their snapshot rate.
            {editingSite && users.some((u) => u.role === "Foreman" && u.siteId === editingSite.id)
              ? " Foreman name/phone sync from the assigned Foreman user on save — edit that user to change them."
              : " No Foreman user is assigned yet; the typed foreman name/phone will show until one is."}
            {editingSite ? " Changing the code rewrites ledger book numbers, including on historical printouts." : ""}
          </p>
        </Modal>
      )}

      {userModal && (
        <Modal
          title={editingUser ? `Edit User — ${editingUser.name}` : "Add User"}
          onClose={() => setUserModal(false)}
          onSave={saveUser}
          saveLabel={
            confirmKey === `user:${editingUser?.id ?? "new"}`
              ? "Confirm & Save"
              : editingUser
                ? "Save Changes"
                : "Add User"
          }
          error={modalError}
        >
          <Field label="Name" htmlFor="user-name" wide>
            <input id="user-name" className={cls("user-name")} aria-invalid={!!fieldErrors["user-name"]} maxLength={MAX_TEXT} value={userForm.name}
              onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} />
          </Field>
          <Field label="Role" htmlFor="user-role">
            <select id="user-role" className={cls("user-role")} aria-invalid={!!fieldErrors["user-role"]} value={userForm.role}
              onChange={(e) => setUserForm({ ...userForm, role: e.target.value as Role })}>
              {ROLES.map((r) => (
                <option
                  key={r}
                  value={r}
                  disabled={!!editingUser && isSoleAdmin(editingUser) && r !== "Admin"}
                >
                  {r}{editingUser && isSoleAdmin(editingUser) && r !== "Admin" ? " (add another Admin first)" : ""}
                </option>
              ))}
            </select>
          </Field>
          {editingUser && isSoleAdmin(editingUser) && (
            <p className="sm:col-span-2 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm font-semibold text-amber-800">
              {editingUser.name} is the ONLY Admin, so the role cannot be changed here.
              Add another Admin first, then demote.
            </p>
          )}
          <Field label="Phone" htmlFor="user-phone">
            <input id="user-phone" className={cls("user-phone")} aria-invalid={!!fieldErrors["user-phone"]} maxLength={MAX_TEXT} value={userForm.phone}
              onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })} placeholder="03xx-xxxxxxx" />
          </Field>
          {userForm.role === "Foreman" && (
            <Field label="Foreman Site" htmlFor="user-site" wide>
              <select id="user-site" className={cls("user-site")} aria-invalid={!!fieldErrors["user-site"]} value={userForm.siteId}
                onChange={(e) => setUserForm({ ...userForm, siteId: e.target.value })}>
                <option value="">Select site…</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {s.clientName}{s.status === "inactive" ? " (INACTIVE — field entries will be refused)" : ""}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {userForm.role === "Foreman" && userForm.siteId &&
            sites.find((x) => x.id === userForm.siteId)?.status === "inactive" && (
            <p className="sm:col-span-2 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm font-semibold text-amber-800">
              That site is INACTIVE — this foreman&apos;s field entries will be refused until it is reactivated.
            </p>
          )}
          {userForm.role === "Foreman" && (
            <p className="sm:col-span-2 text-xs text-gray-400">
              Saving syncs the site&apos;s foreman name/phone display from this user.
            </p>
          )}
        </Modal>
      )}
    </div>
  );
}
