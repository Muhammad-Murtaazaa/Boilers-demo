"use client";

import { useEffect, useState } from "react";
import { Panel, DataTable, Button, Input } from "@stoker/ui";
import { Plus, Search } from "lucide-react";
import DeleteButton from "../_components/DeleteButton";
import { DemoStore, type DemoBoiler } from "../../demo-store";

// Boiler Asset Registry — reads and writes the SAME shared fleet as the
// dashboard, steam, HR and every other module (DemoStore). Previously this
// page kept a private hard-coded list of 3 boilers that existed nowhere
// else in the app, never synced, and vanished on reload.
const BOILER_IMAGES = [
  "/boilers/boiler_steammax.jpg",
  "/boilers/boiler_watertube.jpg",
  "/boilers/boiler_biomass.jpg",
  "/boilers/boiler_ecopack.jpg",
];

const STATUS_STYLES: Record<DemoBoiler["status"], string> = {
  operational: "bg-emerald-50 text-emerald-700 border-emerald-200",
  maintenance: "bg-amber-50 text-amber-700 border-amber-200",
  standby: "bg-gray-100 text-gray-600 border-gray-200",
  issue: "bg-red-50 text-red-700 border-red-200",
};

export default function BoilersConsolePage() {
  const [boilersList, setBoilersList] = useState<DemoBoiler[]>([]);
  const [search, setSearch] = useState("");
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [model, setModel] = useState("");
  const [clientName, setClientName] = useState("");
  const [siteName, setSiteName] = useState("");
  const [siteLocation, setSiteLocation] = useState("");
  const [capacity, setCapacity] = useState("3.0");
  const [fuelType, setFuelType] = useState("Biomass Briquettes (Cotton Stalk)");
  const [image, setImage] = useState<string>(BOILER_IMAGES[0]!);

  useEffect(() => {
    const refresh = () => setBoilersList(DemoStore.getBoilers());
    refresh();
    const unsub = DemoStore.subscribe(refresh);
    return () => unsub();
  }, []);

  const filtered = boilersList.filter((b) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [b.code, b.model, b.siteName, b.clientName, b.fuelType]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!model.trim() || !siteName.trim()) return;
    DemoStore.addBoiler({
      model: model.trim(),
      clientName: clientName.trim() || "—",
      siteName: siteName.trim(),
      siteLocation: siteLocation.trim() || "—",
      image,
      status: "standby",
      capacityKgPerHour: `${(parseFloat(capacity) * 1000).toLocaleString("en-PK")} kg/hr`,
      fuelType,
      installationDate: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
      operatingHours: "0 hrs",
      leadOperatorName: "—",
    });
    setShowRegisterModal(false);
    setModel("");
    setClientName("");
    setSiteName("");
    setSiteLocation("");
  };

  const columns = [
    {
      header: "Asset Serial & Model",
      accessor: (row: DemoBoiler) => (
        <div>
          <div className="font-bold text-[var(--ink)] font-mono">{row.code}</div>
          <div className="text-xs text-[var(--ink-3)]">{row.model}</div>
        </div>
      ),
    },
    {
      header: "Status",
      accessor: (row: DemoBoiler) => (
        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold border ${STATUS_STYLES[row.status]}`}>
          {row.statusLabel}
        </span>
      ),
    },
    {
      header: "Client Site",
      accessor: (row: DemoBoiler) => (
        <div>
          <div className="text-xs font-medium text-[var(--ink)]">{row.siteName}</div>
          <div className="text-[11px] text-[var(--ink-3)]">{row.clientName} · {row.siteLocation}</div>
        </div>
      ),
    },
    {
      header: "Running Log",
      accessor: (row: DemoBoiler) => (
        <div>
          <div className="text-xs font-semibold text-[var(--ink)]">{row.operatingHours}</div>
          <div className="text-[11px] text-[var(--ink-3)]">Capacity: {row.capacityKgPerHour}</div>
        </div>
      ),
    },
    {
      header: "Fuel Compatibility",
      accessor: (row: DemoBoiler) => (
        <span className="text-xs text-[var(--ink-2)]">{row.fuelType}</span>
      ),
    },
    {
      header: "Actions",
      accessor: (row: DemoBoiler) => (
        <DeleteButton
          recordName={`boiler — "${row.code} (${row.model})"`}
          onDelete={() => DemoStore.deleteBoiler(row.id)}
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)] font-[family-name:var(--font-display)]">
            Boiler Asset Registry
          </h1>
          <p className="text-sm text-[var(--ink-3)] mt-1">
            The live shared fleet — the same boilers shown on the Dashboard, Steam Records and every other module. Registering or removing a boiler here updates the whole app for everyone.
          </p>
        </div>

        <Button
          variant="primary"
          onClick={() => setShowRegisterModal(true)}
          className="flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          <span>Register Boiler</span>
        </Button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by serial, model, site or client…"
          className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-[#FF6600]/40"
        />
      </div>

      <Panel title={`Registered Boilers (${filtered.length} of ${boilersList.length})`}>
        <DataTable
          columns={columns}
          data={filtered}
          keyExtractor={(item) => item.id}
        />
        {filtered.length === 0 && (
          <p className="text-sm text-gray-500 py-4 text-center">No boilers match your search. Clear the search or register a new boiler.</p>
        )}
      </Panel>

      {showRegisterModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={(e) => { if (e.target === e.currentTarget) setShowRegisterModal(false); }}>
          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)] max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
              <h2 className="text-base font-bold text-[var(--ink)] font-[family-name:var(--font-display)]">
                Register New Boiler Asset
              </h2>
              <button
                onClick={() => setShowRegisterModal(false)}
                className="text-xs text-[var(--ink-3)] hover:text-[var(--ink)]"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRegister} className="space-y-4">
              <Input
                label="Boiler Model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="e.g. Thermax SteamMax 3T"
                required
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Client Name"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="e.g. Chenab Textile Mills Ltd"
                />
                <Input
                  label="Capacity (TPH Steam)"
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  required
                />
              </div>
              <Input
                label="Site Name"
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                placeholder="e.g. Chenab Textile Mills — Faisalabad"
                required
              />
              <Input
                label="Site Location"
                value={siteLocation}
                onChange={(e) => setSiteLocation(e.target.value)}
                placeholder="e.g. Faisalabad Industrial Area"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink-2)]">Fuel Type</span>
                  <select value={fuelType} onChange={(e) => setFuelType(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm">
                    <option>Biomass Briquettes (Cotton Stalk)</option>
                    <option>Rice Husk</option>
                    <option>Wood Pellets</option>
                    <option>Bagasse</option>
                    <option>Mixed Biomass</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink-2)]">Photo</span>
                  <select value={image} onChange={(e) => setImage(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm">
                    <option value={BOILER_IMAGES[0]}>SteamMax (horizontal drum)</option>
                    <option value={BOILER_IMAGES[1]}>Water Tube</option>
                    <option value={BOILER_IMAGES[2]}>Biomass Furnace</option>
                    <option value={BOILER_IMAGES[3]}>Eco Pack</option>
                  </select>
                </label>
              </div>

              <div className="p-3 bg-[var(--surface-sunk)] border border-[var(--line)] rounded-[var(--radius-control)] text-xs text-[var(--ink-2)]">
                <span className="font-semibold text-[var(--ink)]">Fleet Rule:</span> A registered boiler joins the shared fleet in <code>Standby</code> state and appears immediately on the Dashboard, Steam Records and Client Sites for every user. Assign staff to it from the Dashboard or HR.
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--line)]">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowRegisterModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Register Asset
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
