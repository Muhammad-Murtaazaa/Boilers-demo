"use client";

import { useEffect, useState } from "react";
import { Panel, DataTable, Button, Input } from "@stoker/ui";
import { AlertTriangle, Image as ImageIcon, Truck, Scale, CheckCircle2 } from "lucide-react";
import { FuelLogisticsDashboard } from "../dashboard/fuel-logistics-dashboard";
import DeleteButton from "../_components/DeleteButton";
import { DemoStore, type DemoFuelDispatch } from "../../demo-store";

// Weighbridge Truck Dispatches — driven by the SAME shared fuel dispatch
// collection as the Fuel Logistics Dashboard and the field simulator.
// Previously this tab rendered a private hard-coded list of 3 deliveries
// (plus hard-coded KPI cards and a proof modal that showed one fabricated
// truck's plate/GPS/hash for every row). Confirming a delivery here runs
// DemoStore.confirmFuelDelivery: stock is credited and the journal posts.
const fmtT = (n: number) => `${n.toLocaleString("en-PK")} t`;

function StatusBadge({ status }: { status: DemoFuelDispatch["status"] }) {
  const styles: Record<DemoFuelDispatch["status"], string> = {
    "Delivered & Verified": "bg-emerald-50 text-emerald-700 border-emerald-200",
    "In Transit": "bg-blue-50 text-blue-700 border-blue-200",
    Dispatched: "bg-gray-100 text-gray-600 border-gray-200",
    "Shortfall Under Dispute": "bg-red-50 text-red-700 border-red-200",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold border ${styles[status]}`}>{status}</span>
  );
}

export default function DeliveriesConsolePage() {
  const [deliveriesTab, setDeliveriesTab] = useState<"DASHBOARD" | "TRUCKS">("DASHBOARD");
  const [dispatches, setDispatches] = useState<DemoFuelDispatch[]>([]);
  const [selectedDelivery, setSelectedDelivery] = useState<DemoFuelDispatch | null>(null);
  const [confirming, setConfirming] = useState<DemoFuelDispatch | null>(null);
  const [receivedInput, setReceivedInput] = useState("");
  const [stockItemId, setStockItemId] = useState("");
  const [fuelItems, setFuelItems] = useState<Array<{ id: string; name: string }>>([]);
  const [confirmError, setConfirmError] = useState("");

  useEffect(() => {
    const refresh = () => {
      setDispatches(DemoStore.getFuelDispatches());
      setFuelItems(
        DemoStore.getInventory()
          .filter((i) => i.category.toLowerCase().includes("biofuel") || i.category.toLowerCase().includes("fuel"))
          .map((i) => ({ id: i.id, name: i.name }))
      );
    };
    refresh();
    const unsub = DemoStore.subscribe(refresh);
    return () => unsub();
  }, []);

  const delivered = dispatches.filter((d) => d.status === "Delivered & Verified");
  const disputed = dispatches.filter((d) => d.status === "Shortfall Under Dispute");
  const totalDispatched = dispatches.reduce((s, d) => s + d.dispatchedTons, 0);
  const worstDispute = disputed.length
    ? disputed.reduce((a, b) => (a.varianceTons < b.varianceTons ? a : b))
    : null;

  const openConfirm = (d: DemoFuelDispatch) => {
    setConfirming(d);
    setReceivedInput(String(d.dispatchedTons));
    const match = DemoStore.findFuelStockItem(d.fuelType);
    setStockItemId(match?.id ?? fuelItems[0]?.id ?? "");
    setConfirmError("");
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirming) return;
    const received = parseFloat(receivedInput);
    if (!Number.isFinite(received) || received < 0) {
      setConfirmError("Enter the received tonnage from the weighbridge slip (0 or more).");
      return;
    }
    const result = DemoStore.confirmFuelDelivery(confirming.id, received, {
      stockItemId: stockItemId || undefined,
      performedBy: DemoStore.getActiveUser().name,
    });
    if (!result) {
      setConfirmError("This delivery could not be confirmed. It may already be delivered.");
      return;
    }
    setConfirming(null);
  };

  const columns = [
    {
      header: "Dispatch No & Site",
      accessor: (row: DemoFuelDispatch) => (
        <div>
          <div className="font-bold font-mono text-[var(--ink)]">{row.dispatchNo}</div>
          <div className="text-xs text-[var(--ink-3)]">{row.targetSite}</div>
        </div>
      ),
    },
    {
      header: "Status",
      accessor: (row: DemoFuelDispatch) => (
        <div className="space-y-1">
          <StatusBadge status={row.status} />
          {row.status === "Shortfall Under Dispute" && (
            <div className="text-[10px] text-[var(--danger)] font-bold flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              <span>Tolerance Exceeded</span>
            </div>
          )}
        </div>
      ),
    },
    {
      header: "Vehicle & Driver",
      accessor: (row: DemoFuelDispatch) => (
        <div>
          <div className="text-xs font-semibold text-[var(--ink)]">{row.vehicleNo}</div>
          <div className="text-[11px] text-[var(--ink-3)]">{row.driverName} • {row.fuelType}</div>
        </div>
      ),
    },
    {
      header: "Reconciliation",
      accessor: (row: DemoFuelDispatch) => (
        <div className="font-mono text-xs">
          <div>Disp: {fmtT(row.dispatchedTons)}</div>
          <div>Recv: <span className="font-bold text-[var(--ink)]">{row.status === "In Transit" || row.status === "Dispatched" ? "—" : fmtT(row.receivedTons)}</span></div>
          {(row.status === "Delivered & Verified" || row.status === "Shortfall Under Dispute") && (
            <div className={row.varianceTons < 0 ? "text-[var(--danger)] font-bold" : "text-[var(--ink-3)]"}>
              {row.varianceTons > 0 ? "+" : ""}{row.varianceTons} t ({row.variancePct}%)
            </div>
          )}
        </div>
      ),
    },
    {
      header: "Weighbridge Slip",
      accessor: (row: DemoFuelDispatch) => (
        <button
          onClick={() => setSelectedDelivery(row)}
          className="text-xs font-medium text-[var(--primary)] hover:underline flex items-center gap-1 min-h-[44px]"
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span>View dispatch record</span>
        </button>
      ),
    },
    {
      header: "Actions",
      accessor: (row: DemoFuelDispatch) => (
        <div className="flex items-center gap-2">
          {(row.status === "In Transit" || row.status === "Dispatched") && (
            <button
              onClick={() => openConfirm(row)}
              className="flex items-center gap-1 px-3 min-h-[44px] rounded-full text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Confirm Delivery</span>
            </button>
          )}
          <DeleteButton
            recordName={`fuel dispatch — "${row.dispatchNo} (${row.vendorName})"`}
            onDelete={() => DemoStore.deleteFuelDispatch(row.id)}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top View Selector */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-gray-100 rounded-2xl w-fit max-w-full border border-gray-200/80">
        <button
          onClick={() => setDeliveriesTab("DASHBOARD")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            deliveriesTab === "DASHBOARD"
              ? "bg-[#FF6600] text-white shadow-sm"
              : "text-gray-500 hover:text-gray-900"
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>Fuel Sourcing & Logistics Dashboard</span>
        </button>

        <button
          onClick={() => setDeliveriesTab("TRUCKS")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            deliveriesTab === "TRUCKS"
              ? "bg-white text-gray-900 shadow-sm"
              : "text-gray-500 hover:text-gray-900"
          }`}
        >
          <Scale className="w-4 h-4 text-emerald-600" />
          <span>Weighbridge Truck Dispatches</span>
        </button>
      </div>

      {deliveriesTab === "DASHBOARD" ? (
        <FuelLogisticsDashboard />
      ) : (
        <>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)] font-[family-name:var(--font-display)]">
                Fuel Logistics & Proof of Arrival
              </h1>
              <p className="text-sm text-[var(--ink-3)] mt-1">
                Live truck dispatches from the shared fleet data. Shortfalls beyond the Settings tolerance ({DemoStore.getOperationalSettings().tolerancePct}%) are flagged as disputes on confirmation, the received fuel is stocked into Inventory, and the journal posts Dr Fuel Stock / Cr Accounts Payable.
              </p>
            </div>
          </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)]">
          <div className="text-xs font-medium text-[var(--ink-3)]">Total Dispatches</div>
          <div className="text-2xl font-bold mt-1 text-[var(--ink)] font-[family-name:var(--font-display)]">
            {dispatches.length} Dispatches
          </div>
          <div className="text-xs text-[var(--ok)] mt-1 font-medium">{fmtT(totalDispatched)} total biomass dispatched</div>
        </div>

        <div className="p-4 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)]">
          <div className="text-xs font-medium text-[var(--ink-3)]">Disputed Shortfalls</div>
          <div className="text-2xl font-bold mt-1 text-[var(--danger)] font-[family-name:var(--font-display)]">
            {disputed.length} {disputed.length === 1 ? "Delivery" : "Deliveries"} Flagged
          </div>
          <div className="text-xs text-[var(--danger)] mt-1 font-medium">
            {worstDispute ? `${worstDispute.dispatchNo}: ${worstDispute.varianceTons} t discrepancy` : "No disputed deliveries"}
          </div>
        </div>

        <div className="p-4 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)]">
          <div className="text-xs font-medium text-[var(--ink-3)]">Delivered & Verified</div>
          <div className="text-2xl font-bold mt-1 text-[var(--ok)] font-[family-name:var(--font-display)]">
            {delivered.length} of {dispatches.length}
          </div>
          <div className="text-xs text-[var(--ink-3)] mt-1">Loads received, stocked and posted to the journal</div>
        </div>
      </div>

      <Panel title={`Dispatches (${dispatches.length})`}>
        <DataTable
          columns={columns}
          data={dispatches}
          keyExtractor={(item) => item.id}
        />
        {dispatches.length === 0 && (
          <p className="text-sm text-gray-500 py-4 text-center">No fuel dispatches yet. Dispatches logged in the Field App simulator appear here automatically.</p>
        )}
      </Panel>

      {/* Dispatch Record Viewer — shows THIS dispatch's real recorded data */}
      {selectedDelivery && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={(e) => { if (e.target === e.currentTarget) setSelectedDelivery(null); }}>
          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)] max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
              <div>
                <h2 className="text-base font-bold text-[var(--ink)] font-[family-name:var(--font-display)]">
                  Dispatch Record: {selectedDelivery.dispatchNo}
                </h2>
                <div className="text-xs text-[var(--ink-3)]">
                  {selectedDelivery.targetSite} • Vehicle {selectedDelivery.vehicleNo}
                </div>
              </div>
              <button
                onClick={() => setSelectedDelivery(null)}
                className="text-xs text-[var(--ink-3)] hover:text-[var(--ink)]"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            {selectedDelivery.weighbridgeSlipPhotoUrl ? (
              <div className="space-y-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedDelivery.weighbridgeSlipPhotoUrl}
                  alt={`Weighbridge slip for ${selectedDelivery.dispatchNo}`}
                  className="w-full max-h-56 object-cover rounded-lg border border-[var(--line)]"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                />
                <div className="text-[10px] text-[var(--ink-3)]">Weighbridge slip photo recorded on this dispatch.</div>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3 text-xs">
              {[
                ["Vendor", selectedDelivery.vendorName],
                ["Fuel Type", selectedDelivery.fuelType],
                ["Driver", `${selectedDelivery.driverName} (${selectedDelivery.driverPhone})`],
                ["Boiler", selectedDelivery.boilerModel],
                ["Dispatched", `${fmtT(selectedDelivery.dispatchedTons)} on ${selectedDelivery.dispatchDate}`],
                ["Received", selectedDelivery.deliveryDate ? `${fmtT(selectedDelivery.receivedTons)} on ${selectedDelivery.deliveryDate}` : "Not yet delivered"],
                ["Variance", `${selectedDelivery.varianceTons} t (${selectedDelivery.variancePct}%)`],
                ["Rate / Total Cost", `Rs. ${selectedDelivery.ratePerTon.toLocaleString("en-PK")}/t · Rs. ${selectedDelivery.totalCostPkr.toLocaleString("en-PK")}`],
                ["Moisture / GCV", `${selectedDelivery.moisturePct}% · ${selectedDelivery.gcvKcalPerKg} kcal/kg`],
                ["Status", selectedDelivery.status],
              ].map(([label, value]) => (
                <div key={label} className="border border-[var(--line)] rounded-lg p-3 bg-[var(--surface-sunk)]">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-3)]">{label}</div>
                  <div className="font-semibold text-[var(--ink)] mt-1">{value}</div>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-[var(--line)]">
              <Button variant="secondary" onClick={() => setSelectedDelivery(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delivery Modal */}
      {confirming && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={(e) => { if (e.target === e.currentTarget) setConfirming(null); }}>
          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)] max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
              <h2 className="text-base font-bold text-[var(--ink)] font-[family-name:var(--font-display)]">
                Confirm Delivery — {confirming.dispatchNo}
              </h2>
              <button onClick={() => setConfirming(null)} className="text-xs text-[var(--ink-3)] hover:text-[var(--ink)]" aria-label="Close">✕</button>
            </div>
            <p className="text-xs text-[var(--ink-2)]">
              {confirming.vendorName} dispatched {fmtT(confirming.dispatchedTons)} of {confirming.fuelType} to {confirming.targetSite}.
              On confirm: the received fuel is added to Inventory stock and the journal posts Dr Fuel Stock / Cr Accounts Payable.
            </p>
            <form onSubmit={handleConfirm} className="space-y-4">
              <Input
                label="Received Tonnage (from weighbridge slip)"
                type="number"
                step="0.1"
                min="0"
                value={receivedInput}
                onChange={(e) => setReceivedInput(e.target.value)}
                required
              />
              <label className="block">
                <span className="text-xs font-semibold text-[var(--ink-2)]">Credit Stock To</span>
                <select value={stockItemId} onChange={(e) => setStockItemId(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm">
                  {fuelItems.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </select>
              </label>
              {confirmError && <p className="text-xs font-semibold text-red-600">{confirmError}</p>}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--line)]">
                <Button type="button" variant="secondary" onClick={() => setConfirming(null)}>Cancel</Button>
                <Button type="submit" variant="primary">Confirm, Stock In & Post</Button>
              </div>
            </form>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
}
