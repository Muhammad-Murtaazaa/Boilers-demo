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

// Settings — simple CRUD for the client model: vendors, factory sites and
// steam rates, fuel items, Alfalah/Cash account openings, users & roles,
// company name. Vendors/sites are deactivated rather than deleted so their
// ledgers stay intact (the store has no delete for them, by design).

// Contract gaps (see module report): the spec mutation list has no
// addFuelItem and no account-opening update. If the store provides these,
// we use them; otherwise the tab explains instead of failing silently.
interface StoreExtras {
  addFuelItem?: (input: { code: string; name: string }) => FuelItem | null;
  updateAccount?: (id: string, patch: Partial<MoneyAccount>) => MoneyAccount | null;
  updateMoneyAccount?: (id: string, patch: Partial<MoneyAccount>) => MoneyAccount | null;
}
const extras = DemoStore as typeof DemoStore & StoreExtras;

function fmtRs(n: number): string {
  return `Rs. ${n.toLocaleString("en-PK", { maximumFractionDigits: Number.isInteger(n) ? 0 : 2 })}`;
}

function fmtDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return d && m && y ? `${d}/${m}/${y}` : iso;
}

const inputCls =
  "w-full min-h-[44px] px-3 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-[#FF6600]/40";
const labelCls = "block text-xs font-bold text-[var(--ink-2)] mb-1 uppercase tracking-wide";
const editBtnCls =
  "flex items-center gap-1 px-3 min-h-[44px] rounded-full text-xs font-bold bg-white border border-gray-300 text-gray-700 hover:border-[#FF6600] hover:text-[#FF6600]";

type TabId = "vendors" | "sites" | "fuel" | "accounts" | "users" | "company";
const TABS: { id: TabId; label: string; icon: typeof Truck }[] = [
  { id: "vendors", label: "Vendors", icon: Truck },
  { id: "sites", label: "Sites & Rates", icon: Building2 },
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
  children,
}: {
  title: string;
  onClose: () => void;
  onSave: () => void;
  saveLabel: string;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg bg-white rounded-3xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-gray-900 font-[family-name:var(--font-display)]">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="p-2">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{children}</div>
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
      </div>
    </div>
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

export default function SettingsPage() {
  const [, setTick] = useState(0);
  const [tab, setTab] = useState<TabId>("vendors");
  const [notice, setNotice] = useState<string | null>(null);

  // Vendor form
  const [vendorModal, setVendorModal] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [vendorForm, setVendorForm] = useState({
    code: "", name: "", phone: "", city: "", openingBalance: "0",
    openingDate: "2026-10-31", usualRatePerMond: "", status: "active" as Vendor["status"],
  });

  // Site form
  const [siteModal, setSiteModal] = useState(false);
  const [editingSite, setEditingSite] = useState<Site | null>(null);
  const [siteForm, setSiteForm] = useState({
    code: "", name: "", city: "", clientName: "", steamRatePerTon: "",
    foremanName: "", foremanPhone: "", openingBalance: "0",
    openingDate: "2026-10-31", status: "active" as Site["status"],
  });

  // Fuel item add
  const [fuelForm, setFuelForm] = useState({ code: "", name: "" });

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

  const fail = (msg: string) => setNotice(msg);
  const ok = () => setNotice(null);

  // ---- Vendors ------------------------------------------------------------
  const openAddVendor = () => {
    setEditingVendor(null);
    setVendorForm({
      code: "", name: "", phone: "", city: "", openingBalance: "0",
      openingDate: "2026-10-31", usualRatePerMond: "", status: "active",
    });
    setVendorModal(true);
  };
  const openEditVendor = (v: Vendor) => {
    setEditingVendor(v);
    setVendorForm({
      code: v.code, name: v.name, phone: v.phone, city: v.city,
      openingBalance: String(v.openingBalance), openingDate: v.openingDate,
      usualRatePerMond: String(v.usualRatePerMond), status: v.status,
    });
    setVendorModal(true);
  };
  const saveVendor = () => {
    const opening = Number(vendorForm.openingBalance);
    const rate = Number(vendorForm.usualRatePerMond);
    if (!vendorForm.code.trim() || !vendorForm.name.trim() || Number.isNaN(opening) || !(rate > 0)) {
      fail("Vendor code, name, opening balance and a usual rate above zero are required.");
      return;
    }
    const payload = {
      code: vendorForm.code.trim(),
      name: vendorForm.name.trim(),
      phone: vendorForm.phone.trim(),
      city: vendorForm.city.trim(),
      openingBalance: opening,
      openingDate: vendorForm.openingDate,
      usualRatePerMond: rate,
      status: vendorForm.status,
    };
    const result = editingVendor
      ? DemoStore.updateVendor(editingVendor.id, payload)
      : DemoStore.addVendor(payload);
    if (!result) return fail("Saving the vendor was refused by the store.");
    ok();
    setVendorModal(false);
  };

  // ---- Sites --------------------------------------------------------------
  const openAddSite = () => {
    setEditingSite(null);
    setSiteForm({
      code: "", name: "", city: "", clientName: "", steamRatePerTon: "5200",
      foremanName: "", foremanPhone: "", openingBalance: "0",
      openingDate: "2026-10-31", status: "active",
    });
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
    setSiteModal(true);
  };
  const saveSite = () => {
    const rate = Number(siteForm.steamRatePerTon);
    const opening = Number(siteForm.openingBalance);
    if (!siteForm.code.trim() || !siteForm.name.trim() || !(rate > 0) || Number.isNaN(opening)) {
      fail("Site code, name, a steam rate above zero and opening balance are required.");
      return;
    }
    const payload = {
      code: siteForm.code.trim(),
      name: siteForm.name.trim(),
      city: siteForm.city.trim(),
      clientName: siteForm.clientName.trim(),
      steamRatePerTon: rate,
      foremanName: siteForm.foremanName.trim(),
      foremanPhone: siteForm.foremanPhone.trim(),
      openingBalance: opening,
      openingDate: siteForm.openingDate,
      status: siteForm.status,
    };
    const result = editingSite
      ? DemoStore.updateSite(editingSite.id, payload)
      : DemoStore.addSite(payload);
    if (!result) return fail("Saving the site was refused by the store.");
    ok();
    setSiteModal(false);
  };

  // ---- Fuel items ---------------------------------------------------------
  const addFuelItem = () => {
    if (!fuelForm.code.trim() || !fuelForm.name.trim()) {
      fail("Fuel item code and name are required.");
      return;
    }
    if (!extras.addFuelItem) {
      fail("The store has no addFuelItem method yet (contract gap — see module report), so new fuel items cannot be saved from here.");
      return;
    }
    const result = extras.addFuelItem({ code: fuelForm.code.trim(), name: fuelForm.name.trim() });
    if (!result) return fail("Adding the fuel item was refused by the store.");
    ok();
    setFuelForm({ code: "", name: "" });
  };

  // ---- Accounts -----------------------------------------------------------
  const saveAccount = (account: MoneyAccount) => {
    const edit = accountEdits[account.id];
    if (!edit) return;
    const opening = Number(edit.openingBalance);
    if (Number.isNaN(opening)) return fail("Opening balance must be a number.");
    const update = extras.updateAccount ?? extras.updateMoneyAccount;
    if (!update) {
      fail("The store has no account-opening update method yet (contract gap — see module report), so openings are view-only for now.");
      return;
    }
    const result = update(account.id, { openingBalance: opening, openingDate: edit.openingDate });
    if (!result) return fail("Saving the account opening was refused by the store.");
    ok();
    setAccountEdits((prev) => {
      const next = { ...prev };
      delete next[account.id];
      return next;
    });
  };

  // ---- Users --------------------------------------------------------------
  const openAddUser = () => {
    setEditingUser(null);
    setUserForm({ name: "", role: "Foreman", siteId: sites[0]?.id ?? "", phone: "" });
    setUserModal(true);
  };
  const openEditUser = (u: AppUser) => {
    setEditingUser(u);
    setUserForm({ name: u.name, role: u.role, siteId: u.siteId ?? "", phone: u.phone });
    setUserModal(true);
  };
  const saveUser = () => {
    if (!userForm.name.trim()) return fail("User name is required.");
    if (userForm.role === "Foreman" && !userForm.siteId) {
      return fail("A foreman must be assigned to a site.");
    }
    const payload = {
      name: userForm.name.trim(),
      role: userForm.role,
      siteId: userForm.role === "Foreman" ? userForm.siteId : null,
      phone: userForm.phone.trim(),
    };
    const result = editingUser
      ? DemoStore.updateUser(editingUser.id, payload)
      : DemoStore.addUser(payload);
    if (!result) return fail("Saving the user was refused by the store.");
    ok();
    setUserModal(false);
  };
  const deleteUser = (u: AppUser) => {
    if (confirmDeleteUserId !== u.id) {
      setConfirmDeleteUserId(u.id);
      return;
    }
    const result = DemoStore.deleteUser(u.id);
    setConfirmDeleteUserId(null);
    if (!result) fail(`Deleting ${u.name} was refused — the active user cannot be deleted.`);
    else ok();
  };

  // ---- Company ------------------------------------------------------------
  const saveCompany = () => {
    const name = (companyName ?? settings.companyName).trim();
    if (!name) return fail("Company name cannot be empty.");
    DemoStore.updateSettings({ companyName: name });
    ok();
    setCompanyName(null);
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
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} aria-label="Dismiss" className="shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Settings sections">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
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
        <Panel
          title={`Vendors (${vendors.length})`}
          description="Fuel suppliers paid by cheque. Opening balance is what we owed them (CR) at the opening date."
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
                  <th className="py-2 pr-3 font-bold">Code</th>
                  <th className="py-2 pr-3 font-bold">Vendor</th>
                  <th className="py-2 pr-3 font-bold">Phone</th>
                  <th className="py-2 pr-3 font-bold text-right">Usual Rate / Mond</th>
                  <th className="py-2 pr-3 font-bold text-right">Opening (CR)</th>
                  <th className="py-2 pr-3 font-bold text-right">Balance</th>
                  <th className="py-2 pr-3 font-bold">Status</th>
                  <th className="py-2 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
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
                        {fmtRs(v.openingBalance)}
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
          </p>
        </Panel>
      )}

      {tab === "sites" && (
        <Panel
          title={`Factory Sites & Steam Rates (${sites.length})`}
          description="Opening balance is what the client owed us (DB) at the opening date. Steam rate is per ton."
          action={
            <Button variant="primary" onClick={openAddSite} className="flex items-center gap-2 min-h-[44px]">
              <Plus className="w-4 h-4" /> Add Site
            </Button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-gray-200 text-left text-[11px] uppercase tracking-wider text-gray-400">
                  <th className="py-2 pr-3 font-bold">Code</th>
                  <th className="py-2 pr-3 font-bold">Site / Client</th>
                  <th className="py-2 pr-3 font-bold">Foreman</th>
                  <th className="py-2 pr-3 font-bold text-right">Steam Rate / Ton</th>
                  <th className="py-2 pr-3 font-bold text-right">Opening (DB)</th>
                  <th className="py-2 pr-3 font-bold text-right">Client Balance</th>
                  <th className="py-2 pr-3 font-bold">Status</th>
                  <th className="py-2 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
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
                        {fmtRs(s.openingBalance)}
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
          </p>
        </Panel>
      )}

      {tab === "fuel" && (
        <Panel title={`Fuel Items (${fuelItems.length})`} description="Fuel is bought and stocked by Monds, per item, per site warehouse.">
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-gray-200 text-left text-[11px] uppercase tracking-wider text-gray-400">
                  <th className="py-2 pr-3 font-bold">Code</th>
                  <th className="py-2 pr-3 font-bold">Item</th>
                  <th className="py-2 font-bold text-right">Warehouse Stock (all sites)</th>
                </tr>
              </thead>
              <tbody>
                {fuelItems.map((item) => {
                  const stock = warehouse
                    .filter((w) => w.fuelItemId === item.id)
                    .reduce((sum, w) => sum + w.balance, 0);
                  return (
                    <tr key={item.id} className="border-b border-gray-100">
                      <td className="py-2.5 pr-3 font-mono text-xs">{item.code}</td>
                      <td className="py-2.5 pr-3 font-bold text-[var(--ink)]">{item.name}</td>
                      <td className="py-2.5 text-right tabular-nums">
                        {stock.toLocaleString("en-PK", { maximumFractionDigits: 2 })} Monds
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
              <input id="fuel-code" className={inputCls} value={fuelForm.code}
                onChange={(e) => setFuelForm({ ...fuelForm, code: e.target.value })} placeholder="21" />
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className={labelCls} htmlFor="fuel-name">New Fuel Item</label>
              <input id="fuel-name" className={inputCls} value={fuelForm.name}
                onChange={(e) => setFuelForm({ ...fuelForm, name: e.target.value })} placeholder="e.g. Bagasse" />
            </div>
            <button onClick={addFuelItem}
              className="flex items-center gap-2 px-5 min-h-[44px] rounded-full text-sm font-bold bg-[#FF6600] text-white hover:bg-[#e55c00]">
              <Plus className="w-4 h-4" /> Add Item
            </button>
          </div>
        </Panel>
      )}

      {tab === "accounts" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {accounts.map((account) => {
            const edit = accountEdits[account.id] ?? {
              openingBalance: String(account.openingBalance),
              openingDate: account.openingDate,
            };
            const balance = DemoStore.accountBalance(account.id);
            return (
              <Panel
                key={account.id}
                title={account.name}
                description={`${account.kind === "bank" ? "Bank" : "Cash"} · Code ${account.code}${account.accountNo ? ` · ${account.accountNo}` : ""}`}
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
                      <input id={`acct-open-${account.id}`} className={inputCls} type="number" inputMode="numeric"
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
                      <input id={`acct-date-${account.id}`} className={inputCls} type="date"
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
                    Opening was {fmtRs(account.openingBalance)} on {fmtDate(account.openingDate)}. Changing it
                    re-derives the whole account ledger.
                  </p>
                  <div className="flex justify-end">
                    <button onClick={() => saveAccount(account)}
                      disabled={!accountEdits[account.id]}
                      className="px-5 min-h-[44px] rounded-full text-sm font-bold bg-[#FF6600] text-white hover:bg-[#e55c00] disabled:bg-gray-200 disabled:text-gray-400">
                      Save Opening
                    </button>
                  </div>
                </div>
              </Panel>
            );
          })}
        </div>
      )}

      {tab === "users" && (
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
                  <th className="py-2 pr-3 font-bold">User</th>
                  <th className="py-2 pr-3 font-bold">Role</th>
                  <th className="py-2 pr-3 font-bold">Site</th>
                  <th className="py-2 pr-3 font-bold">Phone</th>
                  <th className="py-2 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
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
                      <td className="py-2.5 pr-3 text-[var(--ink-2)]">{site?.name ?? "—"}</td>
                      <td className="py-2.5 pr-3 tabular-nums text-[var(--ink-2)]">{u.phone || "—"}</td>
                      <td className="py-2.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => openEditUser(u)} className={editBtnCls} aria-label={`Edit ${u.name}`}>
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            onClick={() => deleteUser(u)}
                            className={`flex items-center gap-1 px-3 min-h-[44px] rounded-full text-xs font-bold border ${
                              confirmDeleteUserId === u.id
                                ? "bg-red-600 border-red-600 text-white"
                                : "bg-white border-gray-300 text-gray-700 hover:border-red-400 hover:text-red-600"
                            }`}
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
        </Panel>
      )}

      {tab === "company" && (
        <Panel title="Company" description="Shown on ledgers, reports and printouts.">
          <div className="max-w-md space-y-4">
            <div>
              <label className={labelCls} htmlFor="company-name">Company Name</label>
              <input id="company-name" className={inputCls}
                value={companyName ?? settings.companyName}
                onChange={(e) => setCompanyName(e.target.value)} />
            </div>
            <button onClick={saveCompany}
              className="px-5 min-h-[44px] rounded-full text-sm font-bold bg-[#FF6600] text-white hover:bg-[#e55c00]">
              Save Company Name
            </button>
          </div>
        </Panel>
      )}

      {vendorModal && (
        <Modal
          title={editingVendor ? `Edit Vendor — ${editingVendor.name}` : "Add Vendor"}
          onClose={() => setVendorModal(false)}
          onSave={saveVendor}
          saveLabel={editingVendor ? "Save Changes" : "Add Vendor"}
        >
          <Field label="Code" htmlFor="vendor-code">
            <input id="vendor-code" className={inputCls} value={vendorForm.code}
              onChange={(e) => setVendorForm({ ...vendorForm, code: e.target.value })} placeholder="50130" />
          </Field>
          <Field label="Phone" htmlFor="vendor-phone">
            <input id="vendor-phone" className={inputCls} value={vendorForm.phone}
              onChange={(e) => setVendorForm({ ...vendorForm, phone: e.target.value })} placeholder="03xx-xxxxxxx" />
          </Field>
          <Field label="Vendor Name" htmlFor="vendor-name" wide>
            <input id="vendor-name" className={inputCls} value={vendorForm.name}
              onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })} placeholder="e.g. WAJID KHAN" />
          </Field>
          <Field label="City" htmlFor="vendor-city">
            <input id="vendor-city" className={inputCls} value={vendorForm.city}
              onChange={(e) => setVendorForm({ ...vendorForm, city: e.target.value })} placeholder="Faisalabad" />
          </Field>
          <Field label="Usual Rate (Rs. / Mond)" htmlFor="vendor-rate">
            <input id="vendor-rate" className={inputCls} type="number" min="0" inputMode="numeric"
              value={vendorForm.usualRatePerMond}
              onChange={(e) => setVendorForm({ ...vendorForm, usualRatePerMond: e.target.value })} placeholder="650" />
          </Field>
          <Field label="Opening Balance CR (Rs.)" htmlFor="vendor-opening">
            <input id="vendor-opening" className={inputCls} type="number" inputMode="numeric"
              value={vendorForm.openingBalance}
              onChange={(e) => setVendorForm({ ...vendorForm, openingBalance: e.target.value })} />
          </Field>
          <Field label="Opening Date" htmlFor="vendor-opening-date">
            <input id="vendor-opening-date" className={inputCls} type="date" value={vendorForm.openingDate}
              onChange={(e) => setVendorForm({ ...vendorForm, openingDate: e.target.value })} />
          </Field>
          <Field label="Status" htmlFor="vendor-status">
            <select id="vendor-status" className={inputCls} value={vendorForm.status}
              onChange={(e) => setVendorForm({ ...vendorForm, status: e.target.value as Vendor["status"] })}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </Field>
        </Modal>
      )}

      {siteModal && (
        <Modal
          title={editingSite ? `Edit Site — ${editingSite.name}` : "Add Site"}
          onClose={() => setSiteModal(false)}
          onSave={saveSite}
          saveLabel={editingSite ? "Save Changes" : "Add Site"}
        >
          <Field label="Code" htmlFor="site-code">
            <input id="site-code" className={inputCls} value={siteForm.code}
              onChange={(e) => setSiteForm({ ...siteForm, code: e.target.value })} placeholder="27" />
          </Field>
          <Field label="City" htmlFor="site-city">
            <input id="site-city" className={inputCls} value={siteForm.city}
              onChange={(e) => setSiteForm({ ...siteForm, city: e.target.value })} placeholder="Faisalabad" />
          </Field>
          <Field label="Site Name" htmlFor="site-name" wide>
            <input id="site-name" className={inputCls} value={siteForm.name}
              onChange={(e) => setSiteForm({ ...siteForm, name: e.target.value })} placeholder="e.g. Hilal" />
          </Field>
          <Field label="Client Name" htmlFor="site-client" wide>
            <input id="site-client" className={inputCls} value={siteForm.clientName}
              onChange={(e) => setSiteForm({ ...siteForm, clientName: e.target.value })}
              placeholder="e.g. Hilal Foods" />
          </Field>
          <Field label="Steam Rate (Rs. / Ton)" htmlFor="site-rate">
            <input id="site-rate" className={inputCls} type="number" min="0" inputMode="numeric"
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
            <input id="site-foreman" className={inputCls} value={siteForm.foremanName}
              onChange={(e) => setSiteForm({ ...siteForm, foremanName: e.target.value })} />
          </Field>
          <Field label="Foreman Phone" htmlFor="site-foreman-phone">
            <input id="site-foreman-phone" className={inputCls} value={siteForm.foremanPhone}
              onChange={(e) => setSiteForm({ ...siteForm, foremanPhone: e.target.value })} placeholder="03xx-xxxxxxx" />
          </Field>
          <Field label="Opening Balance DB (Rs.)" htmlFor="site-opening">
            <input id="site-opening" className={inputCls} type="number" inputMode="numeric"
              value={siteForm.openingBalance}
              onChange={(e) => setSiteForm({ ...siteForm, openingBalance: e.target.value })} />
          </Field>
          <Field label="Opening Date" htmlFor="site-opening-date">
            <input id="site-opening-date" className={inputCls} type="date" value={siteForm.openingDate}
              onChange={(e) => setSiteForm({ ...siteForm, openingDate: e.target.value })} />
          </Field>
        </Modal>
      )}

      {userModal && (
        <Modal
          title={editingUser ? `Edit User — ${editingUser.name}` : "Add User"}
          onClose={() => setUserModal(false)}
          onSave={saveUser}
          saveLabel={editingUser ? "Save Changes" : "Add User"}
        >
          <Field label="Name" htmlFor="user-name" wide>
            <input id="user-name" className={inputCls} value={userForm.name}
              onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} />
          </Field>
          <Field label="Role" htmlFor="user-role">
            <select id="user-role" className={inputCls} value={userForm.role}
              onChange={(e) => setUserForm({ ...userForm, role: e.target.value as Role })}>
              {ROLES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </Field>
          <Field label="Phone" htmlFor="user-phone">
            <input id="user-phone" className={inputCls} value={userForm.phone}
              onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })} placeholder="03xx-xxxxxxx" />
          </Field>
          {userForm.role === "Foreman" && (
            <Field label="Foreman Site" htmlFor="user-site" wide>
              <select id="user-site" className={inputCls} value={userForm.siteId}
                onChange={(e) => setUserForm({ ...userForm, siteId: e.target.value })}>
                <option value="">Select site…</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} — {s.clientName}</option>
                ))}
              </select>
            </Field>
          )}
        </Modal>
      )}
    </div>
  );
}
