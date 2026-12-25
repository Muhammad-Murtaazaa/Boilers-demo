"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ClipboardCheck,
  Truck,
  Gauge,
  Store,
  Building2,
  Landmark,
  Wallet,
  Warehouse,
  Receipt,
  ArrowRight,
  Plus,
  BookOpen,
  BarChart3,
  Smartphone,
  X,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { DemoStore } from "../../demo-store";
import { canAccessPage, canSeeMoneyDetails } from "../_components/role-access";

// ---- formatting helpers (duplicated per module by design) ----
const fmtRs = (n: number) =>
  `Rs. ${n.toLocaleString("en-US", {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
const fmtNum = (n: number, dp = 2) =>
  n.toLocaleString("en-US", { maximumFractionDigits: dp });
const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
};
const ageDays = (iso: string) => {
  const start = new Date(`${iso}T00:00:00`).getTime();
  if (!Number.isFinite(start)) return 0;
  return Math.max(0, Math.floor((Date.now() - start) / 86400000));
};

function StatusPill({ status }: { status: "pending" | "approved" | "rejected" }) {
  const styles = {
    pending: "bg-amber-50 text-amber-700 border-amber-300",
    approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
    rejected: "bg-red-50 text-red-700 border-red-200",
  } as const;
  const labels = { pending: "Pending", approved: "Approved", rejected: "Rejected" } as const;
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold border ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}

// `page` is the console page the action belongs to; actions are hidden
// when the active role may not open that page (role-access matrix).
// The three "add" actions deep-link with ?add=1 (same contract as
// /boilers?add=1): the target page must auto-open its add form on load
// and strip the param so a refresh does not reopen it.
const QUICK_ACTIONS = [
  { href: "/approvals", page: "/approvals", label: "Approve entries", desc: "Add rates to pending fuel, steam & expenses", icon: ClipboardCheck, classes: "bg-amber-50 text-amber-600 border-amber-200" },
  { href: "/deliveries?add=1", page: "/deliveries", label: "Add fuel entry", desc: "Record a vehicle load from the office", icon: Plus, classes: "bg-orange-50 text-[#FF6600] border-orange-200" },
  { href: "/ledgers?add=1", page: "/ledgers", label: "Record payment / receipt", desc: "Cheque to a vendor, receipt from a client", icon: BookOpen, classes: "bg-emerald-50 text-emerald-600 border-emerald-200" },
  { href: "/expenses?add=1", page: "/expenses", label: "Add expense", desc: "Diesel, food, purchase and other site costs", icon: Receipt, classes: "bg-sky-50 text-sky-600 border-sky-200" },
  { href: "/steam", page: "/steam", label: "Steam log", desc: "Steam by factory and shift", icon: Gauge, classes: "bg-violet-50 text-violet-600 border-violet-200" },
  { href: "/warehouse", page: "/warehouse", label: "Warehouse stock", desc: "Fuel on hand at each factory", icon: Warehouse, classes: "bg-teal-50 text-teal-600 border-teal-200" },
  { href: "/reports", page: "/reports", label: "Reports", desc: "Raw items, vendor, factory & expense reports", icon: BarChart3, classes: "bg-rose-50 text-rose-600 border-rose-200" },
  // Field App is outside the console matrix: every role may open it
  // (foreman works there; office roles preview it), so page = dashboard.
  { href: "/f/home", page: "/dashboard", label: "Field App", desc: "See what the foreman sees on his phone", icon: Smartphone, classes: "bg-gray-100 text-gray-600 border-gray-200" },
];

export default function DashboardPage() {
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);
  const [showWelcome, setShowWelcome] = useState(false);

  useEffect(() => {
    setReady(true);
    const check = () => {
      try {
        setShowWelcome(localStorage.getItem("stoker-welcome-dismissed") !== "1");
      } catch {
        setShowWelcome(false);
      }
    };
    check();
    window.addEventListener("stoker:show-welcome", check);
    const unsub = DemoStore.subscribe(() => setTick((t) => t + 1));
    return () => {
      window.removeEventListener("stoker:show-welcome", check);
      unsub();
    };
  }, []);

  const dismissWelcome = () => {
    try {
      localStorage.setItem("stoker-welcome-dismissed", "1");
    } catch {
      // ignore
    }
    setShowWelcome(false);
  };

  const data = useMemo(() => {
    if (!ready) return null;
    void tick; // recompute on every store change
    const now = new Date();
    const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const monthLabel = now.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

    const sites = DemoStore.getSites();
    const vendors = DemoStore.getVendors();
    const fuelItems = DemoStore.getFuelItems();
    const fuelEntries = DemoStore.getFuelEntries();
    const steamEntries = DemoStore.getSteamEntries();
    const expenses = DemoStore.getExpenses();
    const accounts = DemoStore.getAccounts();

    const siteName = new Map(sites.map((s) => [s.id, s.name]));
    const vendorName = new Map(vendors.map((v) => [v.id, v.name]));
    const itemName = new Map(fuelItems.map((f) => [f.id, f.name]));

    const pendingFuel = DemoStore.pendingFuelEntries();
    const pendingSteam = DemoStore.pendingSteamEntries();
    const pendingExpenses = DemoStore.pendingExpenses();
    const pendingDates = [
      ...pendingFuel.map((e) => e.date),
      ...pendingSteam.map((e) => e.date),
      ...pendingExpenses.map((e) => e.date),
    ].sort();
    const oldestPending = pendingDates[0] ?? null;

    const fuelThisMonth = fuelEntries.filter(
      (e) => e.status === "approved" && e.date.startsWith(monthKey)
    );
    const steamThisMonth = steamEntries.filter(
      (e) => e.status === "approved" && e.date.startsWith(monthKey)
    );
    const expensesThisMonth = expenses.filter(
      (e) => e.status === "approved" && e.date.startsWith(monthKey)
    );

    const vendorBalances = vendors.map((v) => DemoStore.vendorBalance(v.id));
    const clientBalances = sites.map((s) => DemoStore.clientBalance(s.id));
    // Gross owed vs advances, never netted (D-18): a negative vendor
    // balance is an advance we paid, a negative client balance is an
    // advance the client paid us — neither reduces what others are owed.
    const gross = (balances: number[]) => ({
      owed: balances.filter((n) => n > 0).reduce((s, n) => s + n, 0),
      owedCount: balances.filter((n) => n > 0).length,
      advance: balances.filter((n) => n < 0).reduce((s, n) => s - n, 0),
      advanceCount: balances.filter((n) => n < 0).length,
    });
    const vendorGross = gross(vendorBalances);
    const clientGross = gross(clientBalances);

    const activeUser = DemoStore.getActiveUser();
    const mySiteId = activeUser?.siteId ?? null;
    const atMySite = <T extends { siteId: string }>(rows: T[]) =>
      mySiteId ? rows.filter((r) => r.siteId === mySiteId) : [];

    const accountBalances = accounts.map((a) => ({
      account: a,
      balance: DemoStore.accountBalance(a.id),
    }));

    const warehouse = DemoStore.warehouseSummary();
    // Stock on hand is the sum of positive lines only; negative lines
    // (dispatched more than received) are shown separately as a shortfall
    // instead of silently netting against other factories' stock (D-18).
    const warehouseTotal = warehouse
      .filter((w) => w.balance > 0)
      .reduce((sum, w) => sum + w.balance, 0);
    const warehouseShort = warehouse
      .filter((w) => w.balance < 0)
      .reduce((sum, w) => sum - w.balance, 0);
    const warehouseBySite = sites
      .map((s) => {
        const lines = warehouse.filter((w) => w.siteId === s.id);
        return {
          site: s,
          balance: lines.filter((w) => w.balance > 0).reduce((sum, w) => sum + w.balance, 0),
          short: lines.filter((w) => w.balance < 0).reduce((sum, w) => sum - w.balance, 0),
        };
      })
      .sort((a, b) => b.balance - a.balance);

    const recentFuel = [...fuelEntries]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 8);

    return {
      monthLabel,
      siteName,
      vendorName,
      itemName,
      pendingTotal: DemoStore.pendingCount(),
      pendingFuel: pendingFuel.length,
      pendingSteam: pendingSteam.length,
      pendingExpenses: pendingExpenses.length,
      oldestPending,
      fuelMonds: fuelThisMonth.reduce((s, e) => s + e.qtyMonds, 0),
      fuelValue: fuelThisMonth.reduce((s, e) => s + (e.amount ?? 0), 0),
      fuelLoads: fuelThisMonth.length,
      steamTons: steamThisMonth.reduce((s, e) => s + e.tons, 0),
      steamValue: steamThisMonth.reduce((s, e) => s + (e.amount ?? 0), 0),
      vendorPayable: vendorGross.owed,
      vendorsOwed: vendorGross.owedCount,
      vendorAdvance: vendorGross.advance,
      vendorAdvanceCount: vendorGross.advanceCount,
      clientReceivable: clientGross.owed,
      clientsOwing: clientGross.owedCount,
      clientAdvance: clientGross.advance,
      clientAdvanceCount: clientGross.advanceCount,
      accountBalances,
      warehouseTotal,
      warehouseShort,
      warehouseBySite,
      role: activeUser?.role ?? null,
      mySiteName: mySiteId ? (siteName.get(mySiteId) ?? null) : null,
      myPendingFuel: atMySite(pendingFuel).length,
      myPendingSteam: atMySite(pendingSteam).length,
      myPendingExpenses: atMySite(pendingExpenses).length,
      expensesTotal: expensesThisMonth.reduce((s, e) => s + e.amount, 0),
      expensesCount: expensesThisMonth.length,
      recentFuel,
    };
  }, [ready, tick]);

  if (!data) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-8 w-56 bg-gray-200 rounded-xl animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="h-28 bg-white border border-gray-200 rounded-3xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const bank = data.accountBalances.find((a) => a.account.kind === "bank");
  const cash = data.accountBalances.find((a) => a.account.kind === "cash");
  const otherAccounts = data.accountBalances.filter(
    (a) => a.account.id !== bank?.account.id && a.account.id !== cash?.account.id
  );

  const role = data.role;
  const isForeman = role === "Foreman";
  const canApprove = canAccessPage(role, "/approvals");
  const kpisAll = [
    {
      label: "Pending approvals",
      value: String(data.pendingTotal),
      sub:
        data.pendingTotal === 0
          ? "All clear — nothing waiting"
          : `${data.pendingFuel} fuel · ${data.pendingSteam} steam · ${data.pendingExpenses} expenses` +
            (data.oldestPending
              ? ` · oldest ${ageDays(data.oldestPending)}d (${fmtDate(data.oldestPending)})`
              : ""),
      icon: ClipboardCheck,
      classes: "bg-amber-50 text-amber-600 border-amber-200",
      href: "/approvals",
      highlight: data.pendingTotal > 0,
    },
    {
      label: `Fuel received — ${data.monthLabel}`,
      value: `${fmtNum(data.fuelMonds, 1)} Monds`,
      sub: `${fmtRs(data.fuelValue)} · ${data.fuelLoads} approved loads`,
      icon: Truck,
      classes: "bg-orange-50 text-[#FF6600] border-orange-200",
      href: "/deliveries",
      highlight: false,
    },
    {
      label: `Steam sold — ${data.monthLabel}`,
      value: `${fmtNum(data.steamTons, 1)} tons`,
      sub: fmtRs(data.steamValue),
      icon: Gauge,
      classes: "bg-violet-50 text-violet-600 border-violet-200",
      href: "/steam",
      highlight: false,
    },
    {
      label: "Vendor payable",
      value: fmtRs(data.vendorPayable),
      sub:
        `Owed to ${data.vendorsOwed} vendor${data.vendorsOwed === 1 ? "" : "s"}` +
        (data.vendorAdvance > 0
          ? ` · ${fmtRs(data.vendorAdvance)} advance with ${data.vendorAdvanceCount} vendor${data.vendorAdvanceCount === 1 ? "" : "s"}`
          : ""),
      icon: Store,
      classes: "bg-rose-50 text-rose-600 border-rose-200",
      href: "/ledgers",
      highlight: false,
    },
    {
      label: "Factory receivable (steam)",
      value: fmtRs(data.clientReceivable),
      sub:
        `Owed by ${data.clientsOwing} factor${data.clientsOwing === 1 ? "y" : "ies"}` +
        (data.clientAdvance > 0
          ? ` · ${fmtRs(data.clientAdvance)} advance from ${data.clientAdvanceCount} factor${data.clientAdvanceCount === 1 ? "y" : "ies"}`
          : ""),
      icon: Building2,
      classes: "bg-emerald-50 text-emerald-600 border-emerald-200",
      href: "/ledgers",
      highlight: false,
    },
    {
      label: bank ? bank.account.name : "Bank balance",
      value: bank ? fmtRs(bank.balance) : "—",
      sub: bank?.account.accountNo ? `A/C ${bank.account.accountNo}` : "Bank account",
      icon: Landmark,
      classes: "bg-sky-50 text-sky-600 border-sky-200",
      href: "/ledgers",
      highlight: false,
    },
    {
      label: cash ? cash.account.name : "Cash balance",
      value: cash ? fmtRs(cash.balance) : "—",
      sub:
        otherAccounts.length > 0
          ? otherAccounts.map((a) => `${a.account.name}: ${fmtRs(a.balance)}`).join(" · ")
          : "Cash in hand",
      icon: Wallet,
      classes: "bg-teal-50 text-teal-600 border-teal-200",
      href: "/ledgers",
      highlight: false,
    },
    {
      label: "Warehouse stock",
      value: `${fmtNum(data.warehouseTotal, 1)} Monds`,
      sub:
        `Across ${data.warehouseBySite.filter((w) => w.balance > 0).length} factories` +
        (data.warehouseShort > 0
          ? ` · ${fmtNum(data.warehouseShort, 1)} Monds short (stock out over stock)`
          : ""),
      icon: Warehouse,
      classes: "bg-indigo-50 text-indigo-600 border-indigo-200",
      href: "/warehouse",
      highlight: false,
    },
    {
      label: `Expenses — ${data.monthLabel}`,
      value: fmtRs(data.expensesTotal),
      sub: `${data.expensesCount} approved expenses`,
      icon: Receipt,
      classes: "bg-gray-100 text-gray-600 border-gray-200",
      href: "/expenses",
      highlight: false,
    },
  ];
  // Money cards (payable/receivable/bank/cash) link to /ledgers, so the
  // matrix hides them for Foreman + Plant Manager automatically.
  const kpis = kpisAll.filter((kpi) => canAccessPage(role, kpi.href));
  const quickActions = QUICK_ACTIONS.filter((a) => canAccessPage(role, a.page));
  const myPendingTotal = data.myPendingFuel + data.myPendingSteam + data.myPendingExpenses;

  return (
    <div className="space-y-6">
      {/* Welcome banner (Help can bring it back) */}
      {showWelcome && (
        <div className="relative bg-[#181B20] text-white rounded-3xl p-5 sm:p-6 overflow-hidden">
          <div className="absolute -right-10 -top-10 w-44 h-44 rounded-full bg-[#FF6600]/20" aria-hidden="true" />
          <button
            onClick={dismissWelcome}
            aria-label="Dismiss welcome banner"
            className="absolute top-3 right-3 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
          <h2 className="relative text-lg sm:text-xl font-extrabold tracking-tight font-[family-name:var(--font-display)]">
            Welcome to Stoker Boilers
          </h2>
          <p className="relative text-sm text-gray-300 mt-1 max-w-2xl leading-relaxed">
            {isForeman
              ? "Your work is in the Field App — enter fuel loads, steam and expenses for your factory there, and the office adds the rate and approves them."
              : "The foreman enters fuel loads, steam and expenses from the Field App. You add the rate and approve them here — vendor and client ledgers, warehouse stock and reports then update on their own."}
          </p>
          <div className="relative flex flex-wrap gap-2 mt-4">
            {canApprove ? (
            <Link
              href="/approvals"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-[#FF6600] hover:bg-[#e55c00] text-white text-sm font-bold transition-colors"
            >
              <ClipboardCheck className="w-4 h-4" />
              Go to Approvals
              {data.pendingTotal > 0 && (
                <span className="min-w-[20px] h-5 px-1 rounded-full bg-white text-[#FF6600] text-[11px] font-black flex items-center justify-center">
                  {data.pendingTotal}
                </span>
              )}
            </Link>
            ) : (
            <Link
              href="/f/home"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-[#FF6600] hover:bg-[#e55c00] text-white text-sm font-bold transition-colors"
            >
              <Smartphone className="w-4 h-4" />
              Open Field App
            </Link>
            )}
            <button
              onClick={() => window.dispatchEvent(new Event("stoker:open-help"))}
              className="inline-flex items-center min-h-[44px] px-4 rounded-full bg-white/10 hover:bg-white/20 text-white text-sm font-bold transition-colors"
            >
              How it works
            </button>
          </div>
        </div>
      )}

      {/* Pending alert tile — Admin/Accounts only; foreman gets his own
          site summary + Field App push instead (stream C defect 4). */}
      {isForeman ? (
        <div className="bg-[#181B20] text-white rounded-3xl p-5 sm:p-6">
          <h2 className="text-lg font-extrabold tracking-tight font-[family-name:var(--font-display)]">
            {data.mySiteName ? `Your factory: ${data.mySiteName}` : "Your factory"}
          </h2>
          <p className="text-sm text-gray-300 mt-1">
            {myPendingTotal === 0
              ? "Nothing from your factory is waiting for office approval."
              : `${myPendingTotal} ${myPendingTotal === 1 ? "entry" : "entries"} from your factory ${myPendingTotal === 1 ? "is" : "are"} waiting for office approval — ${data.myPendingFuel} fuel · ${data.myPendingSteam} steam · ${data.myPendingExpenses} expenses.`}
          </p>
          <Link
            href="/f/home"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-5 mt-4 rounded-full bg-[#FF6600] hover:bg-[#e55c00] text-white text-sm font-bold transition-colors"
          >
            <Smartphone className="w-4 h-4" /> Open Field App
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : !canApprove ? null : data.pendingTotal > 0 ? (
        <Link
          href="/approvals"
          className="flex items-center gap-4 bg-amber-50 border border-amber-300 rounded-3xl p-4 sm:p-5 hover:bg-amber-100/70 transition-colors group"
        >
          <span className="w-12 h-12 rounded-2xl bg-amber-400 text-amber-950 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block font-extrabold text-amber-900">
              {data.pendingTotal} {data.pendingTotal === 1 ? "entry is" : "entries are"} waiting
              for approval
            </span>
            <span className="block text-sm text-amber-800 mt-0.5">
              {data.pendingFuel} fuel · {data.pendingSteam} steam · {data.pendingExpenses}{" "}
              expenses
              {data.oldestPending &&
                ` — the oldest has waited ${ageDays(data.oldestPending)} day${ageDays(data.oldestPending) === 1 ? "" : "s"} (since ${fmtDate(data.oldestPending)})`}
              . Nothing counts in the ledgers until you approve it.
            </span>
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 font-bold text-amber-900 shrink-0">
            Review now
            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </span>
        </Link>
      ) : (
        <div className="flex items-center gap-4 bg-emerald-50 border border-emerald-200 rounded-3xl p-4 sm:p-5">
          <span className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </span>
          <div>
            <div className="font-extrabold text-emerald-900">All caught up</div>
            <div className="text-sm text-emerald-800 mt-0.5">
              No fuel, steam or expense entries are waiting for approval.
            </div>
          </div>
        </div>
      )}

      {/* KPI grid */}
      {kpis.length > 0 && (
      <section aria-label="Key numbers">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {kpis.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <Link
                key={kpi.label}
                href={kpi.href}
                className={`bg-white border rounded-3xl p-5 hover:shadow-md transition-shadow ${
                  kpi.highlight ? "border-amber-300 ring-1 ring-amber-200" : "border-gray-200"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                    {kpi.label}
                  </div>
                  <span className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${kpi.classes}`}>
                    <Icon className="w-[18px] h-[18px]" />
                  </span>
                </div>
                <div className="text-2xl font-extrabold tracking-tight font-[family-name:var(--font-display)] mt-1 tabular-nums">
                  {kpi.value}
                </div>
                <div className="text-xs text-gray-500 mt-1">{kpi.sub}</div>
              </Link>
            );
          })}
        </div>
      </section>
      )}

      {/* Quick actions */}
      <section aria-label="Quick actions">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-gray-500">
            Quick actions
          </h2>
          {canAccessPage(role, "/boilers") && (
          <Link
            href="/boilers?add=1"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-full bg-[#FF6600] hover:bg-[#e55c00] text-white text-sm font-bold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" /> Add Boiler
          </Link>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.href + action.label}
                href={action.href}
                className="flex items-center gap-3 bg-white border border-gray-200 rounded-2xl p-4 min-h-[44px] hover:border-orange-300 hover:shadow-sm transition-all group"
              >
                <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${action.classes}`}>
                  <Icon className="w-5 h-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-gray-900 truncate">{action.label}</span>
                  <span className="block text-[11px] text-gray-500 leading-snug">{action.desc}</span>
                </span>
                <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-[#FF6600] ml-auto shrink-0 transition-colors" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* Recent fuel + warehouse by factory (not for foreman: amounts and
          other factories' stock are office data) */}
      {!isForeman && (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className={`${canAccessPage(role, "/warehouse") ? "lg:col-span-2" : "lg:col-span-3"} bg-white border border-gray-200 rounded-3xl overflow-hidden`}>
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <h2 className="font-extrabold tracking-tight font-[family-name:var(--font-display)]">
              Recent fuel entries
            </h2>
            <Link href="/deliveries" className="text-sm font-bold text-[#FF6600] hover:underline inline-flex items-center gap-1 min-h-[44px]">
              All deliveries <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead>
                <tr className="bg-gray-50 text-left text-[11px] uppercase tracking-wider text-gray-400">
                  <th className="px-5 py-3 font-bold">Date</th>
                  <th className="px-3 py-3 font-bold">Vehicle</th>
                  <th className="px-3 py-3 font-bold">Vendor → Factory</th>
                  <th className="px-3 py-3 font-bold">Item</th>
                  <th className="px-3 py-3 font-bold text-right">Monds</th>
                  {canSeeMoneyDetails(role) && (
                    <th className="px-3 py-3 font-bold text-right">Amount</th>
                  )}
                  <th className="px-5 py-3 font-bold">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.recentFuel.map((e, i) => (
                  <tr key={e.id} className={i % 2 === 1 ? "bg-gray-50/60" : ""}>
                    <td className="px-5 py-3 whitespace-nowrap tabular-nums">{fmtDate(e.date)}</td>
                    <td className="px-3 py-3 font-bold whitespace-nowrap">{e.vehicleNo}</td>
                    <td className="px-3 py-3">
                      <span className="font-semibold">{data.vendorName.get(e.vendorId) ?? "—"}</span>
                      <span className="text-gray-400"> → </span>
                      <span>{data.siteName.get(e.siteId) ?? "—"}</span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">{data.itemName.get(e.fuelItemId) ?? "—"}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{fmtNum(e.qtyMonds)}</td>
                    {canSeeMoneyDetails(role) && (
                      <td className="px-3 py-3 text-right tabular-nums font-semibold">
                        {e.amount != null ? fmtRs(e.amount) : "—"}
                      </td>
                    )}
                    <td className="px-5 py-3">
                      <StatusPill status={e.status} />
                    </td>
                  </tr>
                ))}
                {data.recentFuel.length === 0 && (
                  <tr>
                    <td colSpan={canSeeMoneyDetails(role) ? 7 : 6} className="px-5 py-8 text-center text-gray-500">
                      No fuel entries yet. The foreman&apos;s first load will appear here.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {canAccessPage(role, "/warehouse") && (
        <section className="bg-white border border-gray-200 rounded-3xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <h2 className="font-extrabold tracking-tight font-[family-name:var(--font-display)]">
              Stock by factory
            </h2>
            <Link href="/warehouse" className="text-sm font-bold text-[#FF6600] hover:underline inline-flex items-center gap-1 min-h-[44px]">
              Warehouse <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <ul className="divide-y divide-gray-100">
            {data.warehouseBySite.map(({ site, balance, short }) => (
              <li key={site.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">{site.name}</div>
                  <div className="text-[11px] text-gray-500 truncate">{site.city}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-extrabold tabular-nums text-gray-900">
                    {fmtNum(balance, 1)} Monds
                  </div>
                  {short > 0 && (
                    <div className="text-[11px] font-bold text-red-500 tabular-nums">
                      {fmtNum(short, 1)} Monds short
                    </div>
                  )}
                </div>
              </li>
            ))}
            {data.warehouseBySite.length === 0 && (
              <li className="px-5 py-8 text-center text-sm text-gray-500">No factories yet.</li>
            )}
          </ul>
          <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between text-sm">
            <span className="font-bold text-gray-500">Total stock</span>
            <span className="font-extrabold tabular-nums">
              {fmtNum(data.warehouseTotal, 1)} Monds
              {data.warehouseShort > 0 && (
                <span className="text-red-500"> · {fmtNum(data.warehouseShort, 1)} short</span>
              )}
            </span>
          </div>
        </section>
        )}
      </div>
      )}
    </div>
  );
}
