"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Panel, Button } from "@stoker/ui";
import { Flame, Pencil, Plus, Search, X } from "lucide-react";
import { DemoStore, type Boiler } from "../../demo-store";

// Boiler fleet by factory site (client model). Boilers burn the fuel items
// stocked in that site's warehouse and raise the steam sold to the client.

const STATUS_STYLES: Record<Boiler["status"], string> = {
  operational: "bg-emerald-50 text-emerald-700 border-emerald-200",
  maintenance: "bg-amber-50 text-amber-700 border-amber-200",
  standby: "bg-gray-100 text-gray-600 border-gray-200",
};
const STATUS_LABELS: Record<Boiler["status"], string> = {
  operational: "Operational",
  maintenance: "Maintenance",
  standby: "Standby",
};

const inputCls =
  "w-full min-h-[44px] px-3 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-[#FF6600]/40";
const labelCls = "block text-xs font-bold text-[var(--ink-2)] mb-1 uppercase tracking-wide";

interface BoilerForm {
  siteId: string;
  code: string;
  model: string;
  capacityTph: string;
  fuelItems: string[];
  status: Boiler["status"];
  installedYear: string;
}

function BoilersPageInner() {
  const [, setTick] = useState(0);
  const [search, setSearch] = useState("");
  const [siteFilter, setSiteFilter] = useState<string>("All");
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Boiler | null>(null);
  const [form, setForm] = useState<BoilerForm>({
    siteId: "",
    code: "",
    model: "",
    capacityTph: "",
    fuelItems: [],
    status: "operational",
    installedYear: String(new Date().getFullYear()),
  });

  useEffect(() => {
    const unsub = DemoStore.subscribe(() => setTick((t) => t + 1));
    return () => unsub();
  }, []);

  const sites = DemoStore.getSites();
  const boilers = DemoStore.getBoilers();
  const fuelItems = DemoStore.getFuelItems();

  const fuelName = (id: string) => DemoStore.fuelItemById(id)?.name ?? id;

  const q = search.trim().toLowerCase();
  const matches = (b: Boiler) => {
    if (siteFilter !== "All" && b.siteId !== siteFilter) return false;
    if (!q) return true;
    const site = DemoStore.siteById(b.siteId);
    return [b.code, b.model, site?.name ?? "", site?.clientName ?? "", ...b.fuelItems.map(fuelName)]
      .join(" ")
      .toLowerCase()
      .includes(q);
  };
  const filtered = boilers.filter(matches);

  const counts = {
    total: boilers.length,
    operational: boilers.filter((b) => b.status === "operational").length,
    maintenance: boilers.filter((b) => b.status === "maintenance").length,
    standby: boilers.filter((b) => b.status === "standby").length,
  };

  const openAdd = () => {
    setEditing(null);
    setForm({
      siteId: siteFilter !== "All" ? siteFilter : sites[0]?.id ?? "",
      code: "",
      model: "",
      capacityTph: "",
      fuelItems: [],
      status: "operational",
      installedYear: String(new Date().getFullYear()),
    });
    setFormOpen(true);
  };

  // Dashboard "Add Boiler" button links here as /boilers?add=1 — open the
  // form straight away, then clean the param so a refresh doesn't reopen it.
  const searchParams = useSearchParams();
  const autoOpened = useRef(false);
  useEffect(() => {
    if (!autoOpened.current && searchParams.get("add") === "1") {
      autoOpened.current = true;
      openAdd();
      window.history.replaceState(null, "", window.location.pathname);
    }
    // openAdd is re-created each render; the ref guard makes this one-shot.
  }, [searchParams]);

  const openEdit = (b: Boiler) => {
    setEditing(b);
    setForm({
      siteId: b.siteId,
      code: b.code,
      model: b.model,
      capacityTph: String(b.capacityTph),
      fuelItems: [...b.fuelItems],
      status: b.status,
      installedYear: String(b.installedYear),
    });
    setFormOpen(true);
  };

  const toggleFuel = (id: string) =>
    setForm((f) => ({
      ...f,
      fuelItems: f.fuelItems.includes(id)
        ? f.fuelItems.filter((x) => x !== id)
        : [...f.fuelItems, id],
    }));

  const save = () => {
    const capacity = Number(form.capacityTph);
    const year = Number(form.installedYear);
    if (!form.siteId || !form.code.trim() || !form.model.trim() || !(capacity > 0) || !(year > 1950)) {
      setNotice("Site, code, model, capacity (TPH) and installed year are required.");
      return;
    }
    const payload = {
      siteId: form.siteId,
      code: form.code.trim(),
      model: form.model.trim(),
      capacityTph: capacity,
      fuelItems: form.fuelItems,
      status: form.status,
      installedYear: year,
    };
    const result = editing
      ? DemoStore.updateBoiler(editing.id, payload)
      : DemoStore.addBoiler(payload);
    if (!result) {
      setNotice(
        `Could not save — a boiler with code "${form.code.trim()}" may already exist. Use a different code.`
      );
      return;
    }
    setNotice(null);
    setFormOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)] font-[family-name:var(--font-display)]">
            Boilers
          </h1>
          <p className="text-sm text-[var(--ink-3)] mt-1">
            The fleet by factory site — each boiler burns its site warehouse fuel and raises the
            steam sold to the client.
          </p>
        </div>
        <Button variant="primary" onClick={openAdd} className="flex items-center gap-2 min-h-[44px]">
          <Plus className="w-4 h-4" /> Add Boiler
        </Button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#181B20] text-white rounded-3xl px-6 py-5">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">
            <Flame className="w-4 h-4 text-[#FF6600]" /> Total fleet
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums">{counts.total}</div>
          <div className="text-xs text-gray-400 mt-0.5">across {sites.length} sites</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-3xl px-6 py-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Operational</div>
          <div className="text-2xl font-extrabold mt-1 text-emerald-600 tabular-nums">{counts.operational}</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-3xl px-6 py-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Maintenance</div>
          <div className="text-2xl font-extrabold mt-1 text-amber-600 tabular-nums">{counts.maintenance}</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-3xl px-6 py-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Standby</div>
          <div className="text-2xl font-extrabold mt-1 text-gray-500 tabular-nums">{counts.standby}</div>
        </div>
      </div>

      {notice && (
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} aria-label="Dismiss" className="shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search code, model, site, fuel…"
            className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-[#FF6600]/40"
          />
        </div>
        <select
          value={siteFilter}
          onChange={(e) => setSiteFilter(e.target.value)}
          className="min-h-[44px] px-3 rounded-xl border border-gray-200 bg-white text-sm font-semibold"
          aria-label="Filter by site"
        >
          <option value="All">All sites</option>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <Panel title="No boilers match">
          <p className="text-sm text-gray-500">
            Clear the search or site filter, or add a boiler with the Add Boiler button.
          </p>
        </Panel>
      ) : (
        sites
          .filter((site) => filtered.some((b) => b.siteId === site.id))
          .map((site) => {
            const siteBoilers = filtered.filter((b) => b.siteId === site.id);
            return (
              <Panel
                key={site.id}
                title={`${site.name} — ${site.clientName}`}
                description={`${site.city} · Foreman ${site.foremanName || "—"} · ${siteBoilers.length} boiler${siteBoilers.length === 1 ? "" : "s"}`}
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="border-b border-gray-200 text-left text-[11px] uppercase tracking-wider text-gray-400">
                        <th className="py-2 pr-3 font-bold">Code / Model</th>
                        <th className="py-2 pr-3 font-bold">Status</th>
                        <th className="py-2 pr-3 font-bold text-right">Capacity</th>
                        <th className="py-2 pr-3 font-bold">Fuel Items</th>
                        <th className="py-2 pr-3 font-bold text-right">Installed</th>
                        <th className="py-2 font-bold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {siteBoilers.map((b) => (
                        <tr key={b.id} className="border-b border-gray-100">
                          <td className="py-2.5 pr-3">
                            <div className="font-bold text-[var(--ink)] font-mono">{b.code}</div>
                            <div className="text-xs text-[var(--ink-3)]">{b.model}</div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold border ${STATUS_STYLES[b.status]}`}>
                              {STATUS_LABELS[b.status]}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-bold tabular-nums">
                            {b.capacityTph.toLocaleString("en-PK")} TPH
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="flex flex-wrap gap-1.5">
                              {b.fuelItems.length === 0 ? (
                                <span className="text-xs text-[var(--ink-3)]">—</span>
                              ) : (
                                b.fuelItems.map((id) => (
                                  <span key={id} className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-orange-50 text-[#FF6600] border border-orange-200">
                                    {fuelName(id)}
                                  </span>
                                ))
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums text-[var(--ink-2)]">{b.installedYear}</td>
                          <td className="py-2.5 text-right">
                            <button
                              onClick={() => openEdit(b)}
                              className="flex items-center gap-1 px-3 min-h-[44px] rounded-full text-xs font-bold bg-white border border-gray-300 text-gray-700 hover:border-[#FF6600] hover:text-[#FF6600]"
                              aria-label={`Edit boiler ${b.code}`}
                            >
                              <Pencil className="w-3.5 h-3.5" /> Edit
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
            );
          })
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-gray-900 font-[family-name:var(--font-display)]">
                {editing ? `Edit Boiler — ${editing.code}` : "Add Boiler"}
              </h2>
              <button onClick={() => setFormOpen(false)} aria-label="Close" className="p-2">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="boiler-site">Site</label>
                <select id="boiler-site" className={inputCls} value={form.siteId}
                  onChange={(e) => setForm({ ...form, siteId: e.target.value })}>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} — {s.clientName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="boiler-code">Code</label>
                <input id="boiler-code" className={inputCls} value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="e.g. SB-09" />
              </div>
              <div>
                <label className={labelCls} htmlFor="boiler-model">Model</label>
                <input id="boiler-model" className={inputCls} value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder="e.g. Stoker Chain Grate" />
              </div>
              <div>
                <label className={labelCls} htmlFor="boiler-capacity">Capacity (TPH)</label>
                <input id="boiler-capacity" className={inputCls} type="number" min="0" step="0.5" inputMode="decimal"
                  value={form.capacityTph}
                  onChange={(e) => setForm({ ...form, capacityTph: e.target.value })} placeholder="10" />
              </div>
              <div>
                <label className={labelCls} htmlFor="boiler-year">Installed Year</label>
                <input id="boiler-year" className={inputCls} type="number" inputMode="numeric"
                  value={form.installedYear}
                  onChange={(e) => setForm({ ...form, installedYear: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="boiler-status">Status</label>
                <select id="boiler-status" className={inputCls} value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as Boiler["status"] })}>
                  <option value="operational">Operational</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="standby">Standby</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <span className={labelCls}>Fuel Items Burned</span>
                <div className="flex flex-wrap gap-2">
                  {fuelItems.map((item) => {
                    const selected = form.fuelItems.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleFuel(item.id)}
                        aria-pressed={selected}
                        className={`px-3 min-h-[44px] rounded-full text-xs font-bold border ${
                          selected
                            ? "bg-[#FF6600] border-[#FF6600] text-white"
                            : "bg-white border-gray-300 text-gray-700 hover:border-[#FF6600] hover:text-[#FF6600]"
                        }`}
                      >
                        {item.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setFormOpen(false)}
                className="px-5 min-h-[44px] rounded-full text-sm font-bold bg-white border border-gray-300 text-gray-700">
                Cancel
              </button>
              <button onClick={save}
                className="px-5 min-h-[44px] rounded-full text-sm font-bold bg-[#FF6600] text-white hover:bg-[#e55c00]">
                {editing ? "Save Changes" : "Add Boiler"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BoilersPage() {
  return (
    <Suspense fallback={null}>
      <BoilersPageInner />
    </Suspense>
  );
}
