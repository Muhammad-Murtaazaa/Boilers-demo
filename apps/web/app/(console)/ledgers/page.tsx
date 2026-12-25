"use client";

/**
 * Ledgers — client-format books (Vendor | Client | Bank & Cash).
 * Columns mirror the client's printed ledger exactly:
 * Date | Particular | B.# | V.# | Qty | Rate | Debit | Credit | Balance (CR/DB)
 * with a Total Debit/Credit footer, a Ledger Summary strip and an
 * Items Summary table. All figures come from DemoStore ledger builders
 * (opening + postings); this page only formats and records payments.
 */

import { useEffect, useMemo, useState, Suspense, useRef } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  BookOpen,
  Search,
  Printer,
  Download,
  Plus,
  X,
  Phone,
  Building2,
  Truck,
  Landmark,
  ArrowDownCircle,
  ArrowUpCircle,
  CalendarRange,
  CheckCircle2,
  Trash2,
} from "lucide-react";
import { DemoStore } from "../../demo-store";
import type { LedgerLine, LedgerResult, MoneyAccount, Payment, Site, Vendor } from "../../demo-store";
import Modal from "../_components/Modal";
import { canSeeMoneyDetails } from "../_components/role-access";

/* Formatting helpers (client print format) */

const rs2 = (n: number): string =>
  n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rs0 = (n: number): string =>
  n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
const qty3 = (n: number): string =>
  n.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

/** ISO yyyy-mm-dd -> dd/mm/yyyy (client ledger format). */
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

type Tab = "vendor" | "client" | "bank";
type Preset = "all" | "thisMonth" | "lastMonth" | "last90";

const PRESETS: { id: Preset; label: string }[] = [
  { id: "all", label: "All Time" },
  { id: "thisMonth", label: "This Month" },
  { id: "lastMonth", label: "Last Month" },
  { id: "last90", label: "Last 90 Days" },
];

function presetRange(preset: Preset): { from: string; to: string } {
  const now = new Date();
  if (preset === "thisMonth") {
    return { from: isoOf(new Date(now.getFullYear(), now.getMonth(), 1)), to: todayIso() };
  }
  if (preset === "lastMonth") {
    return {
      from: isoOf(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      to: isoOf(new Date(now.getFullYear(), now.getMonth(), 0)),
    };
  }
  if (preset === "last90") {
    const start = new Date(now);
    start.setDate(start.getDate() - 89);
    return { from: isoOf(start), to: todayIso() };
  }
  return { from: "", to: "" };
}

/* Day subtotal rows ("Raw Purchase Total" / "Steam Sale Total") */

interface DisplayRow {
  kind: "line" | "subtotal";
  line?: LedgerLine;
  date: string;
  label?: string;
  qty?: number;
  amount?: number;
  amountSide?: "debit" | "credit";
}

function buildDisplayRows(lines: LedgerLine[], tab: Tab): DisplayRow[] {
  const rows: DisplayRow[] = lines.map((line) => ({ kind: "line", line, date: line.date }));
  if (tab === "bank") return rows;

  const prefix = tab === "vendor" ? "PV" : "SV";
  const label = tab === "vendor" ? "Raw Purchase Total" : "Steam Sale Total";
  const out: DisplayRow[] = [];
  let i = 0;
  while (i < rows.length) {
    const row = rows[i];
    if (!row || !row.line) {
      i += 1;
      continue;
    }
    out.push(row);
    if (!row.line.voucherNo.startsWith(prefix)) {
      i += 1;
      continue;
    }
    let qty = row.line.qty ?? 0;
    let amount = tab === "vendor" ? row.line.credit : row.line.debit;
    let count = 1;
    let j = i + 1;
    while (j < rows.length) {
      const next = rows[j];
      if (!next || !next.line) break;
      if (next.date !== row.date || !next.line.voucherNo.startsWith(prefix)) break;
      out.push(next);
      qty += next.line.qty ?? 0;
      amount += tab === "vendor" ? next.line.credit : next.line.debit;
      count += 1;
      j += 1;
    }
    if (count >= 2) {
      out.push({
        kind: "subtotal",
        date: row.date,
        label,
        qty,
        amount,
        amountSide: tab === "vendor" ? "credit" : "debit",
      });
    }
    i = j;
  }
  return out;
}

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

/* Payment / receipt / other-entry modal */

type MoneyKind = "vendor_payment" | "client_receipt" | "other_in" | "other_out";

interface MoneyFormState {
  kind: MoneyKind;
  date: string;
  amount: string;
  accountId: string;
  chequeNo: string;
  note: string;
  partyName: string;
}

const KIND_TITLES: Record<MoneyKind, string> = {
  vendor_payment: "Record Payment",
  client_receipt: "Record Receipt",
  other_in: "Other Receipt (In)",
  other_out: "Other Payment (Out)",
};

const inputCls =
  "w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#FF6600] bg-white min-h-[44px]";
const labelCls = "block text-xs font-bold text-gray-700 mb-1";

function LedgersPageInner() {
  const [mounted, setMounted] = useState(false);
  const [tick, setTick] = useState(0);

  const [tab, setTab] = useState<Tab>("vendor");
  const [vendorId, setVendorId] = useState<string>("");
  const [siteId, setSiteId] = useState<string>("");
  const [accountId, setAccountId] = useState<string>("");
  const [partySearch, setPartySearch] = useState("");
  const [preset, setPreset] = useState<Preset>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [moneyForm, setMoneyForm] = useState<MoneyFormState | null>(null);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Payment | null>(null);

  useEffect(() => {
    setMounted(true);
    // Deep links from GlobalSearch: /ledgers?vendor=<id> opens that
    // vendor's ledger, ?site=<id> the client ledger, ?account=<id> the
    // bank/cash ledger. Unknown ids are ignored (defaults apply).
    try {
      const params = new URLSearchParams(window.location.search);
      const vendorParam = params.get("vendor");
      const siteParam = params.get("site");
      const accountParam = params.get("account");
      if (vendorParam && DemoStore.getVendors().some((v) => v.id === vendorParam)) {
        setTab("vendor");
        setVendorId(vendorParam);
      } else if (siteParam && DemoStore.getSites().some((s) => s.id === siteParam)) {
        setTab("client");
        setSiteId(siteParam);
      } else if (
        accountParam &&
        DemoStore.getAccounts().some((a) => a.id === accountParam)
      ) {
        setTab("bank");
        setAccountId(accountParam);
      }
    } catch {
      // ignore — plain /ledgers still works
    }
    return DemoStore.subscribe(() => setTick((t) => t + 1));
  }, []);

  const vendors: Vendor[] = mounted ? DemoStore.getVendors() : [];
  const sites: Site[] = mounted ? DemoStore.getSites() : [];
  const accounts: MoneyAccount[] = mounted ? DemoStore.getAccounts() : [];
  const activeUser = mounted ? DemoStore.getActiveUser() : null;
  // Deleting a payment/receipt is Admin/Accounts only (money details).
  const canDeletePayment = canSeeMoneyDetails(activeUser?.role);
  const paymentsById = new Map(
    (mounted ? DemoStore.getPayments() : []).map((pay) => [pay.id, pay])
  );
  const companyName = mounted ? DemoStore.getSettings().companyName : "";

  useEffect(() => {
    if (!mounted) return;
    if (!vendorId && vendors.length > 0) setVendorId(vendors[0]?.id ?? "");
    if (!siteId && sites.length > 0) setSiteId(sites[0]?.id ?? "");
    if (!accountId && accounts.length > 0) setAccountId(accounts[0]?.id ?? "");
  }, [mounted, vendorId, siteId, accountId, vendors, sites, accounts]);

  const selectedVendor = vendors.find((v) => v.id === vendorId) ?? null;
  const selectedSite = sites.find((s) => s.id === siteId) ?? null;
  const selectedAccount = accounts.find((a) => a.id === accountId) ?? null;

  const result: LedgerResult | null = useMemo(() => {
    if (!mounted) return null;
    const f = from || undefined;
    const t = to || undefined;
    if (tab === "vendor" && vendorId) return DemoStore.vendorLedger(vendorId, f, t);
    if (tab === "client" && siteId) return DemoStore.clientLedger(siteId, f, t);
    if (tab === "bank" && accountId) return DemoStore.accountLedger(accountId, f, t);
    return null;
    // tick: any store change (approval/payment/sync) must refresh lines,
    // closing, summary and CSV — omitting it showed stale money (D-07).
  }, [mounted, tab, vendorId, siteId, accountId, from, to, tick]);

  const displayRows = useMemo(
    () => (result ? buildDisplayRows(result.lines, tab) : []),
    [result, tab]
  );

  const summary = useMemo(() => {
    const lines = result?.lines ?? [];
    const purchase = lines
      .filter((l) => l.voucherNo.startsWith("PV"))
      .reduce((sum, l) => sum + l.credit, 0);
    const sale = lines
      .filter((l) => l.voucherNo.startsWith("SV"))
      .reduce((sum, l) => sum + l.debit, 0);
    const paidOut = lines
      .filter((l) => l.voucherNo.startsWith("CP"))
      .reduce((sum, l) => sum + l.debit, 0);
    const receivedIn = lines
      .filter((l) => l.voucherNo.startsWith("CR"))
      .reduce((sum, l) => sum + l.credit, 0);
    const ledgerDays = new Set(lines.map((l) => l.date)).size;
    return {
      purchase,
      netPurchase: purchase - paidOut,
      sale,
      netSale: sale - receivedIn,
      ledgerDays,
    };
  }, [result]);

  // Dashboard "Record payment/receipt" links here as /ledgers?add=1 —
  // open the record-payment modal for the current tab's party.
  const searchParams = useSearchParams();
  const autoOpened = useRef(false);
  useEffect(() => {
    if (autoOpened.current || !mounted || searchParams.get("add") !== "1") return;
    autoOpened.current = true;
    openMoneyForm(tab === "client" ? "client_receipt" : "vendor_payment");
    window.history.replaceState(null, "", window.location.pathname);
    // openMoneyForm/tab re-created each render; ref guard is one-shot.
  }, [searchParams, mounted]);

  if (!mounted) {
    return <div className="py-16 text-center text-sm text-gray-500">Loading ledgers…</div>;
  }

  const applyPreset = (p: Preset) => {
    setPreset(p);
    const range = presetRange(p);
    setFrom(range.from);
    setTo(range.to);
  };

  const partyName =
    tab === "vendor"
      ? selectedVendor?.name ?? ""
      : tab === "client"
        ? selectedSite?.name ?? ""
        : selectedAccount?.name ?? "";
  const partyCode =
    tab === "vendor"
      ? selectedVendor?.code ?? ""
      : tab === "client"
        ? selectedSite?.code ?? ""
        : selectedAccount?.code ?? "";
  const partyPhone =
    tab === "vendor"
      ? selectedVendor?.phone ?? ""
      : tab === "client"
        ? selectedSite?.foremanPhone ?? ""
        : selectedAccount?.accountNo ?? "";
  const ledgerTitle =
    tab === "vendor" ? "Vendor Ledger" : tab === "client" ? "Client Ledger" : "Bank & Cash Ledger";
  const qtyUnitLabel = tab === "vendor" ? "Monds" : tab === "client" ? "Tons" : "";

  const openMoneyForm = (kind: MoneyKind) => {
    const bank = accounts.find((a) => a.kind === "bank");
    setFormError("");
    setMoneyForm({
      kind,
      date: todayIso(),
      amount: "",
      accountId: tab === "bank" && accountId ? accountId : bank?.id ?? accounts[0]?.id ?? "",
      chequeNo: "",
      note: kind === "client_receipt" ? "BILL" : "",
      partyName: "",
    });
  };

  const submitMoneyForm = () => {
    if (!moneyForm) return;
    const amount = Number(moneyForm.amount);
    const account = accounts.find((a) => a.id === moneyForm.accountId) ?? null;
    if (!moneyForm.date) return setFormError("Choose the date.");
    if (!Number.isFinite(amount) || amount <= 0)
      return setFormError("Enter an amount greater than zero.");
    if (!account) return setFormError("Choose an account (bank or cash).");
    if (account.kind === "bank" && !moneyForm.chequeNo.trim()) {
      return setFormError("Enter the cheque number for bank payments / receipts.");
    }
    if (
      (moneyForm.kind === "other_in" || moneyForm.kind === "other_out") &&
      !moneyForm.partyName.trim()
    ) {
      return setFormError("Enter a name / head for this entry (e.g. PROFIT, RETURNABLE).");
    }

    const party =
      moneyForm.kind === "vendor_payment"
        ? {
            partyType: "vendor" as const,
            partyId: selectedVendor?.id ?? null,
            partyName: selectedVendor?.name ?? "",
          }
        : moneyForm.kind === "client_receipt"
          ? {
              partyType: "client" as const,
              partyId: selectedSite?.id ?? null,
              partyName: selectedSite?.name ?? "",
            }
          : { partyType: "other" as const, partyId: null, partyName: moneyForm.partyName.trim() };

    // Store refuses payments that overdraw the paying account — say so
    // plainly with the balance instead of a generic refusal.
    if (moneyForm.kind === "vendor_payment" || moneyForm.kind === "other_out") {
      const bal = DemoStore.accountBalance(account.id);
      if (amount > bal) {
        return setFormError(
          `Could not save: Rs. ${rs2(amount)} would overdraw ${account.name} (balance Rs. ${rs2(bal)}). Record a receipt first or pay a smaller amount.`
        );
      }
    }
    const saved = DemoStore.addPayment({
      date: moneyForm.date,
      kind: moneyForm.kind,
      partyType: party.partyType,
      partyId: party.partyId,
      partyName: party.partyName,
      accountId: account.id,
      chequeNo: account.kind === "bank" ? moneyForm.chequeNo.trim() : null,
      amount,
      note: moneyForm.note.trim(),
      enteredBy: activeUser?.name ?? "Unknown",
    });
    if (!saved) {
      return setFormError(
        "Could not save — the account may not cover this amount, or the cheque number or vendor/client is not valid. Please check the balance and details, then try again."
      );
    }
    setMoneyForm(null);
    setNotice(
      `${KIND_TITLES[moneyForm.kind]} saved — voucher ${saved.voucherNo}, Rs. ${rs2(saved.amount)} (${party.partyName}).`
    );
  };

  const exportCsv = () => {
    if (!result) return;
    const rows: string[][] = [
      [companyName || "Stoker Boilers", ledgerTitle],
      ["Vendor / Client", `${partyName} (${partyCode})`],
      ["Period", `${from ? dmy(from) : "Start"} to ${to ? dmy(to) : "Date"}`],
      [],
      [
        "Date",
        "Particular",
        "B.#",
        "V.#",
        `Qty${qtyUnitLabel ? ` (${qtyUnitLabel})` : ""}`,
        "Rate",
        "Debit",
        "Credit",
        "Balance",
        "CR/DB",
      ],
      ...result.lines.map((l) => [
        dmy(l.date),
        l.particular,
        l.bookNo,
        l.voucherNo,
        l.qty === null ? "" : qty3(l.qty),
        l.rate === null ? "" : rs2(l.rate),
        l.debit ? rs2(l.debit) : "",
        l.credit ? rs2(l.credit) : "",
        rs2(l.balance),
        l.balanceType,
      ]),
      [],
      [
        "",
        "Total",
        "",
        "",
        result.totalQty ? qty3(result.totalQty) : "",
        "",
        rs2(result.totalDebit),
        rs2(result.totalCredit),
        rs2(result.closingBalance),
        result.closingType,
      ],
    ];
    if (result.itemsSummary.length > 0) {
      rows.push([], ["Items Summary"], ["Item", "Qty", "Amount"]);
      for (const item of result.itemsSummary) {
        rows.push([item.itemName, qty3(item.qty), rs2(item.amount)]);
      }
    }
    const safeName = partyName.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "ledger";
    downloadCsv(`${ledgerTitle.replace(/\s+/g, "-")}-${safeName}.csv`, rows);
  };

  const search = partySearch.trim().toLowerCase();
  const visibleVendors = vendors.filter(
    (v) => !search || v.name.toLowerCase().includes(search) || v.code.includes(search)
  );
  const visibleSites = sites.filter(
    (s) =>
      !search ||
      s.name.toLowerCase().includes(search) ||
      s.clientName.toLowerCase().includes(search) ||
      s.code.includes(search)
  );
  const visibleAccounts = accounts.filter(
    (a) => !search || a.name.toLowerCase().includes(search) || a.code.includes(search)
  );

  const balanceBadge = (value: number, positiveType: "CR" | "DB") => {
    const type = value >= 0 ? positiveType : positiveType === "CR" ? "DB" : "CR";
    return (
      <span className="font-mono text-xs font-bold whitespace-nowrap">
        Rs. {rs0(Math.abs(value))}{" "}
        <span className={type === "CR" ? "text-emerald-600" : "text-[#FF6600]"}>{type}</span>
      </span>
    );
  };

  const summaryCells: { label: string; value: string }[] = [
    {
      label: "Total Qty",
      value: result && result.totalQty ? `${qty3(result.totalQty)} ${qtyUnitLabel}`.trim() : "—",
    },
    { label: "Purchase", value: summary.purchase ? `Rs. ${rs2(summary.purchase)}` : "—" },
    { label: "Net Purchase", value: summary.purchase ? `Rs. ${rs2(summary.netPurchase)}` : "—" },
    { label: "Sale", value: summary.sale ? `Rs. ${rs2(summary.sale)}` : "—" },
    { label: "Net Sale", value: summary.sale ? `Rs. ${rs2(summary.netSale)}` : "—" },
    { label: "Total Debit", value: result ? `Rs. ${rs2(result.totalDebit)}` : "—" },
    { label: "Total Credit", value: result ? `Rs. ${rs2(result.totalCredit)}` : "—" },
    { label: "Ledger Days", value: String(summary.ledgerDays) },
  ];

  const tabs: { id: Tab; label: string; icon: typeof Truck }[] = [
    { id: "vendor", label: "Vendor Ledger", icon: Truck },
    { id: "client", label: "Client Ledger", icon: Building2 },
    { id: "bank", label: "Bank & Cash", icon: Landmark },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-[#FF6600]" /> Ledgers
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Vendor, client and bank books in the client print format — opening balance, every
            voucher line, running CR/DB balance.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tab === "vendor" && selectedVendor && (
            <button
              onClick={() => openMoneyForm("vendor_payment")}
              className="inline-flex items-center gap-1.5 px-4 min-h-[44px] text-sm font-bold text-white bg-[#FF6600] hover:bg-[#E65C00] rounded-xl transition-colors"
            >
              <ArrowUpCircle className="w-4 h-4" /> Record Payment
            </button>
          )}
          {tab === "client" && selectedSite && (
            <button
              onClick={() => openMoneyForm("client_receipt")}
              className="inline-flex items-center gap-1.5 px-4 min-h-[44px] text-sm font-bold text-white bg-[#FF6600] hover:bg-[#E65C00] rounded-xl transition-colors"
            >
              <ArrowDownCircle className="w-4 h-4" /> Record Receipt
            </button>
          )}
          {tab === "bank" && (
            <>
              <button
                onClick={() => openMoneyForm("other_in")}
                className="inline-flex items-center gap-1.5 px-4 min-h-[44px] text-sm font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors"
              >
                <ArrowDownCircle className="w-4 h-4" /> Other In
              </button>
              <button
                onClick={() => openMoneyForm("other_out")}
                className="inline-flex items-center gap-1.5 px-4 min-h-[44px] text-sm font-bold text-white bg-[#FF6600] hover:bg-[#E65C00] rounded-xl transition-colors"
              >
                <ArrowUpCircle className="w-4 h-4" /> Other Out
              </button>
            </>
          )}
          <button
            onClick={exportCsv}
            disabled={!result}
            className="inline-flex items-center gap-1.5 px-4 min-h-[44px] text-sm font-bold text-gray-700 bg-white hover:bg-orange-50 hover:text-[#FF6600] border border-gray-200 rounded-xl transition-colors disabled:opacity-50"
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

      <div className="no-print flex flex-wrap gap-2">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => {
              setTab(id);
              setPartySearch("");
            }}
            className={`inline-flex items-center gap-2 px-4 min-h-[44px] text-sm font-bold rounded-xl border transition-colors ${
              tab === id
                ? "bg-[#181B20] text-white border-[#181B20]"
                : "bg-white text-gray-700 border-gray-200 hover:bg-orange-50 hover:text-[#FF6600]"
            }`}
          >
            <Icon className={`w-4 h-4 ${tab === id ? "text-[#FF6600]" : ""}`} /> {label}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-[300px_1fr] gap-5 items-start">
        {/* Party picker */}
        <div className="no-print bg-white rounded-2xl border border-gray-200 card-shadow overflow-hidden">
          <div className="p-3 border-b border-gray-100">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                aria-label="Search parties"
                value={partySearch}
                onChange={(e) => setPartySearch(e.target.value)}
                placeholder={
                  tab === "vendor"
                    ? "Search vendor / code…"
                    : tab === "client"
                      ? "Search factory / client…"
                      : "Search account…"
                }
                className="w-full pl-9 pr-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#FF6600] min-h-[44px]"
              />
            </div>
          </div>
          <div className="max-h-[520px] overflow-y-auto divide-y divide-gray-50">
            {tab === "vendor" &&
              visibleVendors.map((v) => (
                <button
                  key={v.id}
                  onClick={() => setVendorId(v.id)}
                  className={`w-full text-left px-4 py-3 min-h-[44px] transition-colors ${
                    v.id === vendorId
                      ? "bg-[#FFF4ED] border-l-4 border-[#FF6600]"
                      : "hover:bg-gray-50 border-l-4 border-transparent"
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-gray-900 truncate">{v.name}</span>
                    {balanceBadge(DemoStore.vendorBalance(v.id), "CR")}
                  </span>
                  <span className="text-[11px] text-gray-500">
                    Code {v.code} · {v.city}
                    {v.status === "inactive" ? " · inactive" : ""}
                  </span>
                </button>
              ))}
            {tab === "client" &&
              visibleSites.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setSiteId(s.id)}
                  className={`w-full text-left px-4 py-3 min-h-[44px] transition-colors ${
                    s.id === siteId
                      ? "bg-[#FFF4ED] border-l-4 border-[#FF6600]"
                      : "hover:bg-gray-50 border-l-4 border-transparent"
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-gray-900 truncate">{s.name}</span>
                    {balanceBadge(DemoStore.clientBalance(s.id), "DB")}
                  </span>
                  <span className="text-[11px] text-gray-500">
                    Code {s.code} · {s.city}
                    {s.status === "inactive" ? " · inactive" : ""}
                  </span>
                </button>
              ))}
            {tab === "bank" &&
              visibleAccounts.map((a) => (
                <button
                  key={a.id}
                  onClick={() => setAccountId(a.id)}
                  className={`w-full text-left px-4 py-3 min-h-[44px] transition-colors ${
                    a.id === accountId
                      ? "bg-[#FFF4ED] border-l-4 border-[#FF6600]"
                      : "hover:bg-gray-50 border-l-4 border-transparent"
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-gray-900 truncate">{a.name}</span>
                    {balanceBadge(DemoStore.accountBalance(a.id), "DB")}
                  </span>
                  <span className="text-[11px] text-gray-500">
                    Code {a.code} · {a.kind === "bank" ? a.accountNo : "Cash in hand"}
                  </span>
                </button>
              ))}
            {((tab === "vendor" && visibleVendors.length === 0) ||
              (tab === "client" && visibleSites.length === 0) ||
              (tab === "bank" && visibleAccounts.length === 0)) && (
              <p className="px-4 py-8 text-center text-sm text-gray-500">
                No match for “{partySearch}”.
              </p>
            )}
          </div>
          <p className="px-4 py-2.5 text-[11px] text-gray-400 border-t border-gray-100">
            {tab === "vendor"
              ? "CR = amount payable to vendor."
              : tab === "client"
                ? "DB = amount receivable from factory client."
                : "DB = balance in bank / cash."}
          </p>
        </div>

        <div className="space-y-5 min-w-0">
          {/* Date range */}
          <div className="no-print bg-white rounded-2xl border border-gray-200 card-shadow p-4 flex flex-wrap items-end gap-3">
            <div>
              <label className={labelCls} htmlFor="ledger-from">
                From
              </label>
              <input
                id="ledger-from"
                type="date"
                value={from}
                max={to || undefined}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPreset("all");
                }}
                className="px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#FF6600] min-h-[44px]"
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="ledger-to">
                To
              </label>
              <input
                id="ledger-to"
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPreset("all");
                }}
                className="px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#FF6600] min-h-[44px]"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 pb-0.5">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => applyPreset(p.id)}
                  className={`px-3 min-h-[44px] text-xs font-bold rounded-lg border transition-colors ${
                    preset === p.id && (p.id === "all" ? !from && !to : true)
                      ? "bg-[#FF6600] text-white border-[#FF6600]"
                      : "bg-white text-gray-700 border-gray-200 hover:bg-orange-50 hover:text-[#FF6600]"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-gray-500 pb-3">
              <CalendarRange className="w-4 h-4 text-[#FF6600]" />
              {from || to
                ? `${from ? dmy(from) : "Start"} — ${to ? dmy(to) : "Today"}`
                : "Full ledger from opening"}
            </span>
          </div>

          {/* Printable ledger */}
          <div className="print-area bg-white rounded-2xl border border-gray-200 card-shadow overflow-hidden">
            <div className="px-5 pt-5 pb-4 border-b-2 border-gray-900">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-black uppercase tracking-widest text-[#FF6600]">
                    {companyName || "Stoker Boilers"}
                  </p>
                  <h2 className="text-xl font-black text-gray-900 mt-0.5">{ledgerTitle}</h2>
                  <p className="text-sm text-gray-600 mt-1">
                    <span className="font-bold text-gray-900">{partyName || "—"}</span>
                    {partyCode && <span> · Code {partyCode}</span>}
                    {partyPhone && (
                      <span className="inline-flex items-center gap-1 ml-2">
                        <Phone className="w-3.5 h-3.5 text-gray-400" />
                        {tab === "bank" ? `A/C ${partyPhone}` : partyPhone}
                      </span>
                    )}
                    {tab === "client" && selectedSite && (
                      <span className="block text-xs text-gray-500 mt-0.5">
                        {selectedSite.clientName} · {selectedSite.city} · Foreman{" "}
                        {selectedSite.foremanName}
                      </span>
                    )}
                    {tab === "vendor" && selectedVendor && (
                      <span className="block text-xs text-gray-500 mt-0.5">
                        {selectedVendor.city} · Usual rate Rs. {rs0(selectedVendor.usualRatePerMond)}{" "}
                        / Mond
                      </span>
                    )}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                    Closing Balance
                  </p>
                  <p className="text-2xl font-black text-gray-900 font-mono tracking-tight">
                    {result ? `Rs. ${rs2(Math.abs(result.closingBalance))}` : "—"}{" "}
                    <span
                      className={
                        result?.closingType === "CR"
                          ? "text-emerald-600 text-base"
                          : "text-[#FF6600] text-base"
                      }
                    >
                      {result?.closingType ?? ""}
                    </span>
                  </p>
                  <p className="text-xs text-gray-500">
                    {from || to
                      ? `${from ? dmy(from) : "Start"} to ${to ? dmy(to) : dmy(todayIso())}`
                      : "From opening to date"}
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[860px]">
                <thead className="sticky top-0 bg-gray-50">
                  <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500">
                    <th scope="col" className="py-3 px-4 font-bold whitespace-nowrap">Date</th>
                    <th scope="col" className="py-3 px-4 font-bold">Particular</th>
                    <th scope="col" className="py-3 px-3 font-bold whitespace-nowrap">B.#</th>
                    <th scope="col" className="py-3 px-3 font-bold whitespace-nowrap">V.#</th>
                    <th scope="col" className="py-3 px-4 font-bold text-right whitespace-nowrap">
                      Qty{qtyUnitLabel ? ` (${qtyUnitLabel})` : ""}
                    </th>
                    <th scope="col" className="py-3 px-4 font-bold text-right whitespace-nowrap">Rate</th>
                    <th scope="col" className="py-3 px-4 font-bold text-right whitespace-nowrap">Debit</th>
                    <th scope="col" className="py-3 px-4 font-bold text-right whitespace-nowrap">Credit</th>
                    <th scope="col" className="py-3 px-4 font-bold text-right whitespace-nowrap">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {displayRows.map((row, idx) => {
                    if (row.kind === "subtotal") {
                      return (
                        <tr key={`sub-${idx}`} className="bg-[#FFF4ED] font-bold text-gray-900">
                          <td className="py-2.5 px-4 whitespace-nowrap font-mono">{dmy(row.date)}</td>
                          <td className="py-2.5 px-4" colSpan={3}>
                            {row.label}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono">
                            {row.qty !== undefined ? qty3(row.qty) : ""}
                          </td>
                          <td className="py-2.5 px-4" />
                          <td className="py-2.5 px-4 text-right font-mono">
                            {row.amountSide === "debit" && row.amount !== undefined
                              ? rs2(row.amount)
                              : ""}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono">
                            {row.amountSide === "credit" && row.amount !== undefined
                              ? rs2(row.amount)
                              : ""}
                          </td>
                          <td className="py-2.5 px-4" />
                        </tr>
                      );
                    }
                    const line = row.line;
                    if (!line) return null;
                    const isOpening = line.voucherNo.startsWith("OV");
                    return (
                      <tr
                        key={`${line.refId ?? line.voucherNo}-${idx}`}
                        className={
                          isOpening
                            ? "bg-gray-50 font-semibold"
                            : idx % 2 === 1
                              ? "bg-gray-50/60"
                              : ""
                        }
                      >
                        <td className="py-2.5 px-4 whitespace-nowrap font-mono text-gray-700">
                          {dmy(line.date)}
                        </td>
                        <td className="py-2.5 px-4 text-gray-900">
                          {line.particular}
                          {canDeletePayment &&
                            line.refId &&
                            paymentsById.has(line.refId) && (
                              <button
                                onClick={() =>
                                  setDeleteTarget(paymentsById.get(line.refId as string) ?? null)
                                }
                                className="no-print inline-flex items-center justify-center w-11 h-11 -my-3 ml-1 align-middle rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                aria-label={`Delete ${line.voucherNo} payment for ${paymentsById.get(line.refId)?.partyName ?? ""}`}
                                title="Delete this payment / receipt"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-gray-500 whitespace-nowrap">
                          {line.bookNo || "—"}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-gray-700 whitespace-nowrap">
                          {line.voucherNo}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-gray-900">
                          {line.qty === null ? "—" : qty3(line.qty)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-gray-700">
                          {line.rate === null ? "—" : rs2(line.rate)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-gray-900">
                          {line.debit ? rs2(line.debit) : "—"}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-gray-900">
                          {line.credit ? rs2(line.credit) : "—"}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-gray-900 whitespace-nowrap">
                          {rs2(Math.abs(line.balance))}{" "}
                          <span
                            className={
                              line.balanceType === "CR" ? "text-emerald-600" : "text-[#FF6600]"
                            }
                          >
                            {line.balanceType}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {(!result || result.lines.length === 0) && (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-sm text-gray-500">
                        No ledger lines in this period.
                      </td>
                    </tr>
                  )}
                </tbody>
                {result && result.lines.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-gray-900 bg-gray-50 font-black text-gray-900">
                      <td className="py-3 px-4" colSpan={4}>
                        Total
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        {result.totalQty ? qty3(result.totalQty) : "—"}
                      </td>
                      <td className="py-3 px-4" />
                      <td className="py-3 px-4 text-right font-mono">{rs2(result.totalDebit)}</td>
                      <td className="py-3 px-4 text-right font-mono">{rs2(result.totalCredit)}</td>
                      <td className="py-3 px-4 text-right font-mono whitespace-nowrap">
                        {rs2(Math.abs(result.closingBalance))}{" "}
                        <span
                          className={
                            result.closingType === "CR" ? "text-emerald-600" : "text-[#FF6600]"
                          }
                        >
                          {result.closingType}
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Ledger Summary strip */}
            <div className="border-t border-gray-200 px-5 py-4">
              <h3 className="text-[11px] font-black uppercase tracking-widest text-gray-500 mb-3">
                Ledger Summary
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {summaryCells.map((cell) => (
                  <div
                    key={cell.label}
                    className="bg-gray-50 rounded-xl px-3 py-2.5 border border-gray-100"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      {cell.label}
                    </p>
                    <p
                      className="text-sm font-black text-gray-900 font-mono mt-0.5 truncate"
                      title={cell.value}
                    >
                      {cell.value}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-gray-400 mt-3">
                Net Purchase = purchases less payments made in period · Net Sale = steam sale less
                receipts in period. Opening balance line (OV) is included in the period totals when
                it falls inside the selected range.
              </p>
            </div>

            {/* Items Summary */}
            {result && result.itemsSummary.length > 0 && (
              <div className="border-t border-gray-200 px-5 py-4">
                <h3 className="text-[11px] font-black uppercase tracking-widest text-gray-500 mb-3">
                  Items Summary
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs max-w-xl">
                    <thead>
                      <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500">
                        <th scope="col" className="py-2 px-3 font-bold">Item</th>
                        <th scope="col" className="py-2 px-3 font-bold text-right">
                          Qty{qtyUnitLabel ? ` (${qtyUnitLabel})` : ""}
                        </th>
                        <th scope="col" className="py-2 px-3 font-bold text-right">Amount (Rs.)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {result.itemsSummary.map((item) => (
                        <tr key={item.itemName}>
                          <td className="py-2 px-3 font-semibold text-gray-900">{item.itemName}</td>
                          <td className="py-2 px-3 text-right font-mono">{qty3(item.qty)}</td>
                          <td className="py-2 px-3 text-right font-mono">{rs2(item.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-gray-900 font-black text-gray-900">
                        <td className="py-2 px-3">Total</td>
                        <td className="py-2 px-3 text-right font-mono">
                          {qty3(result.itemsSummary.reduce((s, i) => s + i.qty, 0))}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          {rs2(result.itemsSummary.reduce((s, i) => s + i.amount, 0))}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}
          </div>

          <p className="no-print text-xs text-gray-500">
            Pending fuel / steam entries do not post to ledgers until approved in{" "}
            <Link href="/approvals" className="font-bold text-[#FF6600] hover:underline">
              Approvals
            </Link>
            . PV = purchase, SV = steam sale, CP = cheque payment, CR = cheque receipt, OV =
            opening.
          </p>
        </div>
      </div>

      {/* Money entry modal */}
      {moneyForm && (
        <Modal
          label={KIND_TITLES[moneyForm.kind]}
          onClose={() => setMoneyForm(null)}
          onSubmit={submitMoneyForm}
          backdropClassName="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3"
          panelClassName="w-full max-w-md bg-white rounded-2xl shadow-overlay max-h-[92vh] overflow-y-auto"
        >
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <div>
                <h3 className="text-base font-black text-gray-900">{KIND_TITLES[moneyForm.kind]}</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {moneyForm.kind === "vendor_payment"
                    ? `Paying ${selectedVendor?.name ?? ""} — posts debit to vendor ledger, credit to account.`
                    : moneyForm.kind === "client_receipt"
                      ? `Receiving from ${selectedSite?.name ?? ""} — posts credit to client ledger, debit to account.`
                      : "Posts to the selected bank / cash account ledger."}
                </p>
              </div>
              <button
                onClick={() => setMoneyForm(null)}
                className="w-11 h-11 -my-2 -mr-2 flex items-center justify-center text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-100"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3">
              {(moneyForm.kind === "other_in" || moneyForm.kind === "other_out") && (
                <div>
                  <label className={labelCls} htmlFor="money-party">
                    Name / Head *
                  </label>
                  <input
                    id="money-party"
                    value={moneyForm.partyName}
                    onChange={(e) => setMoneyForm({ ...moneyForm, partyName: e.target.value })}
                    placeholder="e.g. PROFIT, RETURNABLE, OWNER"
                    className={inputCls}
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls} htmlFor="money-date">
                    Date *
                  </label>
                  <input
                    id="money-date"
                    type="date"
                    value={moneyForm.date}
                    onChange={(e) => setMoneyForm({ ...moneyForm, date: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="money-amount">
                    Amount (Rs.) *
                  </label>
                  <input
                    id="money-amount"
                    aria-invalid={!!formError}
                    aria-describedby={formError ? "ledgers-form-error" : undefined}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={moneyForm.amount}
                    onChange={(e) => setMoneyForm({ ...moneyForm, amount: e.target.value })}
                    placeholder="0.00"
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls} htmlFor="money-account">
                  Account *
                </label>
                <select
                  id="money-account"
                  value={moneyForm.accountId}
                  onChange={(e) => setMoneyForm({ ...moneyForm, accountId: e.target.value })}
                  className={inputCls}
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.kind === "bank" ? `Bank · ${a.accountNo}` : "Cash"}) — Rs.{" "}
                      {rs0(DemoStore.accountBalance(a.id))}
                    </option>
                  ))}
                </select>
              </div>
              {accounts.find((a) => a.id === moneyForm.accountId)?.kind === "bank" && (
                <div>
                  <label className={labelCls} htmlFor="money-cheque">
                    Cheque No. *
                  </label>
                  <input
                    id="money-cheque"
                    value={moneyForm.chequeNo}
                    onChange={(e) => setMoneyForm({ ...moneyForm, chequeNo: e.target.value })}
                    placeholder="e.g. 19478051"
                    className={inputCls}
                  />
                </div>
              )}
              <div>
                <label className={labelCls} htmlFor="money-note">
                  Note
                </label>
                <input
                  id="money-note"
                  value={moneyForm.note}
                  onChange={(e) => setMoneyForm({ ...moneyForm, note: e.target.value })}
                  placeholder={moneyForm.kind === "client_receipt" ? "BILL" : "Optional note"}
                  className={inputCls}
                />
              </div>
              {formError && (
                <p id="ledgers-form-error" role="alert" className="px-3 py-2.5 text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl">
                  {formError}
                </p>
              )}
            </div>
            <div className="flex gap-2 px-5 py-4 border-t border-gray-100">
              <button
                onClick={() => setMoneyForm(null)}
                className="flex-1 min-h-[44px] text-sm font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={submitMoneyForm}
                className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] text-sm font-bold text-white bg-[#FF6600] hover:bg-[#E65C00] rounded-xl transition-colors"
              >
                <Plus className="w-4 h-4" /> Save Entry
              </button>
            </div>
        </Modal>
      )}

      {/* Delete payment / receipt confirmation */}
      {deleteTarget && (
        <Modal
          label="Delete payment"
          onClose={() => setDeleteTarget(null)}
          backdropClassName="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3"
          panelClassName="w-full max-w-md bg-white rounded-2xl shadow-overlay max-h-[92vh] overflow-y-auto"
        >
          <div className="px-5 py-4 border-b border-gray-100">
            <h3 className="text-base font-black text-gray-900">
              Delete {deleteTarget.voucherNo}?
            </h3>
            <p className="text-sm text-gray-600 mt-2">
              {deleteTarget.kind === "client_receipt" || deleteTarget.kind === "other_in"
                ? "Receipt"
                : "Payment"}{" "}
              of <span className="font-bold text-gray-900">Rs. {rs2(deleteTarget.amount)}</span>{" "}
              {deleteTarget.kind === "client_receipt" || deleteTarget.kind === "other_in"
                ? "from"
                : "to"}{" "}
              <span className="font-bold text-gray-900">{deleteTarget.partyName}</span> on{" "}
              {dmy(deleteTarget.date)}
              {deleteTarget.chequeNo ? (
                <>
                  {" "}
                  via cheque <span className="font-mono font-bold">{deleteTarget.chequeNo}</span>
                </>
              ) : (
                " in cash"
              )}
              .
            </p>
            <p className="text-sm text-gray-600 mt-2">
              The vendor/client ledger and the bank / cash ledger will both recalculate without this
              entry. This cannot be undone.
            </p>
          </div>
          <div className="flex gap-2 px-5 py-4">
            <button
              onClick={() => setDeleteTarget(null)}
              className="flex-1 min-h-[44px] text-sm font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                const removed = DemoStore.deletePayment(deleteTarget.id);
                setDeleteTarget(null);
                setNotice(
                  removed
                    ? `${removed.voucherNo} deleted — Rs. ${rs2(removed.amount)} (${removed.partyName}). Balances recalculated.`
                    : "That entry no longer exists — nothing was deleted."
                );
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] text-sm font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors"
            >
              <Trash2 className="w-4 h-4" /> Delete Entry
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function LedgersPage() {
  return (
    <Suspense fallback={null}>
      <LedgersPageInner />
    </Suspense>
  );
}
