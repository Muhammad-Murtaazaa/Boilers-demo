"use client";

import { useState } from "react";
import { Fuel, Send, Truck } from "lucide-react";
import { DemoStore, photoEntryBlockReason } from "../../../demo-store";
import {
  Banner,
  EmptyState,
  EntryPhoto,
  MAX_DRIVER_LEN,
  MAX_QTY_MONDS,
  MAX_VEHICLE_LEN,
  PageHeader,
  PhotoAttach,
  ShowMoreButton,
  SiteBar,
  StatusChip,
  byDateDesc,
  cardCls,
  entryDateError,
  fmtDate,
  fmtQty,
  fmtRs,
  inputCls,
  isMine,
  labelCls,
  primaryBtnCls,
  todayPKT,
  useFieldContext,
  useSubmitGuard,
} from "../_components/field-kit";

const LIST_PAGE = 20;

/** Vehicle numbers compared without spaces/hyphens/case: "LEA-19 4471" = "lea194471". */
function normalizeVehicle(v: string): string {
  return v.replace(/[\s-]/g, "").toUpperCase();
}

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
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [dupWarning, setDupWarning] = useState<{ msg: string; sig: string } | null>(null);
  const [visibleCount, setVisibleCount] = useState(LIST_PAGE);
  const guard = useSubmitGuard();

  const myEntries = DemoStore.getFuelEntries()
    .filter((e) => isMine(ctx, e))
    .sort(byDateDesc);

  const attemptSubmit = (force: boolean) => {
    if (receiptPhoto) {
      const blockReason = photoEntryBlockReason();
      if (blockReason) {
        setError(blockReason);
        return;
      }
    }
    if (photoBusy) {
      setError("Photo tayyar ho rahi hai — ek second ruk kar phir bhejein.");
      return;
    }
    if (!guard.begin()) return; // double-tap: first submit already writing
    setError(null);
    setSuccess(null);

    if (!ctx.site) {
      guard.end();
      setError("No site is selected, so this load cannot be saved.");
      return;
    }
    const qty = Number(qtyMonds);
    const fail = (msg: string) => {
      guard.end();
      setError(msg);
    };
    if (!vehicleNo.trim()) return fail("Vehicle number likhein (e.g. 2753).");
    if (vehicleNo.trim().length > MAX_VEHICLE_LEN)
      return fail(`Vehicle number bohat lamba hai (max ${MAX_VEHICLE_LEN} characters).`);
    if (driverName.trim().length > MAX_DRIVER_LEN)
      return fail(`Driver name bohat lamba hai (max ${MAX_DRIVER_LEN} characters).`);
    if (!vendorId) return fail("Vendor select karein — load kis se aaya?");
    if (!fuelItemId) return fail("Fuel item select karein.");
    if (!Number.isFinite(qty) || qty < 0.01)
      return fail("Quantity Monds mein sahi likhein (kam se kam 0.01 Monds).");
    if (qty > MAX_QTY_MONDS)
      return fail(
        `Quantity ${fmtQty(MAX_QTY_MONDS)} Monds se zyada nahi ho sakti — ek vehicle load itna nahi hota. Quantity check karein, ya office se baat karein.`
      );
    const dateError = entryDateError(date);
    if (dateError) return fail(dateError);

    // Duplicate warning: same vehicle + date + vendor already entered at
    // this site (and not rejected). Warn once; the foreman can override
    // for a genuine second load by the same vehicle.
    if (!force) {
      const dup = DemoStore.getFuelEntries().find(
        (e) =>
          e.siteId === ctx.site?.id &&
          e.date === date &&
          e.vendorId === vendorId &&
          e.status !== "rejected" &&
          normalizeVehicle(e.vehicleNo) === normalizeVehicle(vehicleNo)
      );
      if (dup) {
        guard.end();
        setDupWarning({
          sig: `${normalizeVehicle(vehicleNo)}|${date}|${vendorId}`,
          msg: `Dhyan dein: vehicle #${dup.vehicleNo} ki isi vendor se ${fmtDate(dup.date)} ko pehle hi entry ${dup.entryNo} (${fmtQty(dup.qtyMonds, 2)} Monds, ${dup.status}) mojood hai. Agar ye doosra load hai to "Phir bhi bhejein" dabayein, warna Cancel kar ke check karein — duplicate entry se vendor ka hisaab double ho jayega.`,
        });
        return;
      }
    }
    setDupWarning(null);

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
      guard.end(500);
      setError("Entry save nahi hui. Details check kar ke dobara try karein.");
      return;
    }

    setSuccess(
      `Load ${created.entryNo} is phone par save ho gaya hai. Internet milte hi office pohanch jayega, phir approval pending hoga.`
    );
    setVehicleNo("");
    setQtyMonds("");
    setDriverName("");
    setReceiptPhoto(null); // photo must never ride along to the next entry
    setDate(todayPKT());
    guard.end(1000); // swallow the second tap of a double-tap
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    attemptSubmit(false);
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
      {dupWarning && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 space-y-3">
          <p className="text-sm font-bold text-amber-900">{dupWarning.msg}</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={guard.submitting || photoBusy}
              onClick={() =>
                // Override only applies to the exact entry that was
                // warned about; changed fields get a fresh duplicate check.
                attemptSubmit(
                  dupWarning.sig ===
                    `${normalizeVehicle(vehicleNo)}|${date}|${vendorId}`
                )
              }
              className="min-h-[52px] bg-amber-600 active:bg-amber-800 disabled:opacity-50 text-white font-extrabold rounded-xl text-sm"
            >
              Phir bhi bhejein
            </button>
            <button
              type="button"
              onClick={() => setDupWarning(null)}
              className="min-h-[52px] bg-white border border-gray-300 text-gray-700 font-extrabold rounded-xl text-sm"
            >
              Cancel — pehle check kar lein
            </button>
          </div>
        </div>
      )}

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
            maxLength={MAX_VEHICLE_LEN}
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
              max={MAX_QTY_MONDS}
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
              max={todayPKT()}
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
            maxLength={MAX_DRIVER_LEN}
            value={driverName}
            onChange={(e) => setDriverName(e.target.value)}
            className={inputCls}
          />
        </div>

        <PhotoAttach
          label="Receipt / parchi photo"
          value={receiptPhoto}
          onChange={(next) => {
            if (next) {
              const blockReason = photoEntryBlockReason();
              if (blockReason) {
                setError(blockReason);
                return;
              }
            }
            setReceiptPhoto(next);
          }}
          onBusyChange={setPhotoBusy}
        />

        <button
          type="submit"
          disabled={!ctx.site || guard.submitting || photoBusy}
          className={primaryBtnCls}
        >
          <Send className="w-5 h-5" />{" "}
          {photoBusy
            ? "Photo tayyar ho rahi hai…"
            : guard.submitting
              ? "Bhej rahe hain…"
              : "Approval ke liye bhejein"}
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
            {myEntries.slice(0, visibleCount).map((entry) => (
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
                  <EntryPhoto src={entry.receiptPhoto} alt={`Receipt for ${entry.entryNo}`} />
                )}
              </li>
            ))}
          </ul>
        )}
        <ShowMoreButton
          shown={Math.min(visibleCount, myEntries.length)}
          total={myEntries.length}
          onMore={() => setVisibleCount((c) => c + LIST_PAGE)}
        />
      </section>
    </div>
  );
}
