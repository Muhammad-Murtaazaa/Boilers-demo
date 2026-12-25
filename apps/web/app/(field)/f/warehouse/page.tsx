"use client";

import { useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  History,
  Package,
  Send,
  Warehouse,
} from "lucide-react";
import { DemoStore } from "../../../demo-store";
import {
  Banner,
  EmptyState,
  MAX_NOTE_LEN,
  MAX_QTY_MONDS,
  PageHeader,
  ShowMoreButton,
  SiteBar,
  byDateDesc,
  cardCls,
  entryDateError,
  fmtDate,
  fmtQty,
  inputCls,
  labelCls,
  primaryBtnCls,
  todayPKT,
  useFieldContext,
  useSubmitGuard,
} from "../_components/field-kit";

const MOVEMENTS_PAGE = 25;

export default function FieldWarehousePage() {
  const ctx = useFieldContext();

  const fuelItems = DemoStore.getFuelItems();
  const summary = DemoStore.warehouseSummary().filter((s) => s.siteId === ctx.siteId);

  const [fuelItemId, setFuelItemId] = useState("");
  const [qtyMonds, setQtyMonds] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayPKT());
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [visibleMovements, setVisibleMovements] = useState(MOVEMENTS_PAGE);
  const [showAllMovements, setShowAllMovements] = useState(false);
  const guard = useSubmitGuard();

  const balances = fuelItems.map((item) => {
    const row = summary.find((s) => s.fuelItemId === item.id);
    return {
      item,
      received: row?.received ?? 0,
      dispatched: row?.dispatched ?? 0,
      balance: ctx.site ? DemoStore.warehouseBalance(ctx.site.id, item.id) : 0,
    };
  });
  const totalBalance = balances.reduce((sum, b) => sum + b.balance, 0);
  const selectedBalance = balances.find((b) => b.item.id === fuelItemId)?.balance ?? null;

  const allMovements = DemoStore.getWarehouseMovements()
    .filter((m) => m.siteId === ctx.siteId)
    .sort(byDateDesc);
  const movements = showAllMovements
    ? allMovements
    : allMovements.slice(0, visibleMovements);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guard.begin()) return; // double-tap: first submit already writing
    setError(null);
    setSuccess(null);

    const fail = (msg: string) => {
      guard.end();
      setError(msg);
    };
    if (!ctx.site) return fail("No site is selected, so stock cannot be taken out.");
    const qty = Number(qtyMonds);
    if (!fuelItemId) return fail("Fuel item select karein jo boiler mein dala.");
    if (!Number.isFinite(qty) || qty < 0.01)
      return fail("Quantity Monds mein sahi likhein (kam se kam 0.01 Monds).");
    if (qty > MAX_QTY_MONDS)
      return fail(
        `Quantity ${fmtQty(MAX_QTY_MONDS)} Monds se zyada nahi ho sakti — quantity check karein.`
      );
    if (note.trim().length > MAX_NOTE_LEN)
      return fail(`Note bohat lamba hai (max ${MAX_NOTE_LEN} characters).`);
    const dateError = entryDateError(date);
    if (dateError) return fail(dateError);

    const itemName = DemoStore.fuelItemById(fuelItemId)?.name ?? "Is item";
    const available = DemoStore.warehouseBalance(ctx.site.id, fuelItemId);
    if (qty > available) {
      return fail(
        `Stock kam hai: ${itemName} sirf ${fmtQty(available, 2)} Monds available hai, aap ${fmtQty(qty, 2)} Monds nikal rahe hain. Quantity kam karein ya pehle approved load ka wait karein.`
      );
    }

    const created = DemoStore.addWarehouseOut({
      date,
      siteId: ctx.site.id,
      fuelItemId,
      qtyMonds: qty,
      source: "consumption",
      note: note.trim(),
      enteredBy: ctx.enteredBy,
    });

    if (!created) {
      guard.end(500);
      setError(
        `Stock out save nahi hua — ${itemName} ka available balance ${fmtQty(available, 2)} Monds hai. Quantity check kar ke dobara try karein.`
      );
      return;
    }

    setSuccess(
      `${fmtQty(qty, 2)} Monds ${itemName} warehouse se out kar diya. Naya balance: ${fmtQty(
        DemoStore.warehouseBalance(ctx.site.id, fuelItemId),
        2
      )} Monds.`
    );
    setQtyMonds("");
    setNote("");
    setDate(todayPKT());
    guard.end(1000); // swallow the second tap of a double-tap
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Warehouse"
        subtitle="Site ka fuel stock — approved loads in, boiler consumption out."
      />
      <SiteBar ctx={ctx} />

      {success && <Banner kind="success">{success}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      {/* Balances */}
      <section className={cardCls} aria-label="Stock balances">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-extrabold text-gray-900 flex items-center gap-1.5">
            <Warehouse className="w-4 h-4 text-[#FF6600]" /> Stock balance
          </h2>
          <span className="text-sm font-extrabold text-gray-900 tabular-nums">
            {fmtQty(totalBalance)} <span className="text-xs text-gray-400 font-semibold">Monds total</span>
          </span>
        </div>
        <ul className="divide-y divide-gray-100">
          {balances.map(({ item, received, dispatched, balance }) => (
            <li key={item.id} className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-gray-900">{item.name}</div>
                <div className="text-xs text-gray-400 font-medium tabular-nums">
                  In {fmtQty(received)} · Out {fmtQty(dispatched)} Monds
                </div>
              </div>
              <span
                className={`px-3 py-1.5 rounded-full text-sm font-extrabold tabular-nums border ${
                  balance > 0
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-gray-100 text-gray-400 border-gray-200"
                }`}
              >
                {fmtQty(balance, 2)}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-gray-400 mt-2">
          Stock sirf office-approved fuel loads se barhta hai. Pending load abhi stock mein
          shamil nahi.
        </p>
      </section>

      {/* Dispatch out / consumption */}
      <form onSubmit={handleSubmit} className={`${cardCls} space-y-4`}>
        <div className="flex items-center gap-2 text-sm font-extrabold text-gray-900">
          <ArrowUpFromLine className="w-5 h-5 text-[#FF6600]" /> Stock out — boiler consumption
        </div>

        <div>
          <span className={labelCls}>Fuel item *</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Fuel item">
            {balances.map(({ item, balance }) => {
              const selected = fuelItemId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setFuelItemId(item.id)}
                  className={`min-h-[56px] px-4 py-1.5 rounded-2xl border-2 text-left transition-colors ${
                    selected
                      ? "bg-[#FF6600] border-[#FF6600] text-white shadow-[0_4px_12px_rgba(255,102,0,0.35)]"
                      : "bg-[#F3F4F7] border-transparent text-gray-800 active:border-orange-300"
                  }`}
                >
                  <span className="block text-sm font-extrabold leading-tight">{item.name}</span>
                  <span
                    className={`block text-[11px] font-semibold tabular-nums ${
                      selected ? "text-orange-100" : "text-gray-400"
                    }`}
                  >
                    {fmtQty(balance, 2)} Monds available
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="wh-qty" className={labelCls}>
              Quantity out (Monds) *
            </label>
            <input
              id="wh-qty"
              type="number"
              inputMode="decimal"
              min="0"
              max={MAX_QTY_MONDS}
              step="any"
              placeholder="e.g. 40"
              value={qtyMonds}
              onChange={(e) => setQtyMonds(e.target.value)}
              className={`${inputCls} text-lg tabular-nums`}
            />
            {selectedBalance !== null && (
              <p className="text-xs font-semibold text-gray-400 mt-1 tabular-nums">
                Max {fmtQty(selectedBalance, 2)} Monds nikal sakta hai.
              </p>
            )}
          </div>
          <div>
            <label htmlFor="wh-date" className={labelCls}>
              Date *
            </label>
            <input
              id="wh-date"
              type="date"
              max={todayPKT()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label htmlFor="wh-note" className={labelCls}>
            Note
          </label>
          <input
            id="wh-note"
            type="text"
            autoComplete="off"
            placeholder="e.g. Morning shift boiler feed"
            maxLength={MAX_NOTE_LEN}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={inputCls}
          />
        </div>

        <button
          type="submit"
          disabled={!ctx.site || guard.submitting}
          className={primaryBtnCls}
        >
          <Send className="w-5 h-5" />{" "}
          {guard.submitting ? "Stock out ho raha hai…" : "Stock out karein"}
        </button>
      </form>

      {/* Recent movements */}
      <section className={cardCls} aria-label="Recent movements">
        <h2 className="text-sm font-extrabold text-gray-900 flex items-center gap-1.5 mb-1">
          <History className="w-4 h-4 text-[#FF6600]" /> Stock movements
          <span className="text-gray-400 font-bold">({allMovements.length})</span>
        </h2>
        {movements.length === 0 ? (
          <EmptyState>
            <Package className="w-6 h-6 mx-auto mb-2 text-gray-300" />
            Abhi koi stock movement nahi.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-gray-100">
            {movements.map((m) => {
              const isIn = m.type === "in";
              return (
                <li key={m.id} className="py-3 flex items-start gap-3">
                  <span
                    className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                      isIn ? "bg-emerald-50 text-emerald-600" : "bg-orange-50 text-[#FF6600]"
                    }`}
                  >
                    {isIn ? (
                      <ArrowDownToLine className="w-5 h-5" />
                    ) : (
                      <ArrowUpFromLine className="w-5 h-5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-extrabold text-gray-900 tabular-nums">
                      {isIn ? "+" : "−"}
                      {fmtQty(m.qtyMonds, 2)} Monds ·{" "}
                      {DemoStore.fuelItemById(m.fuelItemId)?.name ?? "Fuel"}
                    </div>
                    <div className="text-xs text-gray-500 font-medium">
                      {fmtDate(m.date)} ·{" "}
                      {m.source === "fuel_entry"
                        ? "Approved load (andar)"
                        : m.source === "consumption"
                          ? "Boiler mein istemal (bahar)"
                          : m.source === "transfer"
                            ? "Transfer (doosri factory)"
                            : "Adjustment (durusti)"}
                      {m.note ? ` · ${m.note}` : ""}
                    </div>
                    <div className="text-xs text-gray-400 font-medium">{m.enteredBy}</div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-extrabold border shrink-0 ${
                      isIn
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-orange-50 text-orange-700 border-orange-200"
                    }`}
                  >
                    {isIn ? "ANDAR" : "BAHAR"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {!showAllMovements && (
          <ShowMoreButton
            shown={movements.length}
            total={allMovements.length}
            label="movements"
            onMore={() => setVisibleMovements((c) => c + MOVEMENTS_PAGE)}
          />
        )}
        {allMovements.length > MOVEMENTS_PAGE && (
          <button
            type="button"
            onClick={() => {
              setShowAllMovements((v) => !v);
              setVisibleMovements(MOVEMENTS_PAGE);
            }}
            className="w-full min-h-[52px] mt-2 bg-white active:bg-orange-50 text-[#FF6600] font-extrabold text-sm rounded-2xl border border-orange-200"
          >
            {showAllMovements
              ? `Sirf pehle ${MOVEMENTS_PAGE} dikhayein`
              : `Sab ${allMovements.length} movements dikhayein (show all)`}
          </button>
        )}
      </section>
    </div>
  );
}
