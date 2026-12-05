"use client";

import { useEffect, useState } from "react";
import { Panel, DataTable, Button } from "@stoker/ui";
import { Pencil, Plus, Search } from "lucide-react";
import DeleteButton from "../_components/DeleteButton";
import BoilerFormModal from "../_components/BoilerFormModal";
import { DemoStore, type DemoBoiler } from "../../demo-store";

// Boiler Asset Registry — reads and writes the SAME shared fleet as the
// dashboard, steam, HR and every other module (DemoStore). Previously this
// page kept a private hard-coded list of 3 boilers that existed nowhere
// else in the app, never synced, and vanished on reload.
// The Register/Edit form itself lives in the shared BoilerFormModal
// component so the Dashboard's Boilers List opens the exact same form.

const STATUS_STYLES: Record<DemoBoiler["status"], string> = {
  operational: "bg-emerald-50 text-emerald-700 border-emerald-200",
  maintenance: "bg-amber-50 text-amber-700 border-amber-200",
  standby: "bg-gray-100 text-gray-600 border-gray-200",
  issue: "bg-red-50 text-red-700 border-red-200",
};

export default function BoilersConsolePage() {
  const [boilersList, setBoilersList] = useState<DemoBoiler[]>([]);
  const [search, setSearch] = useState("");
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingBoiler, setEditingBoiler] = useState<DemoBoiler | null>(null);

  const openRegister = () => {
    setEditingBoiler(null);
    setFormModalOpen(true);
  };

  const openEdit = (b: DemoBoiler) => {
    setEditingBoiler(b);
    setFormModalOpen(true);
  };

  useEffect(() => {
    const refresh = () => {
      setBoilersList(DemoStore.getBoilers());
    };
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
        <div className="flex items-center gap-2">
          <button
            onClick={() => openEdit(row)}
            className="flex items-center gap-1 px-3 min-h-[44px] rounded-full text-xs font-bold bg-white border border-gray-300 text-gray-700 hover:border-[#FF6600] hover:text-[#FF6600]"
            aria-label={`Edit boiler ${row.code}`}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
          <DeleteButton
            recordName={`boiler — "${row.code} (${row.model})"`}
            onDelete={() => DemoStore.deleteBoiler(row.id)}
          />
        </div>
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
          onClick={openRegister}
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

      <BoilerFormModal
        open={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        initialBoiler={editingBoiler}
      />
    </div>
  );
}
