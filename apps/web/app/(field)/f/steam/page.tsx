"use client";

import { useState } from "react";
import { MoonStar, Send, Sunrise, Sunset, Waves } from "lucide-react";
import { DemoStore } from "../../../demo-store";
import type { SteamEntry } from "../../../demo-store";
import {
  Banner,
  EmptyState,
  PageHeader,
  SiteBar,
  StatusChip,
  byDateDesc,
  cardCls,
  fmtDate,
  fmtQty,
  fmtRs,
  inputCls,
  isMine,
  labelCls,
  primaryBtnCls,
  todayPKT,
  useFieldContext,
} from "../_components/field-kit";

type Shift = SteamEntry["shift"];

const SHIFTS: Array<{ value: Shift; hint: string; icon: typeof Sunrise }> = [
  { value: "Morning", hint: "Subah shift", icon: Sunrise },
  { value: "Evening", hint: "Shaam shift", icon: Sunset },
  { value: "Night", hint: "Raat shift", icon: MoonStar },
];

export default function FieldSteamPage() {
  const ctx = useFieldContext();

  const boilers = DemoStore.getBoilers().filter((b) => b.siteId === ctx.siteId);

  const [shift, setShift] = useState<Shift | "">("");
  const [tons, setTons] = useState("");
  const [boilerId, setBoilerId] = useState("");
  const [date, setDate] = useState(todayPKT());
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const myEntries = DemoStore.getSteamEntries()
    .filter((e) => isMine(ctx, e))
    .sort(byDateDesc);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!ctx.site) {
      setError("No site is selected, so this steam log cannot be saved.");
      return;
    }
    const qty = Number(tons);
    if (!shift) return setError("Shift select karein — Morning, Evening ya Night.");
    if (!Number.isFinite(qty) || qty <= 0)
      return setError("Steam tons sahi likhein (0 se zyada).");
    if (!date) return setError("Date select karein.");

    // No rate in the field app — the office approves at the site rate.
    const created = DemoStore.addSteamEntry({
      date,
      siteId: ctx.site.id,
      boilerId: boilerId || null,
      shift,
      tons: qty,
      enteredBy: ctx.enteredBy,
      enteredVia: "app",
    });

    if (!created) {
      setError("Steam log save nahi hua. Details check kar ke dobara try karein.");
      return;
    }

    setSuccess(
      `Steam log ${created.entryNo} (${created.shift}, ${fmtQty(created.tons, 2)} tons) bhej diya gaya — office approval pending hai.`
    );
    setShift("");
    setTons("");
    setDate(todayPKT());
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Steam Log"
        subtitle="Har shift ki steam tons yahan likhein — rate office lagayega."
      />
      <SiteBar ctx={ctx} />

      {success && <Banner kind="success">{success}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      <form onSubmit={handleSubmit} className={`${cardCls} space-y-4`}>
        <div>
          <span className={labelCls}>Shift *</span>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Shift">
            {SHIFTS.map((s) => {
              const Icon = s.icon;
              const selected = shift === s.value;
              return (
                <button
                  key={s.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setShift(s.value)}
                  className={`min-h-[76px] rounded-2xl border-2 px-2 py-2.5 flex flex-col items-center justify-center gap-1 transition-colors ${
                    selected
                      ? "bg-[#FF6600] border-[#FF6600] text-white shadow-[0_4px_12px_rgba(255,102,0,0.35)]"
                      : "bg-[#F3F4F7] border-transparent text-gray-800 active:border-orange-300"
                  }`}
                >
                  <Icon className={`w-6 h-6 ${selected ? "text-white" : "text-[#FF6600]"}`} />
                  <span className="text-sm font-extrabold leading-tight">{s.value}</span>
                  <span
                    className={`text-[11px] font-medium leading-tight ${
                      selected ? "text-orange-100" : "text-gray-400"
                    }`}
                  >
                    {s.hint}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="steam-tons" className={labelCls}>
              Steam (tons) *
            </label>
            <input
              id="steam-tons"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              placeholder="e.g. 120"
              value={tons}
              onChange={(e) => setTons(e.target.value)}
              className={`${inputCls} text-lg tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="steam-date" className={labelCls}>
              Date *
            </label>
            <input
              id="steam-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label htmlFor="steam-boiler" className={labelCls}>
            Boiler
          </label>
          <select
            id="steam-boiler"
            value={boilerId}
            onChange={(e) => setBoilerId(e.target.value)}
            className={inputCls}
          >
            <option value="">Site ka total (boiler select nahi)</option>
            {boilers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.model} · {b.capacityTph} TPH
              </option>
            ))}
          </select>
          {boilers.length === 0 && (
            <p className="text-xs text-gray-400 mt-1.5">
              Is site par boiler register nahi — log site total ke tor par jayega.
            </p>
          )}
        </div>

        <button type="submit" disabled={!ctx.site} className={primaryBtnCls}>
          <Send className="w-5 h-5" /> Send for approval
        </button>
      </form>

      {/* My steam entries */}
      <section className={cardCls} aria-label="My steam entries">
        <h2 className="text-sm font-extrabold text-gray-900 flex items-center gap-1.5 mb-1">
          <Waves className="w-4 h-4 text-[#FF6600]" /> My steam logs
          <span className="text-gray-400 font-bold">({myEntries.length})</span>
        </h2>
        {myEntries.length === 0 ? (
          <EmptyState>Abhi koi steam log nahi. Pehli shift upar se add karein.</EmptyState>
        ) : (
          <ul className="divide-y divide-gray-100">
            {myEntries.map((entry) => {
              const boiler = entry.boilerId ? DemoStore.boilerById(entry.boilerId) : null;
              return (
                <li key={entry.id} className="py-3.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-gray-900 tabular-nums">
                        {entry.shift} · {fmtQty(entry.tons, 2)} tons
                      </div>
                      <div className="text-xs text-gray-500 font-medium">
                        {fmtDate(entry.date)}
                        {boiler ? ` · ${boiler.code} (${boiler.model})` : " · Site total"}
                      </div>
                      <div className="text-xs text-gray-400 font-medium">
                        {entry.entryNo}
                        {!ctx.isForeman ? ` · ${entry.enteredBy}` : ""}
                      </div>
                    </div>
                    <StatusChip status={entry.status} />
                  </div>
                  {entry.status === "approved" && (
                    <div className="text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2 tabular-nums">
                      Rate {fmtRs(entry.ratePerTon)}/ton · Amount {fmtRs(entry.amount)}
                      {entry.voucherNo ? ` · ${entry.voucherNo}` : ""}
                    </div>
                  )}
                  {entry.status === "pending" && (
                    <div className="text-xs font-semibold text-amber-700">
                      Office approval pending hai.
                    </div>
                  )}
                  {entry.status === "rejected" && (
                    <div className="text-sm font-semibold text-red-700 bg-red-50 border border-red-100 rounded-xl px-3 py-2">
                      Reject reason: {entry.rejectionReason || "Office se poochein."}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
