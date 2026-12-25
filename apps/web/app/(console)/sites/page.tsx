"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Building2, Gauge, MapPin, Pencil, Phone, Plus, Search, X } from "lucide-react";
import { DemoStore, type Site } from "../../demo-store";
import Modal from "../_components/Modal";

// Factory sites (client model): each card is one client factory where our
// boilers run — foreman, steam rate, client balance (DB), warehouse fuel
// stock and staff count, all derived live from the shared store.

function fmtRs(n: number): string {
  return `Rs. ${n.toLocaleString("en-PK", { maximumFractionDigits: Number.isInteger(n) ? 0 : 2 })}`;
}

/** dd/mm/yyyy for user-facing messages (never raw ISO). */
function fmtDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return d && m && y ? `${d}/${m}/${y}` : iso;
}

const inputCls =
  "w-full min-h-[44px] px-3 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-[#FF6600]/40";
const labelCls = "block text-xs font-bold text-[var(--ink-2)] mb-1 uppercase tracking-wide";

interface SiteForm {
  code: string;
  name: string;
  city: string;
  clientName: string;
  steamRatePerTon: string;
  foremanName: string;
  foremanPhone: string;
  openingBalance: string;
  openingDate: string;
  status: Site["status"];
}

export default function SitesPage() {
  const [, setTick] = useState(0);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOpening, setConfirmOpening] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Site | null>(null);
  const [form, setForm] = useState<SiteForm>({
    code: "", name: "", city: "", clientName: "", steamRatePerTon: "5200",
    foremanName: "", foremanPhone: "", openingBalance: "0",
    openingDate: "2026-10-31", status: "active",
  });

  useEffect(() => {
    // Deep link from GlobalSearch: /sites?search=<site name> filters to it.
    try {
      const searchParam = new URLSearchParams(window.location.search).get("search");
      if (searchParam) setSearch(searchParam);
    } catch {
      // ignore — plain /sites still works
    }
    const unsub = DemoStore.subscribe(() => setTick((t) => t + 1));
    return () => unsub();
  }, []);

  const sites = DemoStore.getSites();
  const boilers = DemoStore.getBoilers();
  const staff = DemoStore.getStaff();
  const warehouse = DemoStore.warehouseSummary();

  const q = search.trim().toLowerCase();
  const filtered = sites.filter((s) => {
    if (!q) return true;
    return [s.name, s.clientName, s.city, s.code, s.foremanName]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });
  const activeCount = sites.filter((s) => s.status === "active").length;
  const totalClientBalance = sites.reduce((sum, s) => sum + DemoStore.clientBalance(s.id), 0);
  const totalStock = warehouse.reduce((sum, w) => sum + w.balance, 0);

  const openAdd = () => {
    setEditing(null);
    setForm({
      code: "", name: "", city: "", clientName: "", steamRatePerTon: "5200",
      foremanName: "", foremanPhone: "", openingBalance: "0",
      openingDate: "2026-10-31", status: "active",
    });
    setFormError(null);
    setConfirmOpening(false);
    setFormOpen(true);
  };

  const openEdit = (s: Site) => {
    setEditing(s);
    setForm({
      code: s.code, name: s.name, city: s.city, clientName: s.clientName,
      steamRatePerTon: String(s.steamRatePerTon), foremanName: s.foremanName,
      foremanPhone: s.foremanPhone, openingBalance: String(s.openingBalance),
      openingDate: s.openingDate, status: s.status,
    });
    setFormError(null);
    setConfirmOpening(false);
    setFormOpen(true);
  };

  const save = () => {
    const rate = Number(form.steamRatePerTon);
    const opening = Number(form.openingBalance);
    if (!form.code.trim()) return setFormError("Enter the factory code.");
    if (!form.name.trim()) return setFormError("Enter the factory name.");
    if (!(rate > 0)) return setFormError("Enter the steam rate (Rs. per ton, more than zero).");
    if (Number.isNaN(opening)) return setFormError("Enter the opening balance (type 0 if there is none).");
    // Opening balance/date re-derive the whole client ledger — confirm first.
    if (
      editing &&
      (opening !== editing.openingBalance || form.openingDate !== editing.openingDate) &&
      !confirmOpening
    ) {
      setConfirmOpening(true);
      setFormError(
        `Opening balance/date changed (${fmtRs(editing.openingBalance)} on ${fmtDate(editing.openingDate)} → ${fmtRs(opening)} on ${fmtDate(form.openingDate)}). This changes the factory's ledger from the opening date. Click "Confirm opening change" to save.`
      );
      return;
    }
    const payload = {
      code: form.code.trim(),
      name: form.name.trim(),
      city: form.city.trim(),
      clientName: form.clientName.trim(),
      steamRatePerTon: rate,
      foremanName: form.foremanName.trim(),
      foremanPhone: form.foremanPhone.trim(),
      openingBalance: opening,
      openingDate: form.openingDate,
      status: form.status,
    };
    const result = editing
      ? DemoStore.updateSite(editing.id, payload)
      : DemoStore.addSite(payload);
    if (!result) {
      setFormError("Could not save the factory — the code may already be in use. Please check the details and try again.");
      return;
    }
    setFormError(null);
    setConfirmOpening(false);
    setNotice({ kind: "success", text: `Factory "${result.name}" (${result.code}) ${editing ? "updated" : "added"}.` });
    setFormOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-100 text-[#FF6600] uppercase tracking-wider">
              Factories
            </span>
            <span className="text-xs text-gray-500 font-medium">Steam sold to each factory</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111827] tracking-tight font-[family-name:var(--font-display)] mt-1">
            Factories
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Every factory where our boilers run — factory balance, warehouse fuel stock and staff.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="bg-white px-4 py-2.5 rounded-2xl border border-gray-200 shadow-sm">
            <span className="text-[10px] font-bold text-gray-400 block uppercase">Operational Footprint</span>
            <span className="text-base font-extrabold text-gray-900">
              {sites.length} Factories · {activeCount} Active
            </span>
          </div>
          <button
            onClick={openAdd}
            className="flex items-center gap-2 px-5 min-h-[48px] rounded-2xl bg-[#FF6600] hover:bg-[#e55c00] text-white text-sm font-extrabold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Factory</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#181B20] text-white rounded-3xl px-6 py-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
            Total factory balance (DB — factories owe us; CR — we owe them)
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums">
            {fmtRs(Math.abs(totalClientBalance))} {totalClientBalance >= 0 ? "DB" : "CR"}
          </div>
        </div>
        <div className="bg-white border border-gray-200 rounded-3xl px-6 py-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Warehouse fuel stock</div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums">
            {totalStock.toLocaleString("en-PK", { maximumFractionDigits: 2 })} Monds
          </div>
        </div>
        <div className="bg-white border border-gray-200 rounded-3xl px-6 py-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Boilers deployed</div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums">
            {boilers.length}
            <span className="text-sm font-bold text-emerald-600 ml-2">
              {boilers.filter((b) => b.status === "operational").length} operational
            </span>
          </div>
        </div>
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

      <div className="bg-white rounded-3xl p-5 sm:p-7 border border-gray-200/90 shadow-sm space-y-6">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-gray-100">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Search sites"
              placeholder="Search sites, clients, cities, foremen…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-h-[44px] pl-9 pr-4 bg-[#F3F4F7] text-sm rounded-xl border border-transparent focus:border-[#FF6600] focus:bg-white focus:outline-none placeholder:text-gray-400"
            />
          </div>

          <Link
            href="/steam"
            className="flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl text-xs font-bold text-[#FF6600] bg-orange-50 hover:bg-orange-100 border border-orange-200"
          >
            <Gauge className="w-4 h-4" />
            <span>Steam Log</span>
          </Link>
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-gray-500 py-8 text-center">
            No sites match your search. Clear the search to see all {sites.length} sites.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((site) => {
              const siteBoilers = boilers.filter((b) => b.siteId === site.id);
              const staffCount = staff.filter(
                (s) => s.siteId === site.id && s.status === "active"
              ).length;
              const stock = warehouse
                .filter((w) => w.siteId === site.id)
                .reduce((sum, w) => sum + w.balance, 0);
              const balance = DemoStore.clientBalance(site.id);
              return (
                <div
                  key={site.id}
                  className={`p-5 rounded-2xl bg-[#F8F9FB] border border-gray-200/80 hover:border-orange-300 transition-all flex flex-col justify-between space-y-4 hover:shadow-sm ${
                    site.status === "inactive" ? "opacity-60" : ""
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#FF6600] flex items-center justify-center font-bold">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                          site.status === "active"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-gray-100 text-gray-600 border-gray-300"
                        }`}
                      >
                        ● {site.status === "active" ? "Active" : "Inactive"}
                      </span>
                    </div>

                    <h3 className="font-extrabold text-sm sm:text-base text-gray-900 mt-3 leading-snug">
                      {site.name}
                      <span className="ml-2 text-[11px] font-mono font-bold text-gray-400">#{site.code}</span>
                    </h3>
                    <span className="text-xs text-gray-500 font-semibold block mt-0.5">{site.clientName}</span>

                    <div className="flex items-center gap-1.5 mt-2 text-[11px] text-gray-600">
                      <MapPin className="w-3.5 h-3.5 text-[#FF6600] shrink-0" />
                      <span className="truncate">{site.city}</span>
                    </div>

                    <div className="mt-3 p-2.5 rounded-xl bg-white border border-gray-200/70 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-500">Client balance:</span>
                        <span className="font-extrabold text-gray-900 tabular-nums">
                          {fmtRs(Math.abs(balance))} {balance >= 0 ? "DB" : "CR"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-500">Steam rate:</span>
                        <span className="font-bold text-gray-900 tabular-nums">{fmtRs(site.steamRatePerTon)} / ton</span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-500">Warehouse stock:</span>
                        <span className="font-bold text-gray-900 tabular-nums">
                          {stock.toLocaleString("en-PK", { maximumFractionDigits: 2 })} Monds
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-500">Boilers on site:</span>
                        <span className="font-bold text-gray-900 tabular-nums">
                          {siteBoilers.length}
                          <span className="text-emerald-600 font-semibold">
                            {" "}({siteBoilers.filter((b) => b.status === "operational").length} operational)
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-500">Staff stationed:</span>
                        <span className="font-bold text-gray-900 tabular-nums">{staffCount}</span>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-gray-200/60">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400 mb-2">
                        Site Foreman
                      </div>
                      {site.foremanName ? (
                        <div className="flex items-center justify-between p-2 rounded-xl bg-blue-50/70 border border-blue-200/60">
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-gray-900 truncate">{site.foremanName}</div>
                            <div className="text-[9px] font-bold text-blue-800">Foreman — field app</div>
                          </div>
                          {site.foremanPhone && (
                            <a
                              href={`tel:${site.foremanPhone}`}
                              className="flex items-center gap-1 px-2 min-h-[44px] rounded-lg text-blue-700 hover:bg-blue-100 text-[11px] font-bold tabular-nums"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              {site.foremanPhone}
                            </a>
                          )}
                        </div>
                      ) : (
                        <div className="p-2 rounded-xl bg-gray-50 border border-gray-200 text-[11px] text-gray-500">
                          No foreman assigned yet — set one in Settings → Sites &amp; Rates.
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => openEdit(site)}
                    className="flex items-center justify-center gap-1.5 w-full min-h-[44px] rounded-xl text-xs font-bold bg-white border border-gray-300 text-gray-700 hover:border-[#FF6600] hover:text-[#FF6600]"
                    aria-label={`Edit site ${site.name}`}
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit Factory
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {formOpen && (
        <Modal
          label={editing ? `Edit site ${editing.name}` : "Add site"}
          onClose={() => setFormOpen(false)}
          onSubmit={save}
          panelClassName="w-full max-w-lg bg-white rounded-3xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
        >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-gray-900 font-[family-name:var(--font-display)]">
                {editing ? `Edit Factory — ${editing.name}` : "Add Factory"}
              </h2>
              <button onClick={() => setFormOpen(false)} aria-label="Close" className="w-11 h-11 -my-2 -mr-2 flex items-center justify-center rounded-full hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls} htmlFor="site-code">Code</label>
                <input id="site-code" className={inputCls} value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="27" />
              </div>
              <div>
                <label className={labelCls} htmlFor="site-city">City</label>
                <input id="site-city" className={inputCls} value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="Faisalabad" />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="site-name">Site Name</label>
                <input id="site-name" className={inputCls} value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Hilal" />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="site-client">Client Name</label>
                <input id="site-client" className={inputCls} value={form.clientName}
                  onChange={(e) => setForm({ ...form, clientName: e.target.value })} placeholder="e.g. Hilal Foods" />
              </div>
              <div>
                <label className={labelCls} htmlFor="site-rate">Steam Rate (Rs. / Ton)</label>
                <input id="site-rate" className={inputCls} type="number" min="0" inputMode="numeric"
                  value={form.steamRatePerTon}
                  onChange={(e) => setForm({ ...form, steamRatePerTon: e.target.value })} />
              </div>
              <div>
                <label className={labelCls} htmlFor="site-status">Status</label>
                <select id="site-status" className={inputCls} value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as Site["status"] })}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="site-foreman">Foreman Name</label>
                <input id="site-foreman" className={inputCls} value={form.foremanName}
                  onChange={(e) => setForm({ ...form, foremanName: e.target.value })} />
              </div>
              <div>
                <label className={labelCls} htmlFor="site-foreman-phone">Foreman Phone</label>
                <input id="site-foreman-phone" className={inputCls} value={form.foremanPhone}
                  onChange={(e) => setForm({ ...form, foremanPhone: e.target.value })} placeholder="03xx-xxxxxxx" />
              </div>
              <div>
                <label className={labelCls} htmlFor="site-opening">Opening Balance DB — factory owes us (Rs.)</label>
                <input id="site-opening" className={inputCls} type="number" inputMode="numeric"
                  value={form.openingBalance}
                  onChange={(e) => { setConfirmOpening(false); setForm({ ...form, openingBalance: e.target.value }); }} />
              </div>
              <div>
                <label className={labelCls} htmlFor="site-opening-date">Opening Date</label>
                <input id="site-opening-date" className={inputCls} type="date" value={form.openingDate}
                  onChange={(e) => { setConfirmOpening(false); setForm({ ...form, openingDate: e.target.value }); }} />
              </div>
            </div>
            {formError && (
              <p role="alert" className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-semibold text-red-700">
                {formError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setFormOpen(false)}
                className="px-5 min-h-[44px] rounded-full text-sm font-bold bg-white border border-gray-300 text-gray-700">
                Cancel
              </button>
              <button onClick={save}
                className="px-5 min-h-[44px] rounded-full text-sm font-bold bg-[#FF6600] text-white hover:bg-[#e55c00]">
                {confirmOpening ? "Confirm opening change" : editing ? "Save Changes" : "Add Factory"}
              </button>
            </div>
        </Modal>
      )}
    </div>
  );
}
