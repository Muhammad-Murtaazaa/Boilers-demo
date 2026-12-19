"use client";

import { useState } from "react";
import {
  Banknote,
  Droplets,
  Fuel,
  Landmark,
  Package,
  PartyPopper,
  ReceiptText,
  Send,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { DemoStore } from "../../../demo-store";
import type { ExpenseCategory } from "../../../demo-store";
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
  fmtRs,
  inputCls,
  isMine,
  labelCls,
  primaryBtnCls,
  todayPKT,
  useFieldContext,
} from "../_components/field-kit";

const CATEGORIES: Array<{
  value: ExpenseCategory;
  hint: string;
  icon: typeof Fuel;
}> = [
  { value: "Diesel", hint: "Generator / vehicle", icon: Droplets },
  { value: "Fuel", hint: "Boiler fuel kharcha", icon: Fuel },
  { value: "Food", hint: "Khana / chai", icon: UtensilsCrossed },
  { value: "Purchase", hint: "Samaan khareeda", icon: ShoppingBag },
  { value: "Salary", hint: "Tankhwah", icon: Banknote },
  { value: "Entertainment", hint: "Mehman nawazi", icon: PartyPopper },
  { value: "Misc", hint: "Doosra kharcha", icon: Sparkles },
];

export default function FieldExpensesPage() {
  const ctx = useFieldContext();

  const [category, setCategory] = useState<ExpenseCategory | "">("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayPKT());
  const [note, setNote] = useState("");
  const [paidFrom, setPaidFrom] = useState<"cash" | "bank">("cash");
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const myExpenses = DemoStore.getExpenses()
    .filter((e) => isMine(ctx, e))
    .sort(byDateDesc);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!ctx.site) {
      setError("No site is selected, so this expense cannot be saved.");
      return;
    }
    const amt = Number(amount);
    if (!category) return setError("Category select karein.");
    if (!Number.isFinite(amt) || amt <= 0)
      return setError("Amount sahi likhein (0 se zyada).");
    if (!date) return setError("Date select karein.");

    const created = DemoStore.addExpense({
      date,
      siteId: ctx.site.id,
      category,
      amount: amt,
      note: note.trim(),
      enteredBy: ctx.enteredBy,
      enteredVia: "app",
      photo,
      paidFrom,
      staffId: null,
    });

    if (!created) {
      setError("Expense save nahi hua. Details check kar ke dobara try karein.");
      return;
    }

    setSuccess(
      `Expense ${created.entryNo} (${fmtRs(created.amount)}) bhej diya gaya — office approval pending hai.`
    );
    setCategory("");
    setAmount("");
    setNote("");
    setPhoto(null);
    setPaidFrom("cash");
    setDate(todayPKT());
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Expenses"
        subtitle="Site ka roz ka kharcha yahan likhein — office approve karega."
      />
      <SiteBar ctx={ctx} />

      {success && <Banner kind="success">{success}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      <form onSubmit={handleSubmit} className={`${cardCls} space-y-4`}>
        <div>
          <span className={labelCls}>Category *</span>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Expense category">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const selected = category === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setCategory(cat.value)}
                  className={`min-h-[64px] px-3 py-2 rounded-2xl border-2 text-left flex items-center gap-2.5 transition-colors ${
                    cat.value === "Misc" ? "col-span-2" : ""
                  } ${
                    selected
                      ? "bg-[#FF6600] border-[#FF6600] text-white shadow-[0_4px_12px_rgba(255,102,0,0.35)]"
                      : "bg-[#F3F4F7] border-transparent text-gray-800 active:border-orange-300"
                  }`}
                >
                  <Icon className={`w-6 h-6 shrink-0 ${selected ? "text-white" : "text-[#FF6600]"}`} />
                  <span className="min-w-0">
                    <span className="block text-sm font-extrabold leading-tight">{cat.value}</span>
                    <span
                      className={`block text-[11px] font-medium truncate ${
                        selected ? "text-orange-100" : "text-gray-400"
                      }`}
                    >
                      {cat.hint}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="exp-amount" className={labelCls}>
              Amount (Rs.) *
            </label>
            <input
              id="exp-amount"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              placeholder="e.g. 2500"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={`${inputCls} text-lg tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="exp-date" className={labelCls}>
              Date *
            </label>
            <input
              id="exp-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label htmlFor="exp-note" className={labelCls}>
            Note (kis cheez par kharcha hua)
          </label>
          <input
            id="exp-note"
            type="text"
            autoComplete="off"
            placeholder="e.g. Diesel 20 litre generator ke liye"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={inputCls}
          />
        </div>

        <div>
          <span className={labelCls}>Paisay kahan se diye</span>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Paid from">
            <button
              type="button"
              aria-pressed={paidFrom === "cash"}
              onClick={() => setPaidFrom("cash")}
              className={`min-h-[56px] rounded-2xl border-2 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors ${
                paidFrom === "cash"
                  ? "bg-gray-900 border-gray-900 text-white"
                  : "bg-[#F3F4F7] border-transparent text-gray-700"
              }`}
            >
              <Banknote className="w-5 h-5" /> Cash
            </button>
            <button
              type="button"
              aria-pressed={paidFrom === "bank"}
              onClick={() => setPaidFrom("bank")}
              className={`min-h-[56px] rounded-2xl border-2 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors ${
                paidFrom === "bank"
                  ? "bg-gray-900 border-gray-900 text-white"
                  : "bg-[#F3F4F7] border-transparent text-gray-700"
              }`}
            >
              <Landmark className="w-5 h-5" /> Bank
            </button>
          </div>
        </div>

        <PhotoAttach label="Receipt photo (agar hai)" value={photo} onChange={setPhoto} />

        <button type="submit" disabled={!ctx.site} className={primaryBtnCls}>
          <Send className="w-5 h-5" /> Send for approval
        </button>
      </form>

      {/* My expenses */}
      <section className={cardCls} aria-label="My expenses">
        <h2 className="text-sm font-extrabold text-gray-900 flex items-center gap-1.5 mb-1">
          <ReceiptText className="w-4 h-4 text-[#FF6600]" /> My expenses
          <span className="text-gray-400 font-bold">({myExpenses.length})</span>
        </h2>
        {myExpenses.length === 0 ? (
          <EmptyState>Abhi koi expense nahi likha. Upar se pehla kharcha add karein.</EmptyState>
        ) : (
          <ul className="divide-y divide-gray-100">
            {myExpenses.map((exp) => (
              <li key={exp.id} className="py-3.5 space-y-1.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-gray-900 tabular-nums">
                      {exp.category} · {fmtRs(exp.amount)}
                    </div>
                    <div className="text-xs text-gray-500 font-medium">
                      {fmtDate(exp.date)} · {exp.paidFrom === "cash" ? "Cash" : "Bank"}
                      {exp.note ? ` · ${exp.note}` : ""}
                    </div>
                    <div className="text-xs text-gray-400 font-medium">
                      {exp.entryNo}
                      {!ctx.isForeman ? ` · ${exp.enteredBy}` : ""}
                    </div>
                  </div>
                  <StatusChip status={exp.status} />
                </div>
                {exp.status === "rejected" && (
                  <div className="text-sm font-semibold text-red-700 bg-red-50 border border-red-100 rounded-xl px-3 py-2">
                    Reject reason: {exp.rejectionReason || "Office se poochein."}
                  </div>
                )}
                {exp.photo && (
                  <img
                    src={exp.photo}
                    alt={`Receipt for ${exp.entryNo}`}
                    className="w-full max-h-40 object-cover rounded-2xl border border-gray-200"
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-gray-400 mt-3 flex items-start gap-1.5">
          <Package className="w-3.5 h-3.5 mt-px shrink-0" />
          Staff ki tankhwah &ldquo;My Staff&rdquo; se dein — woh payroll mein bhi dikhti hai.
        </p>
      </section>
    </div>
  );
}
