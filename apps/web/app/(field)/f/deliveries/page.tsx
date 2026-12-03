"use client";

import { useEffect, useState } from "react";
import { Button, Input } from "@stoker/ui";
import { enqueueFieldCommand, drainOutbox } from "@stoker/field-sync";
import { CheckCircle2, AlertTriangle, Camera, Video, FileText } from "lucide-react";
import { DemoStore, DemoFuelDispatch } from "../../../demo-store";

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

  useEffect(() => {
    const refresh = () => {
      const inTransit = DemoStore.getFuelDispatches().find(
        (d) => d.status === "In Transit" || d.status === "Dispatched"
      );
      setDispatch(inTransit ?? null);
    };
    refresh();
    const unsub = DemoStore.subscribe(refresh);
    return () => unsub();
  }, []);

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

  if (!dispatch) {
    return (
      <div className="p-4 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)] text-center space-y-2">
        <div className="text-base font-bold text-[var(--ink)]">No delivery in transit</div>
        <p className="text-xs text-[var(--ink-2)]">
          When a fuel dispatch is on the road it appears here for weighbridge confirmation. Create one in the
          console Simulator or Deliveries page and it will show up on this screen.
        </p>
      </div>
    );
  }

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
    </div>
  );
}
