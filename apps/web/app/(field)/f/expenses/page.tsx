"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Banknote,
  Droplets,
  Fuel,
  Landmark,
  PartyPopper,
  ReceiptText,
  Send,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { DemoStore, photoEntryBlockReason } from "../../../demo-store";
import type { ExpenseCategory } from "../../../demo-store";
import {
  Banner,
  EmptyState,
  EntryPhoto,
  MAX_EXPENSE_AMOUNT,
  MAX_NOTE_LEN,
  PageHeader,
  PhotoAttach,
  ShowMoreButton,
  SiteBar,
  StatusChip,
  byDateDesc,
  cardCls,
  entryDateError,
  fmtDate,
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

const CATEGORIES: Array<{
  value: ExpenseCategory;
  hint: string;
  icon: typeof Fuel;
}> = [
  { value: "Diesel", hint: "Generator / vehicle", icon: Droplets },
  { value: "Fuel", hint: "Boiler fuel kharcha", icon: Fuel },
  { value: "Food", hint: "Khana / chai", icon: UtensilsCrossed },
  { value: "Purchase", hint: "Samaan khareeda", icon: ShoppingBag },
  { value: "Salary", hint: "My Staff wala page", icon: Banknote },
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
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(LIST_PAGE);
  const guard = useSubmitGuard();

  const myExpenses = DemoStore.getExpenses()
    .filter((e) => isMine(ctx, e))
    .sort(byDateDesc);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (photo) {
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

    const fail = (msg: string) => {
      guard.end();
      setError(msg);
    };
    if (!ctx.site) return fail("No site is selected, so this expense cannot be saved.");
    const amt = Number(amount);
    if (!category) return fail("Category select karein.");
    // Salary must go through the Staff tab / payroll — an expense here
    // would count the same salary twice in the cash book.
    if (category === "Salary")
      return fail(
        "Salary yahan nahi — 'My Staff' se dein, warna do dafa count ho jayegi."
      );
    if (!Number.isFinite(amt) || amt < 1)
      return fail("Amount sahi likhein (kam se kam Rs. 1).");
    if (amt > MAX_EXPENSE_AMOUNT)
      return fail(
        `Amount ${fmtRs(MAX_EXPENSE_AMOUNT)} se zyada nahi ho sakta — amount check karein, itna bara kharcha office se confirm karwayein.`
      );
    if (note.trim().length > MAX_NOTE_LEN)
      return fail(`Note bohat lamba hai (max ${MAX_NOTE_LEN} characters).`);
    const dateError = entryDateError(date);
    if (dateError) return fail(dateError);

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
      guard.end(500);
      setError("Expense save nahi hua. Details check kar ke dobara try karein.");
      return;
    }

    setSuccess(
      `Expense ${created.entryNo} (${fmtRs(created.amount)}) is phone par save ho gaya hai. Internet milte hi office pohanch jayega, phir approval pending hoga.`
    );
    setCategory("");
    setAmount("");
    setNote("");
    setPhoto(null); // photo must never ride along to the next entry
    setPaidFrom("cash");
    setDate(todayPKT());
    guard.end(1000); // swallow the second tap of a double-tap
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

        {category === "Salary" && (
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 space-y-3">
            <p className="text-sm font-bold text-amber-900">
              Salary Staff tab se dein — yahan expense banane se tankhwah do dafa count
              ho jayegi (ek payroll mein, ek expense mein). Staff tab se di gayi salary
              payroll mein khud paid dikhti hai.
            </p>
            <Link
              href="/f/staff"
              className="w-full min-h-[52px] bg-emerald-600 active:bg-emerald-800 text-white font-extrabold rounded-xl flex items-center justify-center gap-2"
            >
              <Banknote className="w-5 h-5" /> My Staff — salary dein
            </Link>
          </div>
        )}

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
              max={MAX_EXPENSE_AMOUNT}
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
              max={todayPKT()}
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
            maxLength={MAX_NOTE_LEN}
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

        <PhotoAttach
          label="Receipt photo (agar hai)"
          value={photo}
          onChange={(next) => {
            if (next) {
              const blockReason = photoEntryBlockReason();
              if (blockReason) {
                setError(blockReason);
                return;
              }
            }
            setPhoto(next);
          }}
          onBusyChange={setPhotoBusy}
        />

        <button
          type="submit"
          disabled={!ctx.site || guard.submitting || photoBusy || category === "Salary"}
          className={primaryBtnCls}
        >
          <Send className="w-5 h-5" />{" "}
          {category === "Salary"
            ? "Salary Staff tab se dein"
            : photoBusy
              ? "Photo tayyar ho rahi hai…"
              : guard.submitting
                ? "Bhej rahe hain…"
                : "Approval ke liye bhejein"}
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
            {myExpenses.slice(0, visibleCount).map((exp) => (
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
                  <EntryPhoto src={exp.photo} alt={`Receipt for ${exp.entryNo}`} />
                )}
              </li>
            ))}
          </ul>
        )}
        <ShowMoreButton
          shown={Math.min(visibleCount, myExpenses.length)}
          total={myExpenses.length}
          onMore={() => setVisibleCount((c) => c + LIST_PAGE)}
        />
      </section>
    </div>
  );
}
