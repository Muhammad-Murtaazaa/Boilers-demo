"use client";

import { useEffect, useState } from "react";
import { Gauge as IndustrialGauge, Button, Input } from "@stoker/ui";
import { enqueueFieldCommand, drainOutbox } from "@stoker/field-sync";
import { CheckCircle2 } from "lucide-react";
import { DemoStore, DemoBoiler } from "../../../demo-store";

// Boiler Reading (field) — the boiler is picked from the REAL shared
// fleet. Previously the page was hard-wired to one fabricated boiler
// UUID ("50000000-…-0001" / "#BLR-TH-4000") whatever the fleet held.
export default function FieldBoilerPage() {
  const [boilers, setBoilers] = useState<DemoBoiler[]>([]);
  const [boilerId, setBoilerId] = useState("");
  const [pressure, setPressure] = useState<number>(8.5);
  const [runningHours, setRunningHours] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const refresh = () => {
      const list = DemoStore.getBoilers();
      setBoilers(list);
      setBoilerId((prev) => prev || list[0]?.id || "");
    };
    refresh();
    const unsub = DemoStore.subscribe(refresh);
    return () => unsub();
  }, []);

  const boiler = boilers.find((b) => b.id === boilerId) ?? boilers[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (!boiler) return;
      await enqueueFieldCommand({
        name: "boilers.record_reading",
        payload: {
          boilerId: boiler.id,
          boilerCode: boiler.code,
          siteName: boiler.siteName,
          runningHours: parseFloat(runningHours),
          steamPressureBar: pressure,
        },
      });

      // Attempt background drain
      await drainOutbox().catch(() => {});
      setSubmitted(true);
      setTimeout(() => setSubmitted(false), 3000);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-4 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)] text-center">
        <span className="text-xs text-[var(--ink-3)] font-medium">
          {boiler ? `${boiler.code} • ${boiler.model} • ${boiler.siteName}` : "No boilers in the fleet yet"}
        </span>
        <h1 className="text-lg font-bold text-[var(--ink)] font-[family-name:var(--font-display)]">
          Live Steam Pressure
        </h1>

        <div className="flex justify-center py-2">
          <IndustrialGauge
            value={pressure}
            min={0}
            max={15}
            unit="bar"
            zones={[
              { min: 0, max: 5, color: "var(--warning)" },
              { min: 5, max: 11, color: "var(--ok)" },
              { min: 11, max: 15, color: "var(--danger)" },
            ]}
          />
        </div>

        <div className="flex items-center justify-between text-xs text-[var(--ink-2)] px-4 pt-1">
          <span>0 bar</span>
          <span className="font-semibold text-[var(--ok)]">Normal: 5–11 bar</span>
          <span>15 bar</span>
        </div>
      </div>

      {submitted && (
        <div className="p-3 bg-[var(--ok-sunk)] border border-[var(--ok-line)] text-[var(--ok)] rounded-[var(--radius-control)] flex items-center gap-2 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4" />
          <span>Reading recorded & queued into local outbox!</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="p-4 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)] space-y-4">
        <h2 className="text-sm font-semibold text-[var(--ink)]">Record Shift Reading</h2>

        <div>
          <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">Boiler</label>
          <select
            value={boiler?.id ?? ""}
            onChange={(e) => setBoilerId(e.target.value)}
            className="w-full h-10 px-3 text-sm bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-control)] text-[var(--ink)]"
          >
            {boilers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} — {b.model} ({b.siteName})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">
            Steam Pressure (bar): <span className="font-bold text-[var(--primary)]">{pressure}</span>
          </label>
          <input
            type="range"
            min={0}
            max={15}
            step={0.1}
            value={pressure}
            onChange={(e) => setPressure(parseFloat(e.target.value))}
            className="w-full accent-[var(--primary)] h-2 bg-[var(--surface-sunk)] rounded-lg cursor-pointer"
          />
        </div>

        <Input
          label="Total Running Hours"
          type="number"
          step="0.1"
          placeholder={boiler ? `Currently recorded: ${boiler.operatingHours}` : ""}
          value={runningHours}
          onChange={(e) => setRunningHours(e.target.value)}
          required
        />

        <Button
          type="submit"
          variant="primary"
          className="w-full h-11"
          disabled={submitting}
        >
          {submitting ? "Saving..." : "Submit Reading to Outbox"}
        </Button>
      </form>
    </div>
  );
}
