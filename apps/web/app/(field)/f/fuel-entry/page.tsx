"use client";

import { useState } from "react";
import { Fuel, Send, Truck } from "lucide-react";
import { DemoStore } from "../../../demo-store";
import {
  Banner,
  EmptyState,
  PageHeader,
  PhotoAttach,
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

export default function FieldFuelEntryPage() {
  const ctx = useFieldContext();

  const vendors = DemoStore.getVendors().filter((v) => v.status === "active");
  const fuelItems = DemoStore.getFuelItems();

  const [vehicleNo, setVehicleNo] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [fuelItemId, setFuelItemId] = useState("");
  const [qtyMonds, setQtyMonds] = useState("");
  const [driverName, setDriverName] = useState("");
  const [date, setDate] = useState(todayPKT());
  const [receiptPhoto, setReceiptPhoto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const myEntries = DemoStore.getFuelEntries()
    .filter((e) => isMine(ctx, e))
    .sort(byDateDesc);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!ctx.site) {
      setError("No site is selected, so this load cannot be saved.");
      return;
    }
    const qty = Number(qtyMonds);
    if (!vehicleNo.trim()) return setError("Vehicle number likhein (e.g. 2753).");
    if (!vendorId) return setError("Vendor select karein — load kis se aaya?");
    if (!fuelItemId) return setError("Fuel item select karein.");
    if (!Number.isFinite(qty) || qty <= 0)
      return setError("Quantity Monds mein sahi likhein (0 se zyada).");
    if (!date) return setError("Date select karein.");

    // NOTE: no rate anywhere in the field app — the office adds the rate
    // per Mond when approving.
    const created = DemoStore.addFuelEntry({
      date,
      vendorId,
      siteId: ctx.site.id,
      fuelItemId,
      vehicleNo: vehicleNo.trim(),
      driverName: driverName.trim(),
      qtyMonds: qty,
      enteredBy: ctx.enteredBy,
      enteredVia: "app",
      receiptPhoto,
    });

    if (!created) {
      setError("Entry save nahi hui. Details check kar ke dobara try karein.");
      return;
    }

    setSuccess(
      `Load ${created.entryNo} bhej diya gaya — office approval ke liye pending hai.`
    );
    setVehicleNo("");
    setQtyMonds("");
    setDriverName("");
    setReceiptPhoto(null);
    setDate(todayPKT());
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Fuel Entry"
        subtitle="Vehicle load aaya hai? Yahan entry karein — rate office lagayega."
      />
      <SiteBar ctx={ctx} />

      {success && <Banner kind="success">{success}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      <form onSubmit={handleSubmit} className={`${cardCls} space-y-4`}>
        <div className="flex items-center gap-2 text-sm font-extrabold text-gray-900">
          <Truck className="w-5 h-5 text-[#FF6600]" /> New vehicle load
        </div>

        <div>
          <label htmlFor="fuel-vehicle" className={labelCls}>
            Vehicle number *
          </label>
          <input
            id="fuel-vehicle"
            type="text"
            inputMode="text"
            autoComplete="off"
            placeholder="e.g. 2753 / LEA-19-4471"
            value={vehicleNo}
            onChange={(e) => setVehicleNo(e.target.value)}
            className={`${inputCls} text-lg tracking-wide`}
          />
        </div>

        <div>
          <label htmlFor="fuel-vendor" className={labelCls}>
            Vendor (load kis se aaya) *
          </label>
          <select
            id="fuel-vendor"
            value={vendorId}
            onChange={(e) => setVendorId(e.target.value)}
            className={inputCls}
          >
            <option value="">Vendor select karein…</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
                {v.city ? ` · ${v.city}` : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className={labelCls}>Fuel item *</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Fuel item">
            {fuelItems.map((item) => {
              const selected = fuelItemId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setFuelItemId(item.id)}
                  className={`min-h-[52px] px-4 rounded-2xl border-2 text-sm font-extrabold transition-colors ${
                    selected
                      ? "bg-[#FF6600] border-[#FF6600] text-white shadow-[0_4px_12px_rgba(255,102,0,0.35)]"
                      : "bg-[#F3F4F7] border-transparent text-gray-700 active:border-orange-300"
                  }`}
                >
                  {item.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="fuel-qty" className={labelCls}>
              Quantity (Monds) *
            </label>
            <input
              id="fuel-qty"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              placeholder="e.g. 180"
              value={qtyMonds}
              onChange={(e) => setQtyMonds(e.target.value)}
              className={`${inputCls} text-lg tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="fuel-date" className={labelCls}>
              Date *
            </label>
            <input
              id="fuel-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label htmlFor="fuel-driver" className={labelCls}>
            Driver name
          </label>
          <input
            id="fuel-driver"
            type="text"
            autoComplete="off"
            placeholder="Driver ka naam"
            value={driverName}
            onChange={(e) => setDriverName(e.target.value)}
            className={inputCls}
          />
        </div>

        <PhotoAttach
          label="Receipt / parchi photo"
          value={receiptPhoto}
          onChange={setReceiptPhoto}
        />

        <button type="submit" disabled={!ctx.site} className={primaryBtnCls}>
          <Send className="w-5 h-5" /> Send for approval
        </button>
        <p className="text-xs text-gray-400 text-center">
          Rate yahan nahi lagta — office tally kar ke rate add karega, phir stock
          warehouse mein aayega.
        </p>
      </form>

      {/* My entries */}
      <section className={cardCls} aria-label="My fuel entries">
        <h2 className="text-sm font-extrabold text-gray-900 flex items-center gap-1.5 mb-1">
          <Fuel className="w-4 h-4 text-[#FF6600]" /> My entries
          <span className="text-gray-400 font-bold">({myEntries.length})</span>
        </h2>
        {myEntries.length === 0 ? (
          <EmptyState>Abhi koi fuel entry nahi. Pehla load upar se add karein.</EmptyState>
        ) : (
          <ul className="divide-y divide-gray-100">
            {myEntries.map((entry) => (
              <li key={entry.id} className="py-3.5 space-y-1.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-gray-900">
                      Vehicle #{entry.vehicleNo} · {fmtQty(entry.qtyMonds, 2)} Monds
                    </div>
                    <div className="text-xs text-gray-500 font-medium">
                      {DemoStore.fuelItemById(entry.fuelItemId)?.name ?? "Fuel"} ·{" "}
                      {DemoStore.vendorById(entry.vendorId)?.name ?? "Vendor"} ·{" "}
                      {fmtDate(entry.date)}
                    </div>
                    <div className="text-xs text-gray-400 font-medium">
                      {entry.entryNo}
                      {entry.driverName ? ` · Driver: ${entry.driverName}` : ""}
                      {!ctx.isForeman ? ` · ${entry.enteredBy}` : ""}
                    </div>
                  </div>
                  <StatusChip status={entry.status} />
                </div>

                {entry.status === "approved" && (
                  <div className="text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2 tabular-nums">
                    Rate {fmtRs(entry.ratePerMond)}/Mond · Amount {fmtRs(entry.amount)}
                    {entry.voucherNo ? ` · ${entry.voucherNo}` : ""}
                  </div>
                )}
                {entry.status === "pending" && (
                  <div className="text-xs font-semibold text-amber-700">
                    Office approval pending — rate approve hone par yahan dikhega.
                  </div>
                )}
                {entry.status === "rejected" && (
                  <div className="text-sm font-semibold text-red-700 bg-red-50 border border-red-100 rounded-xl px-3 py-2">
                    Reject reason: {entry.rejectionReason || "Office se poochein."}
                  </div>
                )}

                {entry.receiptPhoto && (
                  <img
                    src={entry.receiptPhoto}
                    alt={`Receipt for ${entry.entryNo}`}
                    className="w-full max-h-40 object-cover rounded-2xl border border-gray-200"
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
