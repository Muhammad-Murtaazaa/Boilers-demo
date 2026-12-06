"use client";

import { useEffect, useReducer, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Boxes,
  Building2,
  Camera,
  Check,
  Copy,
  Download,
  Factory,
  Gauge,
  HelpCircle,
  Printer,
  Receipt,
  Truck,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import {
  DemoStore,
  dispatchVerification,
  steamShiftShort,
  type DemoBoiler,
  type DemoExpense,
  type DemoFuelDispatch,
  type DemoInventoryItem,
  type DemoJournalEntry,
  type DemoPMSchedule,
  type DemoReportSnapshot,
  type DemoStaffSalary,
  type DemoSteamInvoice,
  type DemoSteamRecord,
  type DemoSupplier,
  type DemoVendorPayment,
  type DemoVoucher,
  type DemoWorkOrder,
  type DemoWorker,
} from "../../demo-store";
import DeleteButton from "../_components/DeleteButton";
import { BarChart, DonutChart, LineChart, type ChartDatum } from "./charts";

/* ------------------------------------------------------------------ */
/* Period filtering                                                    */
/* ------------------------------------------------------------------ */

type PeriodKey = "all" | "today" | "7d" | "30d";

const PERIODS: Array<{ key: PeriodKey; label: string }> = [
  { key: "all", label: "All time" },
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
];

interface DatedRecord {
  timestamp?: string;
  date?: string;
  dueDate?: string;
  reportedDate?: string;
}

/**
 * recordDate rule: parse `timestamp` if valid; else parse the first 10 chars
 * of `date` / `dueDate` / `reportedDate` when they look like YYYY-MM-DD;
 * else null.
 */
function recordDate(r: DatedRecord): Date | null {
  if (r.timestamp) {
    const t = new Date(r.timestamp);
    if (!Number.isNaN(t.getTime())) return t;
  }
  for (const raw of [r.date, r.dueDate, r.reportedDate]) {
    if (!raw) continue;
    const head = raw.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(head)) {
      const [y, m, d] = head.split("-").map((p) => parseInt(p, 10));
      const dt = new Date(y as number, (m as number) - 1, d as number);
      if (!Number.isNaN(dt.getTime())) return dt;
    }
  }
  return null;
}

function startOfDay(d: Date): Date {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
}

/**
 * Period-less record types (salaries, inventory, boilers) pass
 * `periodless = true` and are always included. Dated records whose date
 * cannot be parsed are excluded from every non-"all" period.
 */
function inPeriod(r: DatedRecord, period: PeriodKey, periodless = false): boolean {
  if (period === "all" || periodless) return true;
  const d = recordDate(r);
  if (!d) return false;
  const day = startOfDay(d).getTime();
  const today = startOfDay(new Date()).getTime();
  if (period === "today") return day === today;
  if (period === "7d") return day >= today - 6 * 86400000 && day <= today;
  return day >= today - 29 * 86400000 && day <= today;
}

/* ------------------------------------------------------------------ */
/* Formatting + aggregation helpers                                    */
/* ------------------------------------------------------------------ */

function fmtRs(n: number): string {
  return `Rs. ${Math.round(n).toLocaleString("en-PK")}`;
}

function fmtNum(n: number): string {
  return n.toLocaleString("en-PK", { maximumFractionDigits: 1 });
}

function fmtTons(n: number): string {
  return `${fmtNum(n)} t`;
}

function sumBy<T>(items: T[], val: (item: T) => number): number {
  return items.reduce((acc, item) => acc + val(item), 0);
}

function groupSum<T>(
  items: T[],
  key: (item: T) => string,
  val: (item: T) => number
): Array<{ label: string; value: number }> {
  const map = new Map<string, number>();
  for (const item of items) {
    const k = key(item);
    map.set(k, (map.get(k) ?? 0) + val(item));
  }
  return Array.from(map.entries())
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value);
}

function groupCount<T>(items: T[], key: (item: T) => string): Array<{ label: string; value: number }> {
  return groupSum(items, key, () => 1);
}

function bucketByDay<T>(
  items: T[],
  val: (item: T) => number,
  display: (n: number) => string
): ChartDatum[] {
  const map = new Map<string, { day: Date; value: number }>();
  for (const item of items) {
    const d = recordDate(item as DatedRecord);
    if (!d) continue;
    const day = startOfDay(d);
    const k = day.toISOString().slice(0, 10);
    const cur = map.get(k);
    if (cur) cur.value += val(item);
    else map.set(k, { day, value: val(item) });
  }
  return Array.from(map.values())
    .sort((a, b) => a.day.getTime() - b.day.getTime())
    .map(({ day, value }) => ({
      label: day.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
      value,
      display: display(value),
    }));
}

function uniq(values: string[]): string[] {
  return Array.from(new Set(values)).sort((a, b) => a.localeCompare(b));
}

function csvEscape(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/* ------------------------------------------------------------------ */
/* Report model                                                        */
/* ------------------------------------------------------------------ */

type ReportId =
  | "expenses"
  | "boilers"
  | "steam"
  | "maintenance"
  | "staff"
  | "inventory"
  | "financial"
  | "sites"
  | "vendors";

interface Kpi {
  label: string;
  value: string;
}

interface TableRow {
  key: string;
  cells: string[];
  deleteName?: string;
  onDelete?: () => void;
}

interface BuiltReport {
  title: string;
  summary: string;
  kpis: Kpi[];
  headers: string[];
  rows: TableRow[];
  hasDelete: boolean;
  charts: ReactNode;
}

const EMPTY_SUMMARY = "No records in this period yet.";

function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bg-white rounded-3xl border border-gray-200 card-shadow p-5 min-w-0">
      <h3 className="text-sm font-bold text-gray-900 font-[family-name:var(--font-display)] mb-4">{title}</h3>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function ReportsPage() {
  const [, force] = useReducer((x: number) => x + 1, 0);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<ReportId>("expenses");
  const [period, setPeriod] = useState<PeriodKey>("all");
  const [dim, setDim] = useState("All");
  const [dim2, setDim2] = useState("All");
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [expandedSnapshot, setExpandedSnapshot] = useState<string | null>(null);

  useEffect(() => {
    setReady(true);
    const unsub = DemoStore.subscribe(() => force());
    return () => unsub();
  }, []);

  if (!ready) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-900 font-[family-name:var(--font-display)]">
            Reports &amp; Insights
          </h1>
          <p className="text-sm text-gray-500 mt-1">Loading your reports…</p>
        </div>
      </div>
    );
  }

  /* Live data (real store contents after mount) */
  const boilers: DemoBoiler[] = DemoStore.getBoilers();
  const staff: DemoWorker[] = DemoStore.getStaff();
  const expenses: DemoExpense[] = DemoStore.getExpenses();
  const workOrders: DemoWorkOrder[] = DemoStore.getWorkOrders();
  const pmSchedules: DemoPMSchedule[] = DemoStore.getPMSchedules();
  const invoices: DemoSteamInvoice[] = DemoStore.getInvoices();
  const inventory: DemoInventoryItem[] = DemoStore.getInventory();
  const steamRecords: DemoSteamRecord[] = DemoStore.getSteamRecords();
  const vouchers: DemoVoucher[] = DemoStore.getVouchers();
  const salaries: DemoStaffSalary[] = DemoStore.getStaffSalaries();
  const journalEntries: DemoJournalEntry[] = DemoStore.getJournalEntries();
  const snapshots: DemoReportSnapshot[] = DemoStore.getReportSnapshots();
  const suppliers: DemoSupplier[] = DemoStore.getSuppliers();
  const vendorPayments: DemoVendorPayment[] = DemoStore.getVendorPayments();
  const dispatchesAll: DemoFuelDispatch[] = DemoStore.getFuelDispatches();

  /* Period-filtered sets (shared by the report builder) */
  const expP = expenses.filter((e) => inPeriod(e, period));
  const vouP = vouchers.filter((v) => inPeriod(v, period));
  const steamP = steamRecords.filter((s) => inPeriod(s, period));
  const woP = workOrders.filter((w) => inPeriod(w, period));
  const invP = invoices.filter((i) => inPeriod(i, period));
  const jeP = journalEntries.filter((j) => inPeriod(j, period));

  const periodLabel = PERIODS.find((p) => p.key === period)?.label ?? "All time";

  /* ---------------- Report cards (all-time live headlines) ---------------- */

  const totalExpensesAll = sumBy(expenses, (e) => e.amount);
  const byBoilerAll = groupSum(expenses, (e) => e.boilerModel, (e) => e.amount);
  const topBoilerAll = byBoilerAll[0];
  const totalSteamAll = sumBy(steamRecords, (s) => s.steamGeneratedTons);
  const openWoAll = workOrders.filter((w) => w.status !== "Completed").length;
  const overduePmAll = pmSchedules.filter((p) => p.status === "Overdue").length;
  const totalPayAll = sumBy(salaries, (s) => s.netPayable);
  const stockValueAll = sumBy(inventory, (i) => i.totalValue);
  const lowStockAll = inventory.filter((i) => i.status !== "Optimal").length;
  const invoicesInAll = sumBy(invoices, (i) => i.totalAmount);
  const moneyOutAll =
    totalExpensesAll +
    sumBy(vouchers.filter((v) => v.type !== "Salary Voucher"), (v) => v.amount) +
    totalPayAll;
  const siteTotalsAll = (() => {
    const map = new Map<string, number>();
    for (const e of expenses) map.set(e.siteName, (map.get(e.siteName) ?? 0) + e.amount);
    for (const v of vouchers) {
      if (v.type === "Salary Voucher") continue;
      map.set(v.siteName, (map.get(v.siteName) ?? 0) + v.amount);
    }
    for (const s of salaries) map.set(s.siteName, (map.get(s.siteName) ?? 0) + s.netPayable);
    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);
  })();
  const topSiteAll = siteTotalsAll[0];

  interface ReportCard {
    id: ReportId;
    icon: LucideIcon;
    tint: string;
    question: string;
    desc: string;
    headline: string;
    headlineSub: string;
  }

  const cards: ReportCard[] = [
    {
      id: "expenses",
      icon: Receipt,
      tint: "bg-emerald-50 text-emerald-600 border-emerald-100",
      question: "Where did the money go?",
      desc: "Every running expense, grouped by what it was spent on and where.",
      headline: fmtRs(totalExpensesAll),
      headlineSub: `${expenses.length} expenses logged`,
    },
    {
      id: "boilers",
      icon: Factory,
      tint: "bg-orange-50 text-[#FF6600] border-orange-100",
      question: "Which boiler costs the most?",
      desc: "Expense totals boiler by boiler, next to each boiler's daily running cost.",
      headline: topBoilerAll ? topBoilerAll.label : "—",
      headlineSub: topBoilerAll ? `${fmtRs(topBoilerAll.value)} in expenses` : "No expenses yet",
    },
    {
      id: "steam",
      icon: Gauge,
      tint: "bg-sky-50 text-sky-600 border-sky-100",
      question: "How much steam did we make?",
      desc: "Steam produced, fuel burned and pressure, shift by shift.",
      headline: fmtTons(totalSteamAll),
      headlineSub: `${steamRecords.length} steam records`,
    },
    {
      id: "maintenance",
      icon: Wrench,
      tint: "bg-red-50 text-red-600 border-red-100",
      question: "What needs fixing?",
      desc: `${overduePmAll} preventive-maintenance task${overduePmAll === 1 ? "" : "s"} overdue.`,
      headline: `${openWoAll} open`,
      headlineSub: "work orders not yet completed",
    },
    {
      id: "staff",
      icon: Users,
      tint: "bg-violet-50 text-violet-600 border-violet-100",
      question: "Who works where, and what do we pay?",
      desc: "The team by site, plus the full monthly pay list.",
      headline: `${staff.length} people`,
      headlineSub: `${fmtRs(totalPayAll)} monthly net pay`,
    },
    {
      id: "inventory",
      icon: Boxes,
      tint: "bg-amber-50 text-amber-600 border-amber-100",
      question: "What stock do we have?",
      desc: `${lowStockAll} item${lowStockAll === 1 ? "" : "s"} low or critical and may need reordering.`,
      headline: fmtRs(stockValueAll),
      headlineSub: `${inventory.length} items in stock`,
    },
    {
      id: "financial",
      icon: ArrowLeftRight,
      tint: "bg-teal-50 text-teal-600 border-teal-100",
      question: "Money in vs money out",
      desc: "Steam invoices coming in, against expenses, vouchers and staff salaries going out.",
      headline: `${fmtRs(invoicesInAll)} in`,
      headlineSub: `${fmtRs(moneyOutAll)} out`,
    },
    {
      id: "sites",
      icon: Building2,
      tint: "bg-indigo-50 text-indigo-600 border-indigo-100",
      question: "Cost per client site",
      desc: "Expenses, vouchers and staff salaries added up for every client site.",
      headline: topSiteAll ? topSiteAll.label : "—",
      headlineSub: topSiteAll ? `${fmtRs(topSiteAll.value)} total cost` : "No site costs yet",
    },
    {
      id: "vendors",
      icon: Truck,
      tint: "bg-cyan-50 text-cyan-600 border-cyan-100",
      question: "What do we owe our fuel vendors?",
      desc: "Every approved load bought from each vendor, the payments made, and the balance still owed.",
      headline: fmtRs(suppliers.reduce((s, sup) => s + DemoStore.getVendorOutstanding(sup.id), 0)),
      headlineSub: "still owed across all vendors",
    },
  ];

  /* ---------------- Dimension filter options per report ---------------- */

  const dimOptions: string[] = (() => {
    switch (selected) {
      case "expenses":
        return uniq(expenses.map((e) => e.category));
      case "boilers":
        return uniq(boilers.map((b) => b.siteName));
      case "steam":
        return uniq(steamRecords.map((s) => s.boilerModel));
      case "maintenance":
        return uniq(workOrders.map((w) => w.status));
      case "staff":
        return uniq(salaries.map((s) => s.siteName));
      case "inventory":
        return uniq(inventory.map((i) => i.status));
      case "financial":
        return ["Invoices", "Expenses", "Vouchers", "Salaries"];
      case "vendors":
        return uniq(suppliers.map((s) => s.name));
      default:
        return [];
    }
  })();

  const dimLabel: string = (() => {
    switch (selected) {
      case "expenses":
        return "Category";
      case "boilers":
        return "Site";
      case "steam":
        return "Boiler";
      case "maintenance":
        return "Status";
      case "staff":
        return "Site";
      case "inventory":
        return "Status";
      case "financial":
        return "Type";
      case "vendors":
        return "Vendor";
      default:
        return "";
    }
  })();

  const dim2Options: string[] = selected === "expenses" ? uniq(expenses.map((e) => e.siteName)) : [];

  /* ---------------- Report builder ---------------- */

  function buildReport(): BuiltReport {
    switch (selected) {
      case "expenses": {
        const f = expP.filter(
          (e) => (dim === "All" || e.category === dim) && (dim2 === "All" || e.siteName === dim2)
        );
        const total = sumBy(f, (e) => e.amount);
        const byCat = groupSum(f, (e) => e.category, (e) => e.amount);
        const bySite = groupSum(f, (e) => e.siteName, (e) => e.amount);
        const topCat = byCat[0];
        const topSite = bySite[0];
        return {
          title: "Where did the money go? — Expenses",
          summary:
            f.length === 0
              ? EMPTY_SUMMARY
              : `In this period you spent ${fmtRs(total)} on running expenses. The biggest part was ${
                  topCat ? topCat.label : "—"
                } (${topCat ? fmtRs(topCat.value) : "—"}). ${
                  topSite ? topSite.label : "—"
                } was the most expensive site.`,
          kpis: [
            { label: "Total spent", value: fmtRs(total) },
            { label: "Expenses logged", value: String(f.length) },
            { label: "Average expense", value: f.length ? fmtRs(total / f.length) : "—" },
            {
              label: topCat ? `Biggest category · ${topCat.label}` : "Biggest category",
              value: topCat ? fmtRs(topCat.value) : "—",
            },
          ],
          headers: ["Date", "Boiler", "Site", "Category", "Description", "Logged by", "Amount"],
          rows: f.map((e) => ({
            key: e.id,
            cells: [e.date, e.boilerModel, e.siteName, e.category, e.description, e.loggedBy, fmtRs(e.amount)],
            deleteName: `expense — "${e.description} (${e.category}) at ${e.siteName}, ${fmtRs(e.amount)}"`,
            onDelete: () => DemoStore.deleteExpense(e.id),
          })),
          hasDelete: true,
          charts: (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ChartCard title="Spending by category">
                <BarChart
                  data={byCat.map((d) => ({ ...d, display: fmtRs(d.value) }))}
                  hint="The longest bar is where most of the money went."
                />
              </ChartCard>
              <ChartCard title="Share of spending by category">
                <DonutChart
                  data={byCat.map((d) => ({ ...d, display: fmtRs(d.value) }))}
                  centreLabel={fmtRs(total)}
                  hint="Each slice is one category's share of the total in the middle."
                />
              </ChartCard>
              <div className="lg:col-span-2">
                <ChartCard title="Spending by day">
                  <LineChart
                    data={bucketByDay(f, (e) => e.amount, fmtRs)}
                    hint="Each dot is one day's total spending — look for spikes."
                  />
                </ChartCard>
              </div>
              <div className="lg:col-span-2">
                <ChartCard title="Category totals — expense head by head">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-gray-200 text-gray-500 uppercase tracking-wider text-[10px]">
                          <th className="py-2 pr-3">Expense head (category)</th>
                          <th className="py-2 px-3 text-right">Records</th>
                          <th className="py-2 px-3 text-right">Total</th>
                          <th className="py-2 pl-3 text-right">Share</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {byCat.map((c) => {
                          const count = f.filter((e) => e.category === c.label).length;
                          return (
                            <tr key={c.label}>
                              <td className="py-2 pr-3 font-semibold text-gray-800">{c.label}</td>
                              <td className="py-2 px-3 text-right text-gray-600">{count}</td>
                              <td className="py-2 px-3 text-right font-bold text-gray-900">{fmtRs(c.value)}</td>
                              <td className="py-2 pl-3 text-right text-gray-600">
                                {total > 0 ? `${((c.value / total) * 100).toFixed(1)}%` : "—"}
                              </td>
                            </tr>
                          );
                        })}
                        <tr className="font-black text-gray-900">
                          <td className="py-2 pr-3">All heads</td>
                          <td className="py-2 px-3 text-right">{f.length}</td>
                          <td className="py-2 px-3 text-right">{fmtRs(total)}</td>
                          <td className="py-2 pl-3 text-right">100%</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </ChartCard>
              </div>
            </div>
          ),
        };
      }

      case "boilers": {
        const fExp = expP.filter((e) => dim === "All" || e.siteName === dim);
        const boilerRows = boilers
          .filter((b) => dim === "All" || b.siteName === dim)
          .map((b) => {
            const list = fExp.filter((e) => e.boilerId === b.id);
            return { boiler: b, total: sumBy(list, (e) => e.amount), count: list.length };
          })
          .sort((a, b) => b.total - a.total);
        const total = sumBy(boilerRows, (r) => r.total);
        const top = boilerRows[0];
        const dailyTotal = sumBy(boilerRows, (r) => r.boiler.dailyRunningCost);
        return {
          title: "Which boiler costs the most? — Boilers",
          summary:
            boilerRows.length === 0
              ? EMPTY_SUMMARY
              : `${top ? top.boiler.model : "—"} at ${top ? top.boiler.siteName : "—"} cost the most in expenses this period (${top ? fmtRs(top.total) : "—"}). Across ${boilerRows.length} boilers you spent ${fmtRs(total)}, and their combined daily running cost is ${fmtRs(dailyTotal)}.`,
          kpis: [
            { label: "Total boiler expenses", value: fmtRs(total) },
            { label: "Most expensive boiler", value: top ? top.boiler.model : "—" },
            { label: "Boilers listed", value: String(boilerRows.length) },
            { label: "Combined daily running cost", value: fmtRs(dailyTotal) },
          ],
          headers: ["Code", "Boiler", "Client", "Site", "Status", "Daily running cost", "Expenses (period)", "Expense records"],
          rows: boilerRows.map(({ boiler: b, total: t, count }) => ({
            key: b.id,
            cells: [b.code, b.model, b.clientName, b.siteName, b.statusLabel, fmtRs(b.dailyRunningCost), fmtRs(t), String(count)],
          })),
          hasDelete: false,
          charts: (
            <div className="grid grid-cols-1 gap-4">
              <ChartCard title="Expenses by boiler">
                <BarChart
                  data={boilerRows.map((r) => ({
                    label: r.boiler.model,
                    value: r.total,
                    display: fmtRs(r.total),
                  }))}
                  hint="The longest bar is the boiler that cost the most in this period."
                />
              </ChartCard>
            </div>
          ),
        };
      }

      case "steam": {
        const f = steamP.filter((s) => dim === "All" || s.boilerModel === dim);
        const totalTons = sumBy(f, (s) => s.steamGeneratedTons);
        const fuelTons = sumBy(f, (s) => s.fuelConsumedTons);
        const avgPressure = f.length ? sumBy(f, (s) => s.steamPressureBar) / f.length : 0;
        const byBoiler = groupSum(f, (s) => s.boilerModel, (s) => s.steamGeneratedTons);
        const byShift = groupSum(f, (s) => steamShiftShort(s.shift), (s) => s.steamGeneratedTons);
        return {
          title: "How much steam did we make? — Steam production",
          summary:
            f.length === 0
              ? EMPTY_SUMMARY
              : `In this period the boilers made ${fmtTons(totalTons)} of steam from ${fmtTons(fuelTons)} of fuel across ${f.length} records. Average steam pressure was ${fmtNum(avgPressure)} bar.`,
          kpis: [
            { label: "Steam made", value: fmtTons(totalTons) },
            { label: "Fuel used", value: fmtTons(fuelTons) },
            { label: "Steam records", value: String(f.length) },
            { label: "Average pressure", value: f.length ? `${fmtNum(avgPressure)} bar` : "—" },
          ],
          headers: ["Record", "Date", "Shift", "Boiler", "Site", "Steam (t)", "Fuel (t)", "Pressure (bar)", "Supervisor"],
          rows: f.map((s) => ({
            key: s.id,
            cells: [
              s.recordNumber,
              s.date,
              s.shift,
              s.boilerModel,
              s.siteName,
              fmtNum(s.steamGeneratedTons),
              fmtNum(s.fuelConsumedTons),
              fmtNum(s.steamPressureBar),
              s.supervisorName,
            ],
            deleteName: `steam record — "${s.recordNumber} at ${s.siteName}, ${fmtTons(s.steamGeneratedTons)}"`,
            onDelete: () => DemoStore.deleteSteamRecord(s.id),
          })),
          hasDelete: true,
          charts: (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ChartCard title="Steam made by day">
                <LineChart
                  data={bucketByDay(f, (s) => s.steamGeneratedTons, fmtTons)}
                  hint="Each dot is one day's total steam — a flat line means steady production."
                />
              </ChartCard>
              <ChartCard title="Steam by boiler">
                <BarChart
                  data={byBoiler.map((d) => ({ ...d, display: fmtTons(d.value) }))}
                  hint="The longest bar is the boiler that produced the most steam."
                />
              </ChartCard>
              <div className="lg:col-span-2">
                <ChartCard title="Steam by shift">
                  <BarChart
                    data={byShift.map((d) => ({ ...d, display: fmtTons(d.value) }))}
                    hint="Steam made on the Morning, Evening and Night shifts — compare which shift produces the most."
                  />
                </ChartCard>
              </div>
            </div>
          ),
        };
      }

      case "maintenance": {
        const f = woP.filter((w) => dim === "All" || w.status === dim);
        const open = f.filter((w) => w.status === "Open").length;
        const inProg = f.filter((w) => w.status === "In Progress").length;
        const estCost = sumBy(f, (w) => w.estimatedCost);
        const downtime = sumBy(f, (w) => w.downtimeHours);
        const byStatus = groupCount(f, (w) => w.status);
        return {
          title: "What needs fixing? — Maintenance",
          summary:
            f.length === 0 && overduePmAll === 0
              ? EMPTY_SUMMARY
              : `There are ${open} open and ${inProg} in-progress work orders in this list, with an estimated repair cost of ${fmtRs(estCost)} and ${fmtNum(downtime)} hours of downtime. ${overduePmAll} preventive-maintenance task${overduePmAll === 1 ? " is" : "s are"} overdue.`,
          kpis: [
            { label: "Open work orders", value: String(open) },
            { label: "In progress", value: String(inProg) },
            { label: "Overdue PM tasks", value: String(overduePmAll) },
            { label: "Estimated repair cost", value: fmtRs(estCost) },
          ],
          headers: ["Code", "Job", "Boiler", "Site", "Category", "Priority", "Status", "Technician", "Reported", "Target date", "Downtime (h)", "Est. cost"],
          rows: f.map((w) => ({
            key: w.id,
            cells: [
              w.code,
              w.title,
              w.boilerModel,
              w.siteName,
              w.category,
              w.priority,
              w.status,
              w.assignedTech,
              w.reportedDate,
              w.targetCompletionDate,
              fmtNum(w.downtimeHours),
              fmtRs(w.estimatedCost),
            ],
            deleteName: `work order — "${w.code}: ${w.title} at ${w.siteName}"`,
            onDelete: () => DemoStore.deleteWorkOrder(w.id),
          })),
          hasDelete: true,
          charts: (
            <div className="grid grid-cols-1 gap-4">
              <ChartCard title="Work orders by status">
                <DonutChart
                  data={byStatus.map((d) => ({ ...d, display: `${d.value} orders` }))}
                  centreLabel={`${f.length} orders`}
                  hint="Each slice is how many work orders sit in that status."
                />
              </ChartCard>
            </div>
          ),
        };
      }

      case "staff": {
        const salF = salaries.filter((s) => dim === "All" || s.siteName === dim);
        const workersF = staff.filter((w) => dim === "All" || w.assignedSite === dim);
        const net = sumBy(salF, (s) => s.netPayable);
        const overtime = sumBy(salF, (s) => s.overtimeBonus);
        const deductions = sumBy(salF, (s) => s.deductions);
        const payBySite = groupSum(salF, (s) => s.siteName, (s) => s.netPayable);
        return {
          title: "Who works where, and what do we pay? — Staff & pay",
          summary:
            salF.length === 0
              ? EMPTY_SUMMARY
              : `You have ${workersF.length} people on the team${dim === "All" ? "" : ` at ${dim}`}. Monthly pay for the ${salF.length} people in the pay list comes to ${fmtRs(net)} net, including ${fmtRs(overtime)} of overtime and bonuses, after ${fmtRs(deductions)} of deductions. Salaries have no single date, so they are included in every period.`,
          kpis: [
            { label: "Team members", value: String(workersF.length) },
            { label: "Monthly net pay", value: fmtRs(net) },
            { label: "Overtime & bonuses", value: fmtRs(overtime) },
            { label: "Deductions", value: fmtRs(deductions) },
          ],
          headers: ["Name", "Role", "Site", "Boiler", "Month", "Base pay", "Overtime", "Deductions", "Net payable", "Status"],
          rows: salF.map((s) => ({
            key: s.id,
            cells: [
              s.workerName,
              s.role,
              s.siteName,
              s.boilerModel,
              s.month,
              fmtRs(s.baseAmount),
              fmtRs(s.overtimeBonus),
              fmtRs(s.deductions),
              fmtRs(s.netPayable),
              s.status,
            ],
          })),
          hasDelete: false,
          charts: (
            <div className="grid grid-cols-1 gap-4">
              <ChartCard title="Net pay by site">
                <BarChart
                  data={payBySite.map((d) => ({ ...d, display: fmtRs(d.value) }))}
                  hint="The longest bar is the site with the biggest monthly pay bill."
                />
              </ChartCard>
            </div>
          ),
        };
      }

      case "inventory": {
        const f = inventory.filter((i) => dim === "All" || i.status === dim);
        const value = sumBy(f, (i) => i.totalValue);
        const units = sumBy(f, (i) => i.quantity);
        const low = f.filter((i) => i.status !== "Optimal").length;
        const byCat = groupSum(f, (i) => i.category, (i) => i.totalValue);
        return {
          title: "What stock do we have? — Inventory",
          summary:
            f.length === 0
              ? EMPTY_SUMMARY
              : `The store holds ${f.length} items worth ${fmtRs(value)} in total. ${low} item${low === 1 ? " is" : "s are"} low or critical and may need reordering soon. Stock is a right-now picture, so it is included in every period.`,
          kpis: [
            { label: "Total stock value", value: fmtRs(value) },
            { label: "Items listed", value: String(f.length) },
            { label: "Low / critical items", value: String(low) },
            { label: "Total units on hand", value: fmtNum(units) },
          ],
          headers: ["SKU", "Item", "Category", "Location", "Qty on hand", "Reorder level", "Unit cost", "Total value", "Status"],
          rows: f.map((i) => ({
            key: i.id,
            cells: [
              i.sku,
              i.name,
              i.category,
              i.location,
              `${fmtNum(i.quantity)} ${i.unit}`,
              `${fmtNum(i.reorderLevel)} ${i.unit}`,
              fmtRs(i.unitCost),
              fmtRs(i.totalValue),
              i.status,
            ],
            deleteName: `inventory item — "${i.name} (${i.sku})"`,
            onDelete: () => DemoStore.deleteInventoryItem(i.id),
          })),
          hasDelete: true,
          charts: (
            <div className="grid grid-cols-1 gap-4">
              <ChartCard title="Stock value by category">
                <BarChart
                  data={byCat.map((d) => ({ ...d, display: fmtRs(d.value) }))}
                  hint="The longest bar is the category holding the most money in stock."
                />
              </ChartCard>
            </div>
          ),
        };
      }

      case "financial": {
        const invTotal = sumBy(invP, (i) => i.totalAmount);
        const expTotal = sumBy(expP, (e) => e.amount);
        // Salary Vouchers are excluded here because salaries themselves are
        // counted below — counting both would double-count payroll.
        const vouTotal = sumBy(vouP.filter((v) => v.type !== "Salary Voucher"), (v) => v.amount);
        // Salaries are monthly records with no day date, so they are counted
        // in the All-periods view only.
        const salTotal = period === "all" ? sumBy(salaries, (s) => s.netPayable) : 0;
        const outTotal = expTotal + vouTotal + salTotal;
        const overdueInv = sumBy(
          invP.filter((i) => i.status === "Overdue"),
          (i) => i.totalAmount
        );
        const allRows: TableRow[] = [
          ...(dim === "All" || dim === "Invoices"
            ? invP.map((i) => ({
                key: `inv-${i.id}`,
                cells: [i.dueDate, "Invoice (in)", `${i.invoiceNumber} — ${i.clientName}`, i.siteName, fmtRs(i.totalAmount), "—", i.status],
              }))
            : []),
          ...(dim === "All" || dim === "Expenses"
            ? expP.map((e) => ({
                key: `exp-${e.id}`,
                cells: [e.date, "Expense (out)", `${e.description} (${e.category})`, e.siteName, "—", fmtRs(e.amount), "Logged"],
                deleteName: `expense — "${e.description} (${e.category}) at ${e.siteName}, ${fmtRs(e.amount)}"`,
                onDelete: () => DemoStore.deleteExpense(e.id),
              }))
            : []),
          ...(dim === "All" || dim === "Vouchers"
            ? vouP
                .filter((v) => v.type !== "Salary Voucher")
                .map((v) => ({
                  key: `vou-${v.id}`,
                  cells: [v.date, "Voucher (out)", `${v.voucherNumber} — ${v.payee}`, v.siteName, "—", fmtRs(v.amount), v.status],
                  deleteName: `voucher — "${v.voucherNumber}, ${fmtRs(v.amount)}"`,
                  onDelete: () => DemoStore.deleteVoucher(v.id),
                }))
            : []),
          ...(period === "all" && (dim === "All" || dim === "Salaries")
            ? salaries.map((s) => ({
                key: `sal-${s.id}`,
                cells: [s.month, "Salary (out)", `${s.workerName} — ${s.role}`, s.siteName, "—", fmtRs(s.netPayable), s.status],
              }))
            : []),
        ];
        return {
          title: "Money in vs money out — Financial",
          summary:
            invP.length === 0 && expP.length === 0 && vouP.length === 0
              ? EMPTY_SUMMARY
              : `Money in was ${fmtRs(invTotal)} from steam invoices. Money out was ${fmtRs(outTotal)} — ${fmtRs(expTotal)} of expenses, ${fmtRs(vouTotal)} of vouchers and ${fmtRs(salTotal)} of staff salaries (salary vouchers are not counted again — they are the payment record of a salary). That leaves ${fmtRs(invTotal - outTotal)} ${invTotal - outTotal >= 0 ? "coming in over going out" : "more going out than coming in"} for this period.`,
          kpis: [
            { label: "Money in (invoices)", value: fmtRs(invTotal) },
            { label: "Money out (expenses + vouchers + salaries)", value: fmtRs(outTotal) },
            { label: "Net", value: fmtRs(invTotal - outTotal) },
            { label: "Overdue invoices", value: fmtRs(overdueInv) },
          ],
          headers: ["Date", "Type", "Detail", "Site", "Money in", "Money out", "Status"],
          rows: allRows,
          hasDelete: true,
          charts: (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ChartCard title="Money in vs money out">
                <BarChart
                  data={[
                    { label: "Invoices (in)", value: invTotal, display: fmtRs(invTotal) },
                    { label: "Expenses (out)", value: expTotal, display: fmtRs(expTotal) },
                    { label: "Vouchers (out)", value: vouTotal, display: fmtRs(vouTotal) },
                    { label: "Salaries (out)", value: salTotal, display: fmtRs(salTotal) },
                  ]}
                  hint="Compare the first bar with the other bars added together."
                />
              </ChartCard>
              <ChartCard title="Journal debits by day">
                <LineChart
                  data={bucketByDay(jeP, (j) => j.debitAmount, fmtRs)}
                  hint="Each dot is one day's total journal debit postings."
                />
              </ChartCard>
            </div>
          ),
        };
      }

      case "vendors": {
        // Vendor report: approved loads bought + payments made, per vendor
        // or all vendors. Pending/rejected field entries never appear —
        // they are not purchases until the office approves them.
        const vendorSet = suppliers.filter((s) => dim === "All" || s.name === dim);
        const vendorIds = new Set(vendorSet.map((s) => s.id));
        const loads = dispatchesAll.filter(
          (d) =>
            dispatchVerification(d) === "approved" &&
            vendorIds.has(d.vendorId) &&
            inPeriod({ date: d.deliveryDate || d.dispatchDate }, period)
        );
        const pays = vendorPayments.filter(
          (p) => vendorIds.has(p.supplierId) && inPeriod({ date: p.date, timestamp: p.timestamp }, period)
        );
        const purchased = sumBy(loads, (d) => d.totalCostPkr);
        const paid = sumBy(pays, (p) => p.amount);
        const outstanding = vendorSet.reduce((s, sup) => s + DemoStore.getVendorOutstanding(sup.id), 0);
        type VRow = { date: string; cells: string[] };
        const loadRows: VRow[] = loads.map((d) => ({
          date: d.deliveryDate || d.dispatchDate,
          cells: [
            d.deliveryDate || d.dispatchDate,
            "Load",
            d.dispatchNo,
            d.vendorName,
            `${d.vehicleNo} · ${d.fuelType}`,
            fmtNum(d.dispatchedTons),
            fmtRs(d.ratePerTon),
            fmtRs(d.totalCostPkr),
          ],
        }));
        const payRows: VRow[] = pays.map((p) => ({
          date: p.date,
          cells: [
            p.date,
            "Payment",
            p.paymentNo,
            p.supplierName,
            p.method === "bank" ? `Cheque ${p.chequeNo ?? ""} · A/C ${p.bankAccountCode ?? ""}` : "Cash",
            "—",
            "—",
            `− ${fmtRs(p.amount)}`,
          ],
        }));
        const merged = [...loadRows, ...payRows].sort((a, b) => a.date.localeCompare(b.date));
        const byVendor = groupSum(loads, (d) => d.vendorName, (d) => d.totalCostPkr);
        return {
          title: "What do we owe our fuel vendors? — Vendors",
          summary:
            loads.length === 0 && pays.length === 0
              ? EMPTY_SUMMARY
              : `In this period you bought ${fmtRs(purchased)} of fuel across ${loads.length} approved load${loads.length === 1 ? "" : "s"} and paid out ${fmtRs(paid)}. Across ${dim === "All" ? "all vendors" : dim}, ${fmtRs(outstanding)} is still owed.`,
          kpis: [
            { label: "Total purchased", value: fmtRs(purchased) },
            { label: "Total paid", value: fmtRs(paid) },
            { label: "Outstanding balance", value: fmtRs(outstanding) },
            { label: "Loads", value: String(loads.length) },
          ],
          headers: ["Date", "Type", "Ref", "Vendor", "Vehicle / Item / Cheque", "Tons", "Rate / t", "Amount"],
          rows: merged.map((r, i) => ({ key: `v-${i}`, cells: r.cells })),
          hasDelete: false,
          charts: (
            <div className="grid grid-cols-1 gap-4">
              <ChartCard title="Purchases by vendor">
                <BarChart
                  data={byVendor.map((d) => ({ ...d, display: fmtRs(d.value) }))}
                  hint="Approved loads only — the longest bar is the vendor you buy the most fuel from."
                />
              </ChartCard>
            </div>
          ),
        };
      }

      case "sites": {
        const map = new Map<string, { exp: number; vou: number; sal: number; count: number }>();
        // Every fleet site is listed, even with no cost records yet — a site
        // added via Add Site shows here at Rs. 0 until records are logged.
        for (const b of boilers) {
          if (!map.has(b.siteName)) map.set(b.siteName, { exp: 0, vou: 0, sal: 0, count: 0 });
        }
        for (const e of expP) {
          const cur = map.get(e.siteName) ?? { exp: 0, vou: 0, sal: 0, count: 0 };
          cur.exp += e.amount;
          cur.count += 1;
          map.set(e.siteName, cur);
        }
        for (const v of vouP) {
          if (v.type === "Salary Voucher") continue;
          const cur = map.get(v.siteName) ?? { exp: 0, vou: 0, sal: 0, count: 0 };
          cur.vou += v.amount;
          cur.count += 1;
          map.set(v.siteName, cur);
        }
        if (period === "all") {
          for (const s of salaries) {
            const cur = map.get(s.siteName) ?? { exp: 0, vou: 0, sal: 0, count: 0 };
            cur.sal += s.netPayable;
            cur.count += 1;
            map.set(s.siteName, cur);
          }
        }
        const siteRows = Array.from(map.entries())
          .map(([site, v]) => ({ site, ...v, total: v.exp + v.vou + v.sal }))
          .sort((a, b) => b.total - a.total);
        const grand = sumBy(siteRows, (r) => r.total);
        const top = siteRows[0];
        return {
          title: "Cost per client site — Sites",
          summary:
            siteRows.length === 0
              ? EMPTY_SUMMARY
              : `${top ? top.site : "—"} is the most expensive site in this period at ${top ? fmtRs(top.total) : "—"} (expenses, vouchers and salaries). All ${siteRows.length} sites together cost ${fmtRs(grand)}.`,
          kpis: [
            { label: "Most expensive site", value: top ? top.site : "—" },
            { label: "Its total cost", value: top ? fmtRs(top.total) : "—" },
            { label: "Sites covered", value: String(siteRows.length) },
            { label: "All-sites total", value: fmtRs(grand) },
          ],
          headers: ["Site", "Expenses", "Vouchers", "Salaries", "Total cost", "Records"],
          rows: siteRows.map((r) => ({
            key: r.site,
            cells: [r.site, fmtRs(r.exp), fmtRs(r.vou), fmtRs(r.sal), fmtRs(r.total), String(r.count)],
          })),
          hasDelete: false,
          charts: (
            <div className="grid grid-cols-1 gap-4">
              <ChartCard title="Total cost by site (expenses + vouchers + salaries)">
                <BarChart
                  data={siteRows.map((r) => ({ label: r.site, value: r.total, display: fmtRs(r.total) }))}
                  hint="The longest bar is the site that cost the most overall."
                />
              </ChartCard>
            </div>
          ),
        };
      }
    }
  }

  const report = buildReport();

  /* ---------------- Actions ---------------- */

  function selectReport(id: ReportId) {
    setSelected(id);
    setDim("All");
    setDim2("All");
    setCopied(false);
    setSaved(false);
    window.setTimeout(() => {
      document.getElementById("report-view")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }

  function downloadCsv() {
    const lines = [
      report.headers.map(csvEscape).join(","),
      ...report.rows.map((r) => r.cells.map(csvEscape).join(",")),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `stoker-${selected}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function copySummary() {
    const kpiLines = report.kpis.map((k) => `${k.label}: ${k.value}`).join("\n");
    void navigator.clipboard
      .writeText(`${report.title}\nPeriod: ${periodLabel}\n\n${report.summary}\n\n${kpiLines}`)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => undefined);
  }

  function saveSnapshot() {
    DemoStore.addReportSnapshot({
      reportId: selected,
      title: report.title,
      period: periodLabel,
      takenBy: DemoStore.getActiveUser().name,
      summary: report.summary,
      kpis: report.kpis.map((k) => ({ label: k.label, value: k.value })),
      rows: report.rows.slice(0, 200).map((r) => {
        const rec: Record<string, string> = {};
        report.headers.forEach((h, idx) => {
          rec[h] = r.cells[idx] ?? "";
        });
        return rec;
      }),
    });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  }

  /* ---------------- Render ---------------- */

  return (
    <div className="space-y-6 min-w-0">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-900 font-[family-name:var(--font-display)]">
          Reports &amp; Insights
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          Simple answers to everyday questions about your boilers, money, steam, team and stock — all worked out live from your records.
        </p>
      </div>

      {/* New to reports? strip */}
      <div className="no-print bg-orange-50 border border-orange-200 rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-10 h-10 rounded-2xl bg-white border border-orange-200 flex items-center justify-center text-[#FF6600] shrink-0">
            <HelpCircle className="w-5 h-5" />
          </span>
          <p className="text-sm text-orange-900 leading-relaxed">
            <span className="font-bold">New to reports?</span> Pick a question below and the page does the maths for you.
            Every number comes straight from your expenses, steam logs, work orders and invoices — change the period to see a different slice of time.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("stoker:open-help"))}
          className="no-print min-h-[44px] shrink-0 px-4 rounded-full text-sm font-bold text-white bg-[#FF6600] hover:bg-[#E65C00] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
        >
          Open Help / Getting Started
        </button>
      </div>

      {/* Report cards home */}
      <div className="no-print grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          const isActive = selected === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => selectReport(card.id)}
              aria-pressed={isActive}
              className={`text-left bg-white rounded-3xl border p-5 card-shadow transition-all hover:border-[#FF6600] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] min-w-0 ${
                isActive ? "border-[#FF6600] ring-1 ring-[#FF6600]" : "border-gray-200"
              }`}
            >
              <span className={`w-11 h-11 rounded-2xl border flex items-center justify-center ${card.tint}`}>
                <Icon className="w-5 h-5" />
              </span>
              <span className="block mt-3 font-bold text-gray-900 font-[family-name:var(--font-display)] leading-snug">
                {card.question}
              </span>
              <span className="block mt-1 text-xs text-gray-500 leading-relaxed">{card.desc}</span>
              <span className="block mt-3 text-xl font-extrabold text-gray-900 leading-tight break-words">
                {card.headline}
              </span>
              <span className="block text-xs text-gray-500">{card.headlineSub}</span>
              <span className="mt-3 inline-flex items-center min-h-[44px] text-sm font-bold text-[#FF6600]">
                Open report →
              </span>
            </button>
          );
        })}
      </div>

      {/* Report view */}
      <section id="report-view" className="print-area space-y-4 scroll-mt-4">
        <div className="flex flex-col gap-3">
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-gray-900 font-[family-name:var(--font-display)]">
            {report.title}
          </h2>

          {/* Filters */}
          <div className="no-print flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Period">
              {PERIODS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setPeriod(p.key)}
                  aria-pressed={period === p.key}
                  className={`min-h-[44px] px-4 rounded-full text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] ${
                    period === p.key
                      ? "bg-[#181B20] text-white"
                      : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {dimOptions.length > 0 && (
              <label className="flex items-center gap-2 text-sm font-semibold text-gray-600">
                {dimLabel}:
                <select
                  value={dim}
                  onChange={(e) => setDim(e.target.value)}
                  className="min-h-[44px] px-3 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-800 focus:outline-none focus:border-[#FF6600]"
                >
                  <option value="All">All</option>
                  {dimOptions.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {dim2Options.length > 0 && (
              <label className="flex items-center gap-2 text-sm font-semibold text-gray-600">
                Site:
                <select
                  value={dim2}
                  onChange={(e) => setDim2(e.target.value)}
                  className="min-h-[44px] px-3 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-800 focus:outline-none focus:border-[#FF6600]"
                >
                  <option value="All">All</option>
                  {dim2Options.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>

        {/* Summary */}
        <div className="bg-white rounded-3xl border border-gray-200 card-shadow p-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
            In plain words · {periodLabel}
          </div>
          <p className="mt-1.5 text-sm sm:text-base text-gray-800 leading-relaxed">{report.summary}</p>
        </div>

        {/* KPI tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {report.kpis.map((k) => (
            <div key={k.label} className="bg-white rounded-3xl border border-gray-200 card-shadow p-5 min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400 break-words">{k.label}</div>
              <div className="mt-1 text-xl sm:text-2xl font-extrabold text-gray-900 leading-tight break-words">{k.value}</div>
            </div>
          ))}
        </div>

        {/* Charts */}
        {report.charts}

        {/* Action bar */}
        <div className="no-print flex flex-wrap gap-2">
          <button
            type="button"
            onClick={downloadCsv}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-full text-sm font-bold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            <Download className="w-4 h-4 text-[#FF6600]" /> Download CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-full text-sm font-bold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            <Printer className="w-4 h-4 text-[#FF6600]" /> Print / Save PDF
          </button>
          <button
            type="button"
            onClick={copySummary}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-full text-sm font-bold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-[#FF6600]" />}
            {copied ? "Copied ✓" : "Copy summary"}
          </button>
          <button
            type="button"
            onClick={saveSnapshot}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-full text-sm font-bold text-white bg-[#FF6600] hover:bg-[#E65C00] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            {saved ? <Check className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            {saved ? "Saved ✓" : "Save snapshot"}
          </button>
        </div>

        {/* Detail table */}
        <div className="bg-white rounded-3xl border border-gray-200 card-shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="bg-[#FAFBFD] border-b border-gray-200 text-gray-500 font-bold uppercase text-[10px] tracking-wider">
                <tr>
                  {report.headers.map((h) => (
                    <th key={h} className="py-3 px-4 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                  {report.hasDelete && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {report.rows.map((r) => (
                  <tr key={r.key} className="hover:bg-gray-50/80 transition-colors">
                    {r.cells.map((c, idx) => (
                      <td
                        key={idx}
                        className={`py-3 px-4 ${idx === 0 ? "font-semibold text-gray-900" : "text-gray-700"}`}
                      >
                        {c}
                      </td>
                    ))}
                    {report.hasDelete && (
                      <td className="py-3 px-4 text-right">
                        {r.onDelete && r.deleteName ? (
                          <DeleteButton recordName={r.deleteName} onDelete={r.onDelete} iconOnly />
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
                {report.rows.length === 0 && (
                  <tr>
                    <td
                      colSpan={report.headers.length + (report.hasDelete ? 1 : 0)}
                      className="py-8 px-4 text-center text-sm text-gray-400"
                    >
                      No records in this period yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Snapshots */}
      <section id="snapshots" className="space-y-4">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-gray-900 font-[family-name:var(--font-display)]">
            Saved snapshots
          </h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Frozen copies of a report, saved with the numbers as they were at that moment.
          </p>
        </div>

        {snapshots.length === 0 ? (
          <div className="bg-white rounded-3xl border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500">
            No snapshots yet — open a report and tap Save snapshot.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {snapshots.map((snap) => {
              const snapHeaders = snap.rows.length > 0 ? Object.keys(snap.rows[0] as Record<string, string>) : [];
              const isOpen = expandedSnapshot === snap.id;
              return (
                <div key={snap.id} className="bg-white rounded-3xl border border-gray-200 card-shadow p-5 min-w-0">
                  <div className="font-bold text-gray-900 font-[family-name:var(--font-display)] leading-snug">
                    {snap.title}
                  </div>
                  <div className="text-xs text-gray-500 mt-1">
                    Saved by {snap.takenBy} •{" "}
                    {new Date(snap.takenAt).toLocaleString("en-PK", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}{" "}
                    • Period: {snap.period}
                  </div>
                  <p className="text-sm text-gray-700 leading-relaxed mt-2">{snap.summary}</p>
                  {snap.kpis.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {snap.kpis.map((k) => (
                        <span
                          key={`${k.label}-${k.value}`}
                          className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 text-[11px] font-semibold"
                        >
                          {k.label}: <span className="font-bold text-gray-900">{k.value}</span>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="no-print flex flex-wrap items-center gap-2 mt-4">
                    <button
                      type="button"
                      onClick={() => setExpandedSnapshot(isOpen ? null : snap.id)}
                      aria-expanded={isOpen}
                      className="min-h-[44px] px-4 rounded-full text-sm font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 border border-gray-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
                    >
                      {isOpen ? "Hide" : "View"}
                    </button>
                    <DeleteButton
                      recordName={`report snapshot — "${snap.title}"`}
                      onDelete={() => DemoStore.deleteReportSnapshot(snap.id)}
                    />
                  </div>

                  {isOpen && (
                    <div className="mt-4 space-y-3">
                      <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-semibold text-amber-800">
                        Snapshot — saved numbers, not live data
                      </div>
                      {snap.rows.length === 0 ? (
                        <p className="text-sm text-gray-400">This snapshot has no table rows.</p>
                      ) : (
                        <div className="overflow-x-auto rounded-2xl border border-gray-200">
                          <table className="w-full min-w-[560px] text-left text-xs">
                            <thead className="bg-[#FAFBFD] border-b border-gray-200 text-gray-500 font-bold uppercase text-[10px] tracking-wider">
                              <tr>
                                {snapHeaders.map((h) => (
                                  <th key={h} className="py-2.5 px-3 whitespace-nowrap">
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {snap.rows.map((row, ri) => (
                                <tr key={ri}>
                                  {snapHeaders.map((h) => (
                                    <td key={h} className="py-2.5 px-3 text-gray-700">
                                      {row[h] ?? ""}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
