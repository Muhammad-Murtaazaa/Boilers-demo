"use client";

import { useEffect, useState } from "react";
import { Button, Input } from "@stoker/ui";
import { enqueueFieldCommand, drainOutbox } from "@stoker/field-sync";
import { CheckCircle2, AlertTriangle, Camera, Video, FileText, Plus, Clock } from "lucide-react";
import { DemoStore, dispatchVerification, DemoFuelDispatch, DemoSupplier, DemoBoiler } from "../../../demo-store";

// Field Deliveries — confirms the REAL in-transit dispatch from the
// shared store (previously a fabricated "DEL-RVR-004 / LES-9921 / 10,000
// kg" card for every visit). Confirming runs the same
// DemoStore.confirmFuelDelivery the console uses: stock-in, journal
// entry and dispute status all land in the shared data. The proof slots
// are demo marks — they start unmarked, are labelled as demo marks, and
// are included in the submitted payload.
export default function FieldDeliveriesPage() {
  const [dispatch, setDispatch] = useState<DemoFuelDispatch | null>(null);
  const [receivedKg, setReceivedKg] = useState<string>("");

  const [platePhoto, setPlatePhoto] = useState(false);
  const [loadPhoto, setLoadPhoto] = useState(false);
  const [slipPhoto, setSlipPhoto] = useState(false);
  const [unloadingVideo, setUnloadingVideo] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [resultNote, setResultNote] = useState("");

  // New field fuel entry (no rate — the office sets it at verification)
  const [suppliers, setSuppliers] = useState<DemoSupplier[]>([]);
  const [boilers, setBoilers] = useState<DemoBoiler[]>([]);
  const [myEntries, setMyEntries] = useState<DemoFuelDispatch[]>([]);
  const [showEntryForm, setShowEntryForm] = useState(false);
  const [eVendorId, setEVendorId] = useState("");
  const [eBoilerId, setEBoilerId] = useState("");
  const [eFuelType, setEFuelType] = useState("");
  const [eVehicle, setEVehicle] = useState("");
  const [eDriver, setEDriver] = useState("");
  const [eTons, setETons] = useState("");
  const [entryNote, setEntryNote] = useState("");
  const [entryError, setEntryError] = useState("");

  useEffect(() => {
    const refresh = () => {
      // Only office-approved loads can be confirmed here — a pending
      // field entry has no agreed rate yet, a rejected one was refused.
      const inTransit = DemoStore.getFuelDispatches().find(
        (d) =>
          (d.status === "In Transit" || d.status === "Dispatched") &&
          dispatchVerification(d) === "approved"
      );
      setDispatch(inTransit ?? null);
      setSuppliers(DemoStore.getSuppliers());
      setBoilers(DemoStore.getBoilers());
      const me = DemoStore.getActiveUser().name;
      setMyEntries(
        DemoStore.getFuelDispatches().filter(
          (d) => dispatchVerification(d) !== "approved" && (d.enteredBy ?? "").includes(me)
        )
      );
    };
    refresh();
    const unsub = DemoStore.subscribe(refresh);
    return () => unsub();
  }, []);

  const handleNewEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const vendor = suppliers.find((s) => s.id === eVendorId) || suppliers[0];
    const boiler = boilers.find((b) => b.id === eBoilerId) || boilers[0];
    const tons = parseFloat(eTons) || 0;
    if (!vendor || !boiler) {
      setEntryError("No vendor or boiler is set up yet — ask the office.");
      return;
    }
    if (tons <= 0) {
      setEntryError("Enter the weight from the parchi (tons above 0).");
      return;
    }
    if (!eVehicle.trim() || !eDriver.trim()) {
      setEntryError("Vehicle number and driver name are needed — they are on the parchi.");
      return;
    }
    const me = DemoStore.getActiveUser().name;
    const created = DemoStore.addFuelDispatch({
      vendorId: vendor.id,
      vendorName: vendor.name,
      fuelType: eFuelType || boiler.fuelType,
      targetSite: boiler.siteName,
      boilerId: boiler.id,
      boilerModel: boiler.model,
      vehicleNo: eVehicle.trim(),
      driverName: eDriver.trim(),
      driverPhone: "",
      dispatchedTons: tons,
      receivedTons: 0,
      varianceTons: 0,
      variancePct: 0,
      ratePerTon: 0,
      totalCostPkr: 0,
      dispatchDate: new Date().toISOString().slice(0, 10),
      deliveryDate: "",
      status: "Dispatched",
      verificationStatus: "pending",
      enteredBy: `${me} (Field App)`,
      weighbridgeSlipPhotoUrl: "",
      moisturePct: 0,
      gcvKcalPerKg: 0,
    });
    setEntryNote(
      `Entry ${created.dispatchNo} sent to the office for verification. It will count once they check the parchi and set the rate.`
    );
    setEntryError("");
    setEVehicle("");
    setEDriver("");
    setETons("");
    setShowEntryForm(false);
    setTimeout(() => setEntryNote(""), 8000);
  };

  const tolerancePct = DemoStore.getOperationalSettings().tolerancePct;
  const dispatchedKg = dispatch ? Math.round(dispatch.dispatchedTons * 1000) : 0;
  const receivedNum = parseFloat(receivedKg) || 0;
  const varianceKg = receivedNum - dispatchedKg;
  const variancePct = dispatchedKg > 0 ? ((varianceKg / dispatchedKg) * 100).toFixed(1) : "0.0";
  const isDisputed = dispatchedKg > 0 && varianceKg < -(dispatchedKg * tolerancePct) / 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatch) return;
    setSubmitting(true);
    try {
      await enqueueFieldCommand({
        name: "fuel.record_arrival",
        payload: {
          deliveryId: dispatch.id,
          dispatchNo: dispatch.dispatchNo,
          receivedQtyKg: receivedNum,
          proofMarks: {
            vehiclePlate: platePhoto,
            biofuelLoad: loadPhoto,
            weighbridgeSlip: slipPhoto,
            unloadingVideo,
          },
        },
      });

      const confirmed = DemoStore.confirmFuelDelivery(dispatch.id, receivedNum / 1000, {});
      await drainOutbox().catch(() => {});
      setResultNote(
        confirmed
          ? confirmed.status === "Shortfall Under Dispute"
            ? `Arrival confirmed — shortfall beyond the ${tolerancePct}% tolerance, so ${confirmed.dispatchNo} is marked Shortfall Under Dispute. Stock and ledger updated.`
            : `Arrival confirmed for ${confirmed.dispatchNo} — stock and ledger updated.`
          : "The arrival was queued but could not be confirmed in the shared data — check the Deliveries page."
      );
      setSubmitted(true);
      setTimeout(() => setSubmitted(false), 6000);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const proofSlot = (
    label: string,
    marked: boolean,
    toggle: () => void,
    Icon: typeof Camera,
    markedText: string
  ) => (
    <div
      onClick={toggle}
      className={`p-3 rounded-lg border text-center cursor-pointer transition-colors ${
        marked ? "bg-[var(--ok-sunk)] border-[var(--ok)] text-[var(--ok)]" : "bg-[var(--surface-sunk)] border-[var(--line)] text-[var(--ink-3)]"
      }`}
    >
      <Icon className="w-5 h-5 mx-auto mb-1" />
      <div className="font-semibold text-[11px]">{label}</div>
      <div className="text-[10px]">{marked ? markedText : "Tap to mark (demo)"}</div>
    </div>
  );

  return (
    <div className="space-y-4">
      {dispatch ? (
      <>
      {/* Active Incoming Delivery Card — the real in-transit dispatch */}
      <div className="p-4 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)]">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[var(--primary)] uppercase tracking-wider">Incoming Delivery</span>
          <span className="text-xs font-mono text-[var(--ink-3)]">{dispatch.dispatchNo}</span>
        </div>
        <div className="text-base font-bold mt-1 text-[var(--ink)]">
          Vehicle {dispatch.vehicleNo}
        </div>
        <div className="text-xs text-[var(--ink-2)] mt-0.5">
          {dispatchedKg.toLocaleString("en-PK")} kg {dispatch.fuelType} • From {dispatch.vendorName} • To {dispatch.targetSite}
        </div>
        <div className="text-xs text-[var(--ink-2)] mt-0.5">
          Driver: {dispatch.driverName} ({dispatch.driverPhone})
        </div>
      </div>

      {submitted && (
        <div className="p-3 bg-[var(--ok-sunk)] border border-[var(--ok-line)] text-[var(--ok)] rounded-[var(--radius-control)] flex items-center gap-2 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{resultNote}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="p-4 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)] space-y-4">
        <h2 className="text-sm font-semibold text-[var(--ink)]">Proof of Arrival (POA) Checklist</h2>
        <p className="text-[11px] text-[var(--ink-3)] -mt-2">
          In this demo the four slots are marks, not camera captures — tap each one once you have taken the photo on the device.
        </p>

        {/* 4 Guided Media Slots */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          {proofSlot("1. Vehicle Plate", platePhoto, () => setPlatePhoto(!platePhoto), Camera, "Marked ✓")}
          {proofSlot("2. Biofuel Load", loadPhoto, () => setLoadPhoto(!loadPhoto), Camera, "Marked ✓")}
          {proofSlot("3. Weighbridge Slip", slipPhoto, () => setSlipPhoto(!slipPhoto), FileText, "Marked ✓")}
          {proofSlot("4. Unload Video", unloadingVideo, () => setUnloadingVideo(!unloadingVideo), Video, "Marked ✓")}
        </div>

        {/* Quantity Reconciliation */}
        <Input
          label="Received Weight (kg)"
          type="number"
          step="1"
          min="1"
          placeholder={`Dispatched: ${dispatchedKg.toLocaleString("en-PK")} kg`}
          value={receivedKg}
          onChange={(e) => setReceivedKg(e.target.value)}
          required
        />

        {/* Live Variance Callout */}
        <div
          className={`p-3 rounded-[var(--radius-control)] border text-xs ${
            isDisputed
              ? "bg-[var(--danger-sunk)] border-[var(--danger-line)] text-[var(--danger)]"
              : "bg-[var(--surface-sunk)] border-[var(--line)] text-[var(--ink-2)]"
          }`}
        >
          <div className="flex items-center justify-between font-semibold">
            <span className="flex items-center gap-1.5">
              {isDisputed && <AlertTriangle className="w-4 h-4" />}
              <span>Variance: {varianceKg > 0 ? `+${varianceKg.toLocaleString("en-PK")}` : varianceKg.toLocaleString("en-PK")} kg ({variancePct}%)</span>
            </span>
            <span>Tolerance: ±{tolerancePct}%</span>
          </div>
          {isDisputed && (
            <p className="mt-1 text-[11px] font-medium leading-relaxed">
              Shortfall exceeds the {tolerancePct}% tolerance set in Settings! This delivery will be flagged as Disputed upon arrival.
            </p>
          )}
        </div>

        <Button
          type="submit"
          variant={isDisputed ? "danger" : "primary"}
          className="w-full h-11"
          disabled={submitting}
        >
          {submitting ? "Submitting..." : isDisputed ? "Confirm Arrival (Disputed)" : "Confirm Fuel Arrival"}
        </Button>
      </form>
      </>
      ) : (
        <div className="p-4 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)] text-center space-y-2">
          <div className="text-base font-bold text-[var(--ink)]">No approved delivery to confirm</div>
          <p className="text-xs text-[var(--ink-2)]">
            Loads appear here for weighbridge confirmation once the office has verified them. You can still
            record a new fuel load below — it goes to the office for verification first.
          </p>
        </div>
      )}

      {/* New field fuel entry — big tap targets, no rate (office sets it) */}
      {entryNote && (
        <div className="p-3 bg-[var(--ok-sunk)] border border-[var(--ok-line)] text-[var(--ok)] rounded-[var(--radius-control)] flex items-center gap-2 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{entryNote}</span>
        </div>
      )}
      {!showEntryForm ? (
        <button
          type="button"
          onClick={() => {
            setEVendorId(suppliers[0]?.id ?? "");
            setEBoilerId(boilers[0]?.id ?? "");
            setEFuelType(boilers[0]?.fuelType ?? "");
            setEntryError("");
            setShowEntryForm(true);
          }}
          className="w-full min-h-[56px] rounded-[var(--radius-card)] bg-[var(--primary)] text-white font-bold text-sm flex items-center justify-center gap-2"
        >
          <Plus className="w-5 h-5" /> New Fuel Entry (from parchi)
        </button>
      ) : (
        <form onSubmit={handleNewEntry} className="p-4 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)] space-y-4">
          <h2 className="text-sm font-semibold text-[var(--ink)]">New Fuel Entry</h2>
          <p className="text-[11px] text-[var(--ink-3)] -mt-2">
            Fill this from the parchi. No rate needed — the office checks it and sets the rate before it counts.
          </p>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">Vendor</label>
            <select
              value={eVendorId}
              onChange={(e) => setEVendorId(e.target.value)}
              className="w-full h-12 px-3 text-sm bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-control)] text-[var(--ink)]"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">Deliver To (Boiler / Site)</label>
            <select
              value={eBoilerId}
              onChange={(e) => {
                setEBoilerId(e.target.value);
                const b = boilers.find((x) => x.id === e.target.value);
                if (b) setEFuelType(b.fuelType);
              }}
              className="w-full h-12 px-3 text-sm bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-control)] text-[var(--ink)]"
            >
              {boilers.map((b) => (
                <option key={b.id} value={b.id}>{b.model} — {b.siteName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">Item / Fuel Type</label>
            <select
              value={eFuelType}
              onChange={(e) => setEFuelType(e.target.value)}
              className="w-full h-12 px-3 text-sm bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-control)] text-[var(--ink)]"
            >
              {DemoStore.getFuelTypeOptions().map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </div>
          <Input label="Vehicle No (from parchi)" value={eVehicle} onChange={(e) => setEVehicle(e.target.value)} placeholder="e.g. LEA-19-4471" required />
          <Input label="Driver Name" value={eDriver} onChange={(e) => setEDriver(e.target.value)} placeholder="e.g. Muhammad Ramzan" required />
          <Input label="Weight (tons, from parchi)" type="number" step="0.1" min="0" value={eTons} onChange={(e) => setETons(e.target.value)} required />
          {entryError && <p className="text-xs font-semibold text-red-600">{entryError}</p>}
          <div className="flex gap-2">
            <Button type="button" variant="secondary" className="flex-1 h-12" onClick={() => setShowEntryForm(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" className="flex-1 h-12">
              Send to Office for Verification
            </Button>
          </div>
        </form>
      )}

      {/* My entries waiting on the office */}
      {myEntries.length > 0 && (
        <div className="p-4 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)] space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-2)]">
            <Clock className="w-4 h-4" />
            <span>My entries with the office ({myEntries.length})</span>
          </div>
          <div className="divide-y divide-[var(--line)]">
            {myEntries.map((d) => (
              <div key={d.id} className="py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--ink)]">{d.dispatchNo} — {d.vehicleNo}</span>
                  {dispatchVerification(d) === "pending" ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                      Waiting for verification
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800 border border-red-200">
                      Rejected
                    </span>
                  )}
                </div>
                <div className="text-[var(--ink-2)] mt-0.5">
                  {d.fuelType} · {d.dispatchedTons} t · {d.vendorName} → {d.targetSite}
                </div>
                {dispatchVerification(d) === "rejected" && d.rejectionReason && (
                  <div className="text-red-700 mt-0.5">Office said: {d.rejectionReason}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
