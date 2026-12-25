"use client";

/**
 * Expenses — site expenses by category (Diesel, Fuel, Food, Purchase,
 * Salary, Entertainment, Misc). Foreman entries arrive pending from the
 * field app and are approved in /approvals; admin entries here post
 * approved immediately. Category tiles show approved totals for the
 * selected date range.
 */

import { useEffect, useMemo, useState, Suspense, useRef } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Receipt,
  Search,
  Printer,
  Download,
  Plus,
  X,
  Clock,
  CheckCircle2,
  XCircle,
  Image as ImageIcon,
  List,
  BookOpen,
  Fuel,
  UtensilsCrossed,
  ShoppingBag,
  Wallet,
  PartyPopper,
  Shapes,
  Flame,
} from "lucide-react";
import { DemoStore } from "../../demo-store";
import type { Expense, ExpenseCategory, Site } from "../../demo-store";
import Modal from "../_components/Modal";

const CATEGORIES: ExpenseCategory[] = [
  "Diesel",
  "Fuel",
  "Food",
  "Purchase",
  "Salary",
  "Entertainment",
  "Misc",
];

const CATEGORY_ICONS: Record<ExpenseCategory, typeof Fuel> = {
  Diesel: Fuel,
  Fuel: Flame,
  Food: UtensilsCrossed,
  Purchase: ShoppingBag,
  Salary: Wallet,
  Entertainment: PartyPopper,
  Misc: Shapes,
};

const rs0 = (n: number): string =>
  n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
const rs2 = (n: number): string =>
  n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const dmy = (iso: string): string => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
};

const isoOf = (d: Date): string => {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
};
const todayIso = (): string => isoOf(new Date());

function downloadCsv(filename: string, rows: string[][]): void {
  // Quote every cell; prefix formula-leading cells (= + - @ tab CR) with '
  // so spreadsheet apps treat user text as text, not a formula (CSV injection).
  const escape = (cell: string) =>
    `"${(/^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell).replace(/"/g, '""')}"`;
  const text = rows.map((r) => r.map(escape).join(",")).join("\r\n");
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const inputCls =
  "w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#FF6600] bg-white min-h-[44px]";
const labelCls = "block text-xs font-bold text-gray-700 mb-1";
const filterCls =
  "px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#FF6600] bg-white min-h-[44px]";

interface ExpenseFormState {
  date: string;
  siteId: string;
  category: ExpenseCategory;
  amount: string;
  note: string;
  paidFrom: "cash" | "bank";
}

function StatusBadge({ status }: { status: Expense["status"] }) {
  if (status === "approved") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide rounded-full bg-emerald-50 text-emerald-700">
        <CheckCircle2 className="w-3 h-3" /> Approved
      </span>
    );
  }
  if (status === "pending") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide rounded-full bg-amber-50 text-amber-700">
        <Clock className="w-3 h-3" /> Pending
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide rounded-full bg-red-50 text-red-700">
      <XCircle className="w-3 h-3" /> Rejected
    </span>
  );
}

function ExpensesPageInner() {
  const [mounted, setMounted] = useState(false);
  const [tick, setTick] = useState(0);

  const [categoryFilter, setCategoryFilter] = useState<"all" | ExpenseCategory>("all");
  const [siteFilter, setSiteFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | Expense["status"]>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"list" | "ledger">("list");
  const [form, setForm] = useState<ExpenseFormState | null>(null);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [photoView, setPhotoView] = useState<Expense | null>(null);

  useEffect(() => {
    setMounted(true);
    return DemoStore.subscribe(() => setTick((t) => t + 1));
  }, []);

  const sites: Site[] = mounted ? DemoStore.getSites() : [];
  const expenses: Expense[] = mounted ? DemoStore.getExpenses() : [];
  const pending = mounted ? DemoStore.pendingExpenses() : [];
  const activeUser = mounted ? DemoStore.getActiveUser() : null;

  const siteName = (id: string) => sites.find((s) => s.id === id)?.name ?? id;

  const filteredNoCategory = useMemo(() => {
    void tick; // store changes (add/approve/sync) refresh tiles + list (D-08)
    const q = search.trim().toLowerCase();
    return expenses
      .filter((e) => siteFilter === "all" || e.siteId === siteFilter)
      .filter((e) => statusFilter === "all" || e.status === statusFilter)
      .filter((e) => !from || e.date >= from)
      .filter((e) => !to || e.date <= to)
      .filter(
        (e) =>
          !q ||
          e.note.toLowerCase().includes(q) ||
          e.entryNo.toLowerCase().includes(q) ||
          e.enteredBy.toLowerCase().includes(q) ||
          siteName(e.siteId).toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q)
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [expenses, siteFilter, statusFilter, from, to, search, sites, tick]);

  const filtered = useMemo(
    () =>
      categoryFilter === "all"
        ? filteredNoCategory
        : filteredNoCategory.filter((e) => e.category === categoryFilter),
    [filteredNoCategory, categoryFilter]
  );

  // Category tiles: approved totals under the site/status/search/date
  // filters (category itself excluded — tiles are the breakdown, and
  // clicking one filters the list). Grand Total foots to the tiles.
  const categoryTotals = useMemo(
    () =>
      CATEGORIES.map((category) => {
        const rows = filteredNoCategory.filter(
          (e) => e.category === category && e.status === "approved"
        );
        return {
          category,
          total: rows.reduce((sum, e) => sum + e.amount, 0),
          count: rows.length,
        };
      }),
    [filteredNoCategory]
  );

  const grandTotal = categoryTotals.reduce((s, t) => s + t.total, 0);
  const grandCount = categoryTotals.reduce((s, t) => s + t.count, 0);

  const filteredApprovedTotal = filtered
    .filter((e) => e.status === "approved")
    .reduce((s, e) => s + e.amount, 0);

  /** Per-category ledger sections with running totals (oldest first). */
  const ledgerSections = useMemo(() => {
    return CATEGORIES.map((category) => {
      const rows = filtered
        .filter((e) => e.category === category)
        .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
      let running = 0;
      const withRunning = rows.map((expense) => {
        if (expense.status === "approved") running += expense.amount;
        return { expense, running };
      });
      return { category, rows: withRunning, total: running };
    }).filter((section) => section.rows.length > 0);
  }, [filtered]);

  // Dashboard "Add expense" links here as /expenses?add=1.
  const searchParams = useSearchParams();
  const autoOpened = useRef(false);
  useEffect(() => {
    if (autoOpened.current || !mounted || searchParams.get("add") !== "1") return;
    autoOpened.current = true;
    openForm();
    window.history.replaceState(null, "", window.location.pathname);
    // openForm re-created each render; ref guard makes this one-shot.
  }, [searchParams, mounted]);

  if (!mounted) {
    return <div className="py-16 text-center text-sm text-gray-500">Loading expenses…</div>;
  }

  const openForm = () => {
    setFormError("");
    setForm({
      date: todayIso(),
      siteId: siteFilter !== "all" ? siteFilter : sites[0]?.id ?? "",
      category: categoryFilter !== "all" ? categoryFilter : "Misc",
      amount: "",
      note: "",
      paidFrom: "cash",
    });
  };

  const submitForm = () => {
    if (!form) return;
    const amount = Number(form.amount);
    if (!form.date) return setFormError("Choose the date.");
    if (!form.siteId) return setFormError("Choose the factory.");
    if (!Number.isFinite(amount) || amount <= 0)
      return setFormError("Enter an amount greater than zero.");
    if (!form.note.trim()) return setFormError("Add a short note so the expense is traceable.");

    const formSite = sites.find((x) => x.id === form.siteId);
    if (formSite && formSite.status !== "active") {
      return setFormError(`Could not save: ${formSite.name} is inactive — expenses cannot be posted to an inactive factory.`);
    }
    const account = DemoStore.getAccounts().find((a) => a.kind === form.paidFrom);
    const bal = account ? DemoStore.accountBalance(account.id) : null;
    if (bal === null || amount > bal) {
      return setFormError(
        `Could not save: Rs. ${rs0(amount)} would overdraw ${form.paidFrom === "bank" ? "Bank" : "Cash"}${bal !== null ? ` (balance Rs. ${rs0(bal)})` : " (no such account)"}. Record a receipt first or pay from the other account.`
      );
    }
    const saved = DemoStore.addExpense({
      date: form.date,
      siteId: form.siteId,
      category: form.category,
      amount,
      note: form.note.trim(),
      enteredBy: activeUser?.name ?? "Unknown",
      enteredVia: "admin",
      status: "approved",
      photo: null,
      paidFrom: form.paidFrom,
      staffId: null,
    });
    if (!saved) return setFormError("Could not save — the factory may be inactive, or the amount would overdraw Bank/Cash. Please check the details and try again.");
    setForm(null);
    setNotice(
      `Expense ${saved.entryNo} saved and approved — Rs. ${rs0(saved.amount)} ${saved.category} at ${siteName(saved.siteId)} (paid from ${saved.paidFrom}).`
    );
  };

  const exportCsv = () => {
    downloadCsv("expenses.csv", [
      ["Entry No", "Date", "Factory", "Category", "Amount (Rs.)", "Note", "Entered by", "Via", "Status", "Paid from"],
      ...filtered.map((e) => [
        e.entryNo,
        dmy(e.date),
        siteName(e.siteId),
        e.category,
        rs2(e.amount),
        e.note,
        e.enteredBy,
        e.enteredVia === "app" ? "Field App" : "Office",
        e.status,
        e.paidFrom,
      ]),
      [],
      ["", "", "", "Approved Total (shown)", rs2(filteredApprovedTotal), "", "", "", "", ""],
    ]);
  };

  const expenseRow = (e: Expense, running?: number) => (
    <tr key={e.id} className={e.status === "rejected" ? "opacity-60" : ""}>
      <td className="py-2.5 px-4 whitespace-nowrap font-mono text-gray-700">
        {dmy(e.date)}
        <span className="block text-[10px] text-gray-400">{e.entryNo}</span>
      </td>
      <td className="py-2.5 px-4 font-semibold text-gray-900">{siteName(e.siteId)}</td>
      <td className="py-2.5 px-4">
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-bold rounded-full bg-gray-100 text-gray-700">
          {e.category}
        </span>
      </td>
      <td className="py-2.5 px-4 text-right font-mono font-bold text-gray-900 whitespace-nowrap">
        Rs. {rs0(e.amount)}
      </td>
      {running !== undefined && (
        <td className="py-2.5 px-4 text-right font-mono text-gray-700 whitespace-nowrap">
          Rs. {rs0(running)}
        </td>
      )}
      <td className="py-2.5 px-4 text-gray-600 max-w-[260px]">
        <span className="block truncate" title={e.note}>
          {e.note || "—"}
        </span>
        {e.status === "rejected" && e.rejectionReason && (
          <span className="block text-[11px] text-red-600 truncate" title={e.rejectionReason}>
            {e.rejectionReason}
          </span>
        )}
      </td>
      <td className="py-2.5 px-4 text-gray-700 whitespace-nowrap">{e.enteredBy}</td>
      <td className="py-2.5 px-4 text-gray-500 whitespace-nowrap">
        {e.enteredVia === "app" ? "Field App" : "Office"}
      </td>
      <td className="py-2.5 px-4">
        <StatusBadge status={e.status} />
      </td>
      <td className="py-2.5 px-4 text-gray-700 capitalize">{e.paidFrom}</td>
      <td className="py-2.5 px-4 no-print">
        {e.photo ? (
          <button
            onClick={() => setPhotoView(e)}
            className="block w-11 h-11 rounded-lg overflow-hidden border border-gray-200 hover:border-[#FF6600] transition-colors"
            aria-label={`View photo for ${e.entryNo}`}
          >
            <img src={e.photo} alt={`Expense ${e.entryNo}`} className="w-full h-full object-cover" />
          </button>
        ) : (
          <span className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-gray-50 text-gray-300">
            <ImageIcon className="w-4 h-4" />
          </span>
        )}
      </td>
    </tr>
  );

  const tableHead = (withRunning: boolean) => (
    <thead className="sticky top-0 bg-gray-50 z-10">
      <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500">
        <th scope="col" className="py-3 px-4 font-bold whitespace-nowrap">Date</th>
        <th scope="col" className="py-3 px-4 font-bold">Factory</th>
        <th scope="col" className="py-3 px-4 font-bold">Category</th>
        <th scope="col" className="py-3 px-4 font-bold text-right">Amount</th>
        {withRunning && <th scope="col" className="py-3 px-4 font-bold text-right whitespace-nowrap">Running Total</th>}
        <th scope="col" className="py-3 px-4 font-bold">Note</th>
        <th scope="col" className="py-3 px-4 font-bold">Entered by</th>
        <th scope="col" className="py-3 px-4 font-bold">Via</th>
        <th scope="col" className="py-3 px-4 font-bold">Status</th>
        <th scope="col" className="py-3 px-4 font-bold whitespace-nowrap">Paid from</th>
        <th scope="col" className="py-3 px-4 font-bold no-print">Photo</th>
      </tr>
    </thead>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2">
            <Receipt className="w-6 h-6 text-[#FF6600]" /> Expenses
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Factory expenses by category. Foreman entries wait in Approvals; entries added here
            in the office are approved straight away.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={openForm}
            className="inline-flex items-center gap-1.5 px-4 min-h-[44px] text-sm font-bold text-white bg-[#FF6600] hover:bg-[#E65C00] rounded-xl transition-colors"
          >
            <Plus className="w-4 h-4" /> Add Expense
          </button>
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-4 min-h-[44px] text-sm font-bold text-gray-700 bg-white hover:bg-orange-50 hover:text-[#FF6600] border border-gray-200 rounded-xl transition-colors"
          >
            <Download className="w-4 h-4" /> CSV
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 min-h-[44px] text-sm font-bold text-gray-700 bg-white hover:bg-orange-50 hover:text-[#FF6600] border border-gray-200 rounded-xl transition-colors"
          >
            <Printer className="w-4 h-4" /> Print / PDF
          </button>
        </div>
      </div>

      {notice && (
        <div className="no-print flex items-center gap-2 px-4 py-3 text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
          <button
            onClick={() => setNotice("")}
            className="ml-auto w-11 h-11 -my-2 -mr-2 flex items-center justify-center rounded-full text-emerald-600 hover:text-emerald-800 hover:bg-emerald-100"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {pending.length > 0 && (
        <Link
          href="/approvals"
          className="no-print flex items-center gap-2 px-4 py-3 text-sm font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl hover:bg-amber-100 transition-colors"
        >
          <Clock className="w-4 h-4 shrink-0" />
          {pending.length} expense{pending.length === 1 ? "" : "s"} pending approval (Rs.{" "}
          {rs0(pending.reduce((s, e) => s + e.amount, 0))}) — review in Approvals →
        </Link>
      )}

      {/* Category tiles (approved; site/status/search/date filters applied) */}
      <div className="no-print grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
        {categoryTotals.map(({ category, total, count }) => {
          const Icon = CATEGORY_ICONS[category];
          const active = categoryFilter === category;
          return (
            <button
              key={category}
              aria-pressed={active}
              onClick={() => setCategoryFilter(active ? "all" : category)}
              className={`text-left rounded-2xl border card-shadow p-4 transition-colors ${
                active
                  ? "bg-[#181B20] border-[#181B20] text-white"
                  : "bg-white border-gray-200 hover:border-[#FF6600]"
              }`}
            >
              <p
                className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${
                  active ? "text-gray-300" : "text-gray-400"
                }`}
              >
                <Icon className="w-4 h-4 text-[#FF6600]" /> {category}
              </p>
              <p className="text-lg font-black font-mono tracking-tight mt-1.5">Rs. {rs0(total)}</p>
              <p className={`text-[11px] mt-0.5 ${active ? "text-gray-400" : "text-gray-400"}`}>
                {count} approved
              </p>
            </button>
          );
        })}
        <div className="rounded-2xl border border-[#FF6600] bg-[#FFF4ED] card-shadow p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#E65C00]">
            <Receipt className="w-4 h-4" /> Grand Total
          </p>
          <p className="text-lg font-black font-mono tracking-tight text-gray-900 mt-1.5">
            Rs. {rs0(grandTotal)}
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">
            {grandCount} approved{from || to ? " in range" : ""}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="no-print bg-white rounded-2xl border border-gray-200 card-shadow p-4 flex flex-wrap items-end gap-3">
        <div>
          <label className={labelCls} htmlFor="exp-category">Category</label>
          <select
            id="exp-category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as "all" | ExpenseCategory)}
            className={filterCls}
          >
            <option value="all">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="exp-site">Factory</label>
          <select id="exp-site" value={siteFilter} onChange={(e) => setSiteFilter(e.target.value)} className={filterCls}>
            <option value="all">All factories</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="exp-status">Status</label>
          <select
            id="exp-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | Expense["status"])}
            className={filterCls}
          >
            <option value="all">All statuses</option>
            <option value="approved">Approved</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="exp-from">From</label>
          <input
            id="exp-from"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(e) => setFrom(e.target.value)}
            className={filterCls}
          />
        </div>
        <div>
          <label className={labelCls} htmlFor="exp-to">To</label>
          <input
            id="exp-to"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => setTo(e.target.value)}
            className={filterCls}
          />
        </div>
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search expenses"
            placeholder="Search note, entry no, site, entered by…"
            className="w-full pl-9 pr-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#FF6600] min-h-[44px]"
          />
        </div>
        <div className="flex gap-1.5">
          <button
            onClick={() => setView("list")}
            className={`inline-flex items-center gap-1.5 px-3 min-h-[44px] text-xs font-bold rounded-lg border transition-colors ${
              view === "list"
                ? "bg-[#181B20] text-white border-[#181B20]"
                : "bg-white text-gray-700 border-gray-200 hover:bg-orange-50 hover:text-[#FF6600]"
            }`}
          >
            <List className="w-4 h-4" /> List
          </button>
          <button
            onClick={() => setView("ledger")}
            className={`inline-flex items-center gap-1.5 px-3 min-h-[44px] text-xs font-bold rounded-lg border transition-colors ${
              view === "ledger"
                ? "bg-[#181B20] text-white border-[#181B20]"
                : "bg-white text-gray-700 border-gray-200 hover:bg-orange-50 hover:text-[#FF6600]"
            }`}
          >
            <BookOpen className="w-4 h-4" /> Category Ledger
          </button>
        </div>
      </div>

      {/* Table / ledger view */}
      {view === "list" ? (
        <div className="print-area bg-white rounded-2xl border border-gray-200 card-shadow overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-gray-100">
            <h2 className="text-base font-black text-gray-900">Expense Register</h2>
            <span className="text-xs text-gray-500">
              {filtered.length} shown · approved total{" "}
              <span className="font-mono font-bold text-gray-900">Rs. {rs0(filteredApprovedTotal)}</span>
            </span>
          </div>
          <div className="overflow-x-auto max-h-[680px] overflow-y-auto">
            <table className="w-full text-left text-xs min-w-[1040px]">
              {tableHead(false)}
              <tbody className="divide-y divide-gray-100">
                {filtered.map((e) => expenseRow(e))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-sm text-gray-500">
                      No expenses match these filters.
                    </td>
                  </tr>
                )}
              </tbody>
              {filtered.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-gray-900 bg-gray-50 font-black text-gray-900">
                    <td className="py-3 px-4" colSpan={3}>
                      Approved Total (shown)
                    </td>
                    <td className="py-3 px-4 text-right font-mono whitespace-nowrap">
                      Rs. {rs0(filteredApprovedTotal)}
                    </td>
                    <td className="py-3 px-4" colSpan={6} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {ledgerSections.map((section) => {
            const Icon = CATEGORY_ICONS[section.category];
            return (
              <div
                key={section.category}
                className="print-area bg-white rounded-2xl border border-gray-200 card-shadow overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-gray-100">
                  <h2 className="text-base font-black text-gray-900 flex items-center gap-2">
                    <Icon className="w-5 h-5 text-[#FF6600]" /> {section.category} Ledger
                  </h2>
                  <span className="text-xs text-gray-500">
                    {section.rows.length} entries · approved total{" "}
                    <span className="font-mono font-bold text-gray-900">Rs. {rs0(section.total)}</span>
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[1100px]">
                    {tableHead(true)}
                    <tbody className="divide-y divide-gray-100">
                      {section.rows.map(({ expense, running }) => expenseRow(expense, running))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-gray-900 bg-gray-50 font-black text-gray-900">
                        <td className="py-3 px-4" colSpan={3}>
                          {section.category} Total
                        </td>
                        <td className="py-3 px-4 text-right font-mono whitespace-nowrap">
                          Rs. {rs0(section.total)}
                        </td>
                        <td className="py-3 px-4" colSpan={7} />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            );
          })}
          {ledgerSections.length === 0 && (
            <div className="bg-white rounded-2xl border border-gray-200 card-shadow py-10 text-center text-sm text-gray-500">
              No expenses match these filters.
            </div>
          )}
        </div>
      )}

      <p className="no-print text-xs text-gray-500">
        Approved expenses post to the bank / cash ledger by “paid from”. Salary category is available
        here for one-off payments — monthly staff salary runs through Payroll.
      </p>

      {/* Add expense modal */}
      {form && (
        <Modal
          label="Add expense"
          onClose={() => setForm(null)}
          onSubmit={submitForm}
          backdropClassName="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3"
          panelClassName="w-full max-w-md bg-white rounded-2xl shadow-overlay max-h-[92vh] overflow-y-auto"
        >
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <div>
                <h3 className="text-base font-black text-gray-900">Add Expense</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Admin entry — approved immediately and posted to the {form.paidFrom} ledger.
                </p>
              </div>
              <button
                onClick={() => setForm(null)}
                className="w-11 h-11 -my-2 -mr-2 flex items-center justify-center text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-100"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls} htmlFor="expf-date">Date *</label>
                  <input
                    id="expf-date"
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="expf-category">Category *</label>
                  <select
                    id="expf-category"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}
                    className={inputCls}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls} htmlFor="expf-site">Site *</label>
                <select
                  id="expf-site"
                  value={form.siteId}
                  onChange={(e) => setForm({ ...form, siteId: e.target.value })}
                  className={inputCls}
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.city})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls} htmlFor="expf-amount">Amount (Rs.) *</label>
                  <input
                    id="expf-amount"
                    aria-invalid={!!formError}
                    aria-describedby={formError ? "expenses-form-error" : undefined}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    placeholder="0"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="expf-paid">Paid From *</label>
                  <select
                    id="expf-paid"
                    value={form.paidFrom}
                    onChange={(e) => setForm({ ...form, paidFrom: e.target.value as "cash" | "bank" })}
                    className={inputCls}
                  >
                    <option value="cash">Cash</option>
                    <option value="bank">Bank (Alfalah BPT)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls} htmlFor="expf-note">Note *</label>
                <input
                  id="expf-note"
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  placeholder="e.g. Diesel for generator, crew food, welding rods"
                  className={inputCls}
                />
              </div>
              {formError && (
                <p id="expenses-form-error" role="alert" className="px-3 py-2.5 text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl">
                  {formError}
                </p>
              )}
            </div>
            <div className="flex gap-2 px-5 py-4 border-t border-gray-100">
              <button
                onClick={() => setForm(null)}
                className="flex-1 min-h-[44px] text-sm font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={submitForm}
                className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] text-sm font-bold text-white bg-[#FF6600] hover:bg-[#E65C00] rounded-xl transition-colors"
              >
                <Plus className="w-4 h-4" /> Save Expense
              </button>
            </div>
        </Modal>
      )}

      {/* Photo lightbox */}
      {photoView && photoView.photo && (
        <Modal
          label={`Expense ${photoView.entryNo} photo`}
          onClose={() => setPhotoView(null)}
          backdropClassName="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          panelClassName="w-full max-w-lg bg-white rounded-2xl overflow-hidden"
        >
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
              <p className="text-sm font-bold text-gray-900">
                {photoView.entryNo} · {photoView.category} · Rs. {rs0(photoView.amount)} ·{" "}
                {siteName(photoView.siteId)}
              </p>
              <button
                onClick={() => setPhotoView(null)}
                className="w-11 h-11 -my-2 -mr-2 flex items-center justify-center text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-100"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img src={photoView.photo} alt={`Expense ${photoView.entryNo} photo`} className="w-full max-h-[70vh] object-contain bg-gray-50" />
            <p className="px-5 py-3 text-xs text-gray-500">
              {dmy(photoView.date)} · {photoView.note} · entered by {photoView.enteredBy}
            </p>
        </Modal>
      )}
    </div>
  );
}

export default function ExpensesPage() {
  return (
    <Suspense fallback={null}>
      <ExpensesPageInner />
    </Suspense>
  );
}
