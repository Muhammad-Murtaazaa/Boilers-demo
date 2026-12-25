"use client";

/**
 * Reports — client-model rework (2026-12-19), module D.
 *
 * Eight reports over the approved DemoStore data, all sharing one date-range
 * toolbar (presets + from/to), print/PDF, CSV, KPI tiles and a plain summary
 * sentence. Every figure is derived live from the store getters:
 *   fuel    = getFuelEntries()  (approved only)
 *   steam   = getSteamEntries() (approved only)
 *   expense = getExpenses()     (approved only)
 *   money   = getPayments()
 *   stock   = getWarehouseMovements()
 * Balances are opening brought-forward (opening balance + postings before the
 * range) plus the in-range movement, so each report foots for any range and
 * matches the vendor/client ledgers exactly on "All". Pending entries never
 * enter a total; they are shown as a separate count note.
 */
import { Fragment, useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Boxes,
  ChevronDown,
  ChevronRight,
  Download,
  Factory,
  Gauge,
  Info,
  LayoutGrid,
  Printer,
  Receipt,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  DemoStore,
  type ExpenseCategory,
  type SteamEntry,
} from "../../demo-store";
import {
  EMPTY,
  EXPENSE_CATEGORIES,
  ORPHAN_SITE_ID,
  ORPHAN_SITE_LABEL,
  ORPHAN_VENDOR_ID,
  ORPHAN_VENDOR_LABEL,
  PRESETS,
  avgRate,
  balanceText,
  dateKey,
  downloadCsv,
  expenseData,
  factoryData,
  fmtDate,
  fmtDateShort,
  fmtMonds,
  fmtNum,
  fmtPct,
  fmtRs,
  fmtTons,
  fuelAmount,
  headlinesData,
  inRange,
  isMoneyIn,
  isoOf,
  matrixData,
  paymentData,
  periodPhrase,
  presetRange,
  rangeLabel,
  rawData,
  steamAmount,
  steamData,
  sumBy,
  vendorData,
  warehouseData,
  type CsvCell,
  type PresetKey,
  type ReportContext,
} from "./report-utils";

/* ------------------------------------------------------------------ */
/* Shared UI pieces                                                    */
/* ------------------------------------------------------------------ */

const PALETTE = ["#FF6600", "#0EA5E9", "#10B981", "#F59E0B", "#8B5CF6", "#EC4899", "#14B8A6", "#64748B"];

interface ChartDatum {
  label: string;
  value: number;
  display: string;
}

function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bg-white rounded-3xl border border-gray-200 card-shadow p-5 min-w-0">
      <h3 className="text-sm font-bold text-gray-900 font-[family-name:var(--font-display)] mb-4">{title}</h3>
      {children}
    </div>
  );
}

function BarChart({ data, hint }: { data: ChartDatum[]; hint?: string }) {
  const max = data.reduce((m, d) => Math.max(m, d.value), 0);
  return (
    <div>
      {data.length === 0 || max <= 0 ? (
        <p className="text-sm text-gray-400 py-6 text-center">No data in this period yet.</p>
      ) : (
        <div className="space-y-3">
          {data.map((d, i) => (
            <div key={`${d.label}-${i}`} title={`${d.label}: ${d.display}`}>
              <div className="flex items-baseline justify-between gap-3 mb-1">
                <span className="text-xs font-semibold text-gray-700 truncate">{d.label}</span>
                <span className="text-xs font-bold text-gray-900 whitespace-nowrap tabular-nums">{d.display}</span>
              </div>
              <div className="h-3.5 rounded-full bg-gray-100 overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(2, (d.value / max) * 100)}%`,
                    backgroundColor: PALETTE[i % PALETTE.length],
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
      {hint && <p className="text-[11px] text-gray-400 mt-3">How to read this: {hint}</p>}
    </div>
  );
}

function DonutChart({ data, centreLabel, hint }: { data: ChartDatum[]; centreLabel: string; hint?: string }) {
  const total = sumBy(data, (d) => d.value);
  const size = 180;
  const stroke = 26;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let acc = 0;
  const segments = data
    .filter((d) => d.value > 0)
    .map((d, i) => {
      const frac = total > 0 ? d.value / total : 0;
      const seg = { datum: d, frac, start: acc, color: PALETTE[i % PALETTE.length] as string };
      acc += frac;
      return seg;
    });
  return (
    <div>
      {total <= 0 ? (
        <p className="text-sm text-gray-400 py-6 text-center">No data in this period yet.</p>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-5">
          <div className="relative shrink-0" style={{ width: size, height: size }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Donut chart">
              <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#F1F2F5" strokeWidth={stroke} />
              {segments.map((s, i) => {
                const len = Math.max(0, s.frac * c - (segments.length > 1 ? 2 : 0));
                return (
                  <circle
                    key={`${s.datum.label}-${i}`}
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={stroke}
                    strokeDasharray={`${len} ${c - len}`}
                    strokeDashoffset={-s.start * c}
                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                  >
                    <title>{`${s.datum.label}: ${s.datum.display} (${Math.round(s.frac * 100)}%)`}</title>
                  </circle>
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Total</span>
              <span className="text-base font-extrabold text-gray-900 leading-tight">{centreLabel}</span>
            </div>
          </div>
          <ul className="space-y-1.5 w-full min-w-0">
            {segments.map((s, i) => (
              <li key={`${s.datum.label}-legend-${i}`} className="flex items-center gap-2 text-xs">
                <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: s.color }} />
                <span className="font-medium text-gray-700 truncate">{s.datum.label}</span>
                <span className="ml-auto font-bold text-gray-900 whitespace-nowrap tabular-nums">{s.datum.display}</span>
                <span className="text-gray-400 whitespace-nowrap">({Math.round(s.frac * 100)}%)</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {hint && <p className="text-[11px] text-gray-400 mt-3">How to read this: {hint}</p>}
    </div>
  );
}

function LineChart({ data, hint }: { data: ChartDatum[]; hint?: string }) {
  const width = 640;
  const height = 210;
  const padL = 8;
  const padR = 8;
  const padT = 14;
  const padB = 26;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const max = data.reduce((m, d) => Math.max(m, d.value), 0);
  const points = data.map((d, i) => {
    const x = data.length <= 1 ? padL + innerW / 2 : padL + (i / (data.length - 1)) * innerW;
    const y = max > 0 ? padT + innerH - (d.value / max) * innerH : padT + innerH;
    return { d, x, y };
  });
  const labelEvery = Math.max(1, Math.ceil(data.length / 6));
  return (
    <div>
      {data.length === 0 || max <= 0 ? (
        <p className="text-sm text-gray-400 py-6 text-center">No dated records in this period yet.</p>
      ) : (
        <div className="overflow-x-auto print:overflow-visible">
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[420px]" role="img" aria-label="Line chart">
            {[0.25, 0.5, 0.75, 1].map((f) => (
              <line
                key={f}
                x1={padL}
                x2={width - padR}
                y1={padT + innerH * (1 - f)}
                y2={padT + innerH * (1 - f)}
                stroke="#EEF0F3"
                strokeWidth={1}
              />
            ))}
            {points.length > 1 && (
              <polyline
                points={points.map((p) => `${p.x},${p.y}`).join(" ")}
                fill="none"
                stroke="#FF6600"
                strokeWidth={2.5}
                strokeLinejoin="round"
              />
            )}
            {points.map((p, i) => (
              <g key={`${p.d.label}-${i}`}>
                <circle cx={p.x} cy={p.y} r={4} fill="#FF6600" stroke="#fff" strokeWidth={1.5}>
                  <title>{`${p.d.label}: ${p.d.display}`}</title>
                </circle>
                {i % labelEvery === 0 && (
                  <text x={p.x} y={height - 8} textAnchor="middle" fontSize={10} fill="#9CA3AF">
                    {p.d.label}
                  </text>
                )}
              </g>
            ))}
          </svg>
        </div>
      )}
      {hint && <p className="text-[11px] text-gray-400 mt-3">How to read this: {hint}</p>}
    </div>
  );
}

/** Two-series grouped bars (e.g. received vs dispatched per factory). */
function GroupedBarChart({
  rows,
  seriesA,
  seriesB,
  hint,
}: {
  rows: Array<{ label: string; a: number; b: number; displayA: string; displayB: string }>;
  seriesA: string;
  seriesB: string;
  hint?: string;
}) {
  const max = rows.reduce((m, r) => Math.max(m, r.a, r.b), 0);
  return (
    <div>
      {rows.length === 0 || max <= 0 ? (
        <p className="text-sm text-gray-400 py-6 text-center">No data in this period yet.</p>
      ) : (
        <>
          <div className="flex items-center gap-4 mb-3 text-xs font-semibold text-gray-600">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#FF6600]" /> {seriesA}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#0EA5E9]" /> {seriesB}
            </span>
          </div>
          <div className="space-y-3">
            {rows.map((r) => (
              <div key={r.label}>
                <div className="text-xs font-semibold text-gray-700 truncate mb-1">{r.label}</div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2" title={`${r.label} ${seriesA}: ${r.displayA}`}>
                    <div className="h-2.5 flex-1 rounded-full bg-gray-100 overflow-hidden">
                      <div className="h-full rounded-full bg-[#FF6600]" style={{ width: `${Math.max(1, (r.a / max) * 100)}%` }} />
                    </div>
                    <span className="text-[11px] font-bold text-gray-900 whitespace-nowrap tabular-nums w-24 text-right">{r.displayA}</span>
                  </div>
                  <div className="flex items-center gap-2" title={`${r.label} ${seriesB}: ${r.displayB}`}>
                    <div className="h-2.5 flex-1 rounded-full bg-gray-100 overflow-hidden">
                      <div className="h-full rounded-full bg-[#0EA5E9]" style={{ width: `${Math.max(1, (r.b / max) * 100)}%` }} />
                    </div>
                    <span className="text-[11px] font-bold text-gray-900 whitespace-nowrap tabular-nums w-24 text-right">{r.displayB}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {hint && <p className="text-[11px] text-gray-400 mt-3">How to read this: {hint}</p>}
    </div>
  );
}

function KpiTiles({ kpis }: { kpis: Array<{ label: string; value: string; sub?: string }> }) {
  return (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
      {kpis.map((k) => (
        <div key={k.label} className="bg-white rounded-3xl border border-gray-200 card-shadow p-4 sm:p-5 min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{k.label}</div>
          <div className="mt-1 text-lg sm:text-2xl font-extrabold text-gray-900 leading-tight break-words tabular-nums">
            {k.value}
          </div>
          {k.sub && <div className="mt-0.5 text-xs text-gray-500">{k.sub}</div>}
        </div>
      ))}
    </div>
  );
}

function TableWrap({ minWidth, children }: { minWidth: string; children: ReactNode }) {
  return (
    <div className="overflow-auto max-h-[640px] rounded-2xl border border-gray-200 bg-white print:max-h-none print:overflow-visible">
      <table className={`w-full text-sm tabular-nums ${minWidth}`}>{children}</table>
    </div>
  );
}

function Th({ children, align = "left" }: { children: ReactNode; align?: "left" | "right" | "center" }) {
  const a = align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left";
  return (
    <th
      className={`sticky top-0 z-10 bg-gray-50 border-b border-gray-200 px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-gray-500 whitespace-nowrap ${a}`}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  align = "left",
  bold = false,
  muted = false,
  className = "",
  colSpan,
}: {
  children: ReactNode;
  align?: "left" | "right" | "center";
  bold?: boolean;
  muted?: boolean;
  className?: string;
  colSpan?: number;
}) {
  const a = align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left";
  return (
    <td
      colSpan={colSpan}
      className={`px-3 py-2.5 ${a} ${bold ? "font-bold text-gray-900" : muted ? "text-gray-500" : "text-gray-700"} ${className}`}
    >
      {children}
    </td>
  );
}

const ROW = "border-b border-gray-100 even:bg-gray-50/70 hover:bg-orange-50/40";
const SUBTOTAL_ROW = "border-b border-gray-200 bg-orange-50/70 font-bold text-gray-900";
const GRAND_ROW = "bg-[#181B20] text-white font-extrabold";
const GROUP_ROW = "bg-gray-100/80 border-b border-gray-200";

function EmptyState({ text }: { text: string }) {
  return (
    <div className="bg-white rounded-3xl border border-dashed border-gray-300 p-10 text-center">
      <p className="text-sm text-gray-500">{text}</p>
    </div>
  );
}

function PillToggle<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: Array<{ key: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="no-print flex flex-wrap gap-1.5" role="group" aria-label={ariaLabel}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => onChange(o.key)}
          aria-pressed={value === o.key}
          className={`min-h-[44px] px-4 rounded-full text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] ${
            value === o.key
              ? "bg-[#181B20] text-white"
              : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="no-print flex items-center gap-2 text-sm font-semibold text-gray-600">
      {label}:
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-[44px] max-w-[260px] px-3 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-800 focus:outline-none focus:border-[#FF6600]"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function DrillButton({ open, onClick, label }: { open: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-label={label}
      className="no-print inline-flex items-center justify-center w-9 h-9 rounded-full text-gray-500 hover:bg-orange-50 hover:text-[#FF6600] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
    >
      {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Report catalogue                                                    */
/* ------------------------------------------------------------------ */

type ReportId =
  | "raw"
  | "vendors"
  | "factories"
  | "matrix"
  | "expenses"
  | "warehouse"
  | "steam"
  | "payments";

interface ReportMeta {
  id: ReportId;
  icon: LucideIcon;
  tint: string;
  question: string;
  desc: string;
}

const REPORTS: ReportMeta[] = [
  {
    id: "raw",
    icon: Truck,
    tint: "bg-orange-50 text-[#FF6600] border-orange-100",
    question: "Raw Items Received",
    desc: "Fuel loads received, vendor-wise or factory-wise, item by item with subtotals.",
  },
  {
    id: "vendors",
    icon: Users,
    tint: "bg-cyan-50 text-cyan-600 border-cyan-100",
    question: "Vendor Report",
    desc: "Per vendor: quantity bought, value, payments made and the balance still owed.",
  },
  {
    id: "factories",
    icon: Factory,
    tint: "bg-indigo-50 text-indigo-600 border-indigo-100",
    question: "Factory Report",
    desc: "Per factory: fuel received, steam sold, expenses and the client balance.",
  },
  {
    id: "matrix",
    icon: LayoutGrid,
    tint: "bg-violet-50 text-violet-600 border-violet-100",
    question: "Vendor × Factory",
    desc: "Who supplied which factory — quantity and value in one matrix.",
  },
  {
    id: "expenses",
    icon: Receipt,
    tint: "bg-emerald-50 text-emerald-600 border-emerald-100",
    question: "Expense Report",
    desc: "Category totals, daily totals, site totals and a per-category ledger.",
  },
  {
    id: "warehouse",
    icon: Boxes,
    tint: "bg-amber-50 text-amber-600 border-amber-100",
    question: "Warehouse Stock",
    desc: "Received, stock out (boiler use) and balance per factory and fuel item, in Monds.",
  },
  {
    id: "steam",
    icon: Gauge,
    tint: "bg-sky-50 text-sky-600 border-sky-100",
    question: "Steam Report",
    desc: "Steam sold by factory and by shift, tons and value, with the daily trend.",
  },
  {
    id: "payments",
    icon: ArrowLeftRight,
    tint: "bg-teal-50 text-teal-600 border-teal-100",
    question: "Payments & Receipts",
    desc: "The cheque register — every payment out and receipt in, by account.",
  },
];

/** Filename-safe slug for active-filter suffixes on CSV downloads. */
function fileSlug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

interface BuiltReport {
  title: string;
  summary: string;
  kpis: Array<{ label: string; value: string; sub?: string }>;
  controls?: ReactNode;
  body: ReactNode;
  csvName: string;
  csvRows: CsvCell[][];
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function ReportsPage() {
  const [tick, force] = useReducer((x: number) => x + 1, 0);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<ReportId>("raw");
  const [preset, setPreset] = useState<PresetKey>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  /* Per-report controls */
  const [rawMode, setRawMode] = useState<"vendor" | "factory">("vendor");
  const [rawParty, setRawParty] = useState("all");
  const [openVendor, setOpenVendor] = useState<string | null>(null);
  const [openSite, setOpenSite] = useState<string | null>(null);
  const [matrixMetric, setMatrixMetric] = useState<"both" | "qty" | "value">("both");
  const [expenseView, setExpenseView] = useState<"overview" | "daily" | "entries" | "ledger">("overview");
  const [expenseCat, setExpenseCat] = useState<string>("all");
  const [expenseSite, setExpenseSite] = useState<string>("all");
  const [ledgerCat, setLedgerCat] = useState<ExpenseCategory>("Diesel");
  const [openStock, setOpenStock] = useState<string | null>(null);
  const [openSteamSite, setOpenSteamSite] = useState<string | null>(null);
  const [payKind, setPayKind] = useState<string>("all");
  const [payAccount, setPayAccount] = useState<string>("all");

  useEffect(() => {
    setReady(true);
    const unsub = DemoStore.subscribe(() => force());
    return () => unsub();
  }, []);

  function applyPreset(p: Exclude<PresetKey, "custom">) {
    const r = presetRange(p);
    setPreset(p);
    setFrom(r.from);
    setTo(r.to);
  }

  /* ---------------- Live data, derived from the store ---------------- */

  const data = useMemo(() => {
    void tick; // tick bumps on every store change so reports stay live.
    if (!ready) return null;
    const sites = DemoStore.getSites();
    const boilers = DemoStore.getBoilers();
    const vendors = DemoStore.getVendors();
    const fuelItems = DemoStore.getFuelItems();
    const accounts = DemoStore.getAccounts();
    const allFuel = DemoStore.getFuelEntries();
    const allSteam = DemoStore.getSteamEntries();
    const allExpenses = DemoStore.getExpenses();
    const allPayments = DemoStore.getPayments();
    const allMovements = DemoStore.getWarehouseMovements();

    const approvedFuel = allFuel.filter((e) => e.status === "approved");
    const approvedSteam = allSteam.filter((e) => e.status === "approved");
    const approvedExpenses = allExpenses.filter((e) => e.status === "approved");

    const byDate = <T extends { date: string }>(list: T[]): T[] =>
      [...list].sort((a, b) => dateKey(a.date).localeCompare(dateKey(b.date)));

    return {
      sites,
      vendors,
      fuelItems,
      accounts,
      companyName: DemoStore.getSettings().companyName,
      siteById: new Map(sites.map((s) => [s.id, s])),
      vendorById: new Map(vendors.map((v) => [v.id, v])),
      itemById: new Map(fuelItems.map((i) => [i.id, i])),
      accountById: new Map(accounts.map((a) => [a.id, a])),
      boilerById: new Map(boilers.map((b) => [b.id, b])),
      approvedFuel,
      approvedSteam,
      approvedExpenses,
      allPayments,
      allMovements,
      fuel: byDate(approvedFuel.filter((e) => inRange(e.date, from, to))),
      steam: byDate(approvedSteam.filter((e) => inRange(e.date, from, to))),
      expenses: byDate(approvedExpenses.filter((e) => inRange(e.date, from, to))),
      payments: byDate(allPayments.filter((p) => inRange(p.date, from, to))),
      movements: byDate(allMovements.filter((m) => inRange(m.date, from, to))),
      pendingFuel: allFuel.filter((e) => e.status === "pending" && inRange(e.date, from, to)).length,
      pendingSteam: allSteam.filter((e) => e.status === "pending" && inRange(e.date, from, to)).length,
      pendingExpenses: allExpenses.filter((e) => e.status === "pending" && inRange(e.date, from, to)).length,
    };
  }, [ready, from, to, tick]);

  if (!ready || !data) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-900 font-[family-name:var(--font-display)]">
            Reports
          </h1>
          <p className="text-sm text-gray-500 mt-1">Loading your reports…</p>
        </div>
      </div>
    );
  }

  const {
    sites, vendors, fuelItems, accounts, companyName,
    siteById, vendorById, itemById, accountById, boilerById,
    approvedFuel, approvedSteam, approvedExpenses, allPayments, allMovements,
    fuel, steam, expenses, payments, movements,
    pendingFuel, pendingSteam, pendingExpenses,
  } = data;

  const siteName = (id: string): string => siteById.get(id)?.name ?? "Unknown factory";
  const vendorName = (id: string): string => vendorById.get(id)?.name ?? "Unknown vendor";
  const itemName = (id: string): string => itemById.get(id)?.name ?? "Unknown item";
  const accountName = (id: string): string => accountById.get(id)?.name ?? "Unknown account";

  const periodText = rangeLabel(from, to, preset);
  const periodOpener = periodPhrase(from, to, preset);
  // Balance "as at" date: range end, capped at today (This Month ends at
  // month-end but balances are as of today, never a future date).
  const todayIso = isoOf(new Date());
  const balanceAsAt = fmtDate(to && to < todayIso ? to : todayIso);
  const pendingTotal = pendingFuel + pendingSteam + pendingExpenses;

  const ctx: ReportContext = {
    sites, vendors, fuelItems, accounts,
    fuel, steam, expenses, payments, movements,
    approvedFuel, approvedSteam, approvedExpenses, allPayments, allMovements,
    from, to, periodText,
  };

  /* ================================================================== */
  /* 1. Raw Items Received                                               */
  /* ================================================================== */

  function buildRaw(): BuiltReport {
    const { vendorWise, outerLabel, outerName, subName, outerCode, scoped, groups, totalLoads, totalQty, totalValue, topGroup, itemTotals, csvRows, partyOptions } = rawData(ctx, rawMode, rawParty);
    const rawFilter = rawParty === "all" ? null : `${outerLabel}: ${outerName(rawParty)}`;
    return {
      title: `Raw Items Received — ${vendorWise ? "Vendor-wise" : "Factory-wise"}${rawFilter ? ` (${rawFilter})` : ""}`,
      summary:
        (rawFilter ? `Filtered to ${rawFilter}. ` : "") +
        (scoped.length === 0
          ? EMPTY
          : `${periodOpener}, ${totalLoads} approved load${totalLoads === 1 ? "" : "s"} brought in ${fmtMonds(totalQty)} Monds of fuel worth ${fmtRs(totalValue)} (average ${avgRate(totalQty, totalValue)} per Mond).${
              topGroup
                ? ` ${outerName(topGroup.id)} was the biggest ${vendorWise ? "vendor" : "receiving factory"} at ${fmtRs(topGroup.value)} (${fmtPct(topGroup.value, totalValue)} of the value).`
                : ""
            }`),
      kpis: [
        { label: "Total quantity", value: `${fmtMonds(totalQty)} Monds` },
        { label: "Total value", value: fmtRs(totalValue) },
        { label: "Approved loads", value: String(totalLoads) },
        { label: "Average rate", value: avgRate(totalQty, totalValue), sub: "per Mond" },
      ],
      controls: (
        <>
          <PillToggle
            ariaLabel="Grouping"
            value={rawMode}
            onChange={(v) => {
              setRawMode(v);
              setRawParty("all");
            }}
            options={[
              { key: "vendor", label: "Vendor-wise" },
              { key: "factory", label: "Factory-wise" },
            ]}
          />
          <FilterSelect
            label={outerLabel}
            value={rawParty}
            onChange={setRawParty}
            options={partyOptions}
          />
        </>
      ),
      body:
        scoped.length === 0 ? (
          <EmptyState text={EMPTY} />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ChartCard title={`Value by ${outerLabel.toLowerCase()}`}>
                <BarChart
                  data={[...groups]
                    .sort((a, b) => b.value - a.value)
                    .map((g) => ({ label: outerName(g.id), value: g.value, display: fmtRs(g.value) }))}
                  hint={`the longest bar is the ${vendorWise ? "vendor you bought the most from" : "factory that received the most fuel"}.`}
                />
              </ChartCard>
              <ChartCard title="Quantity by fuel item (Monds)">
                <BarChart
                  data={Array.from(itemTotals.entries())
                    .sort((a, b) => b[1].qty - a[1].qty)
                    .map(([id, t]) => ({ label: itemName(id), value: t.qty, display: `${fmtMonds(t.qty)} Monds` }))}
                  hint="which fuel item came in the largest quantity."
                />
              </ChartCard>
            </div>
            <TableWrap minWidth="min-w-[720px]">
              <thead>
                <tr>
                  <Th>{vendorWise ? "Vendor → Factory → Item" : "Factory → Vendor → Item"}</Th>
                  <Th align="right">Loads</Th>
                  <Th align="right">Qty (Monds)</Th>
                  <Th align="right">Avg Rate / Mond</Th>
                  <Th align="right">Value</Th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={g.id}>
                    <tr className={GROUP_ROW}>
                      <td colSpan={5} className="px-3 py-2.5 font-extrabold text-gray-900">
                        {outerName(g.id)}
                        {outerCode(g.id) && (
                          <span className="ml-2 text-xs font-bold text-gray-500">Code {outerCode(g.id)}</span>
                        )}
                      </td>
                    </tr>
                    {g.subs.map((s) => (
                      <Fragment key={`${g.id}-${s.id}`}>
                        <tr className="border-b border-gray-100 bg-white">
                          <td colSpan={5} className="px-3 py-2 pl-6 font-bold text-gray-800">
                            {subName(s.id)}
                          </td>
                        </tr>
                        {s.items.map((i) => (
                          <tr key={`${g.id}-${s.id}-${i.itemId}`} className={ROW}>
                            <Td className="pl-10">{itemName(i.itemId)}</Td>
                            <Td align="right">{i.loads}</Td>
                            <Td align="right">{fmtMonds(i.qty)}</Td>
                            <Td align="right" muted>{avgRate(i.qty, i.value)}</Td>
                            <Td align="right" bold>{fmtRs(i.value)}</Td>
                          </tr>
                        ))}
                        <tr className={SUBTOTAL_ROW}>
                          <Td className="pl-6">Subtotal — {subName(s.id)}</Td>
                          <Td align="right">{s.loads}</Td>
                          <Td align="right">{fmtMonds(s.qty)}</Td>
                          <Td align="right">{avgRate(s.qty, s.value)}</Td>
                          <Td align="right">{fmtRs(s.value)}</Td>
                        </tr>
                      </Fragment>
                    ))}
                    <tr className="border-b-2 border-gray-300 bg-gray-50 font-extrabold text-gray-900">
                      <Td>Total — {outerName(g.id)}</Td>
                      <Td align="right">{g.loads}</Td>
                      <Td align="right">{fmtMonds(g.qty)}</Td>
                      <Td align="right">{avgRate(g.qty, g.value)}</Td>
                      <Td align="right">{fmtRs(g.value)}</Td>
                    </tr>
                  </Fragment>
                ))}
                <tr className={GRAND_ROW}>
                  <td className="px-3 py-3">GRAND TOTAL</td>
                  <td className="px-3 py-3 text-right">{totalLoads}</td>
                  <td className="px-3 py-3 text-right">{fmtMonds(totalQty)}</td>
                  <td className="px-3 py-3 text-right">{avgRate(totalQty, totalValue)}</td>
                  <td className="px-3 py-3 text-right">{fmtRs(totalValue)}</td>
                </tr>
              </tbody>
            </TableWrap>
          </div>
        ),
      csvName: `raw-items-received-${rawMode}-wise${rawFilter ? `-${fileSlug(outerName(rawParty))}` : ""}.csv`,
      csvRows,
    };
  }

  /* ================================================================== */
  /* 2. Vendor Report                                                    */
  /* ================================================================== */

  function buildVendors(): BuiltReport {
    const { rows, totalQty, totalValue, totalPaid, totalOpening, totalBalance, totalLoads, top, csvRows } = vendorData(ctx);
    return {
      title: "Vendor Report",
      summary: `${periodOpener}, you bought ${fmtMonds(totalQty)} Monds worth ${fmtRs(totalValue)} across ${totalLoads} approved loads and paid vendors ${fmtRs(totalPaid)}. Total vendor balance as at ${balanceAsAt} is ${balanceText(totalBalance, "CR")}${top ? `, with ${top.vendor.name} the largest at ${balanceText(top.balance, "CR")}` : ""}. Click a vendor row to see their loads.`,
      kpis: [
        { label: "Purchases value", value: fmtRs(totalValue), sub: `${fmtMonds(totalQty)} Monds · ${totalLoads} loads` },
        { label: "Payments to vendors", value: fmtRs(totalPaid) },
        { label: "Balance owed", value: balanceText(totalBalance, "CR"), sub: `as at ${balanceAsAt} · across all vendors` },
        { label: "Vendors", value: String(rows.length) },
      ],
      body: (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard title="Balance owed by vendor">
              <BarChart
                data={rows
                  .filter((r) => r.balance > 0)
                  .map((r) => ({ label: r.vendor.name, value: r.balance, display: balanceText(r.balance, "CR") }))}
                hint="the longest bar is the vendor you owe the most."
              />
            </ChartCard>
            <ChartCard title="Purchases by vendor (period)">
              <BarChart
                data={[...rows]
                  .filter((r) => r.value > 0)
                  .sort((a, b) => b.value - a.value)
                  .map((r) => ({ label: r.vendor.name, value: r.value, display: fmtRs(r.value) }))}
                hint="approved loads only, in the selected period."
              />
            </ChartCard>
          </div>
          <TableWrap minWidth="min-w-[900px]">
            <thead>
              <tr>
                <Th><span className="sr-only">Expand</span></Th>
                <Th>Code</Th>
                <Th>Vendor</Th>
                <Th align="right">Loads</Th>
                <Th align="right">Qty (Monds)</Th>
                <Th align="right">Purchases Value</Th>
                <Th align="right">Payments</Th>
                <Th align="right">Opening B/F</Th>
                <Th align="right">Balance</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const open = openVendor === r.vendor.id;
                return (
                  <Fragment key={r.vendor.id}>
                    <tr className={ROW}>
                      <td className="px-2 py-1.5 w-11">
                        <DrillButton
                          open={open}
                          label={`${open ? "Hide" : "Show"} loads for ${r.vendor.name}`}
                          onClick={() => setOpenVendor(open ? null : r.vendor.id)}
                        />
                      </td>
                      <Td muted>{r.vendor.code}</Td>
                      <Td bold>{r.vendor.name}</Td>
                      <Td align="right">{r.loads.length}</Td>
                      <Td align="right">{fmtMonds(r.qty)}</Td>
                      <Td align="right">{fmtRs(r.value)}</Td>
                      <Td align="right">{fmtRs(r.paid)}</Td>
                      <Td align="right" muted>{balanceText(r.opening, "CR")}</Td>
                      <Td align="right" bold>{balanceText(r.balance, "CR")}</Td>
                    </tr>
                    {open && (
                      <tr className="bg-orange-50/40 border-b border-gray-200">
                        <td colSpan={9} className="px-4 py-4">
                          <div className="space-y-4">
                            <div>
                              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                                Loads — {r.vendor.name} ({r.loads.length})
                              </h4>
                              {r.loads.length === 0 ? (
                                <p className="text-sm text-gray-500">No approved loads in this period.</p>
                              ) : (
                                <TableWrap minWidth="min-w-[760px]">
                                  <thead>
                                    <tr>
                                      <Th>Date</Th><Th>Entry</Th><Th>Factory</Th><Th>Item</Th>
                                      <Th>Vehicle</Th><Th>Voucher</Th>
                                      <Th align="right">Qty (Monds)</Th>
                                      <Th align="right">Rate / Mond</Th>
                                      <Th align="right">Value</Th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {r.loads.map((e) => (
                                      <tr key={e.id} className={ROW}>
                                        <Td>{fmtDate(e.date)}</Td>
                                        <Td muted>{e.entryNo}</Td>
                                        <Td>{siteName(e.siteId)}</Td>
                                        <Td>{itemName(e.fuelItemId)}</Td>
                                        <Td>{e.vehicleNo}</Td>
                                        <Td muted>{e.voucherNo ?? "—"}</Td>
                                        <Td align="right">{fmtMonds(e.qtyMonds)}</Td>
                                        <Td align="right">{e.ratePerMond !== null ? fmtRs(e.ratePerMond) : "—"}</Td>
                                        <Td align="right" bold>{fmtRs(fuelAmount(e))}</Td>
                                      </tr>
                                    ))}
                                    <tr className={SUBTOTAL_ROW}>
                                      <Td colSpan={6}>Total — {r.loads.length} loads</Td>
                                      <Td align="right">{fmtMonds(r.qty)}</Td>
                                      <Td align="right">{avgRate(r.qty, r.value)}</Td>
                                      <Td align="right">{fmtRs(r.value)}</Td>
                                    </tr>
                                  </tbody>
                                </TableWrap>
                              )}
                            </div>
                            <div>
                              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                                Payments — {r.vendor.name} ({r.pays.length})
                              </h4>
                              {r.pays.length === 0 ? (
                                <p className="text-sm text-gray-500">No payments in this period.</p>
                              ) : (
                                <TableWrap minWidth="min-w-[640px]">
                                  <thead>
                                    <tr>
                                      <Th>Date</Th><Th>Voucher</Th><Th>Cheque No</Th>
                                      <Th>Account</Th><Th>Note</Th><Th align="right">Amount</Th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {r.pays.map((p) => (
                                      <tr key={p.id} className={ROW}>
                                        <Td>{fmtDate(p.date)}</Td>
                                        <Td muted>{p.voucherNo}</Td>
                                        <Td>{p.chequeNo ?? "Cash"}</Td>
                                        <Td>{accountName(p.accountId)}</Td>
                                        <Td muted>{p.note || "—"}</Td>
                                        <Td align="right" bold>{fmtRs(p.amount)}</Td>
                                      </tr>
                                    ))}
                                    <tr className={SUBTOTAL_ROW}>
                                      <Td colSpan={5}>Total payments</Td>
                                      <Td align="right">{fmtRs(r.paid)}</Td>
                                    </tr>
                                  </tbody>
                                </TableWrap>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              <tr className={GRAND_ROW}>
                <td className="px-3 py-3" />
                <td className="px-3 py-3" />
                <td className="px-3 py-3">TOTAL</td>
                <td className="px-3 py-3 text-right">{totalLoads}</td>
                <td className="px-3 py-3 text-right">{fmtMonds(totalQty)}</td>
                <td className="px-3 py-3 text-right">{fmtRs(totalValue)}</td>
                <td className="px-3 py-3 text-right">{fmtRs(totalPaid)}</td>
                <td className="px-3 py-3 text-right">{balanceText(totalOpening, "CR")}</td>
                <td className="px-3 py-3 text-right">{balanceText(totalBalance, "CR")}</td>
              </tr>
            </tbody>
          </TableWrap>
          <p className="text-xs text-gray-400">
            Balance = Opening B/F + purchases − payments. Opening B/F is the vendor opening balance plus all
            postings before the selected period, so the balance matches the vendor ledger.
          </p>
        </div>
      ),
      csvName: "vendor-report.csv",
      csvRows,
    };
  }

  /* ================================================================== */
  /* 3. Factory Report                                                   */
  /* ================================================================== */

  function buildFactories(): BuiltReport {
    const { rows, totalFuelQty, totalFuelValue, totalSteamTons, totalSteamValue, totalExpenses, totalReceipts, totalOpening, totalBalance, topSteam, csvRows } = factoryData(ctx);
    return {
      title: "Factory Report",
      summary: `${periodOpener}, factories received ${fmtMonds(totalFuelQty)} Monds of fuel worth ${fmtRs(totalFuelValue)} and were sold ${fmtTons(totalSteamTons)} of steam worth ${fmtRs(totalSteamValue)}. Factory expenses came to ${fmtRs(totalExpenses)} and factories paid ${fmtRs(totalReceipts)}, leaving total client balances of ${balanceText(totalBalance, "DB")} as at ${balanceAsAt}.${topSteam && topSteam.steamValue > 0 ? ` ${topSteam.site.name} bought the most steam (${fmtRs(topSteam.steamValue)}).` : ""} Click a factory row for its fuel-by-item detail.`,
      kpis: [
        { label: "Fuel received", value: fmtRs(totalFuelValue), sub: `${fmtMonds(totalFuelQty)} Monds` },
        { label: "Steam sold", value: fmtRs(totalSteamValue), sub: fmtTons(totalSteamTons) },
        { label: "Factory expenses", value: fmtRs(totalExpenses) },
        { label: "Client balances", value: balanceText(totalBalance, "DB"), sub: `as at ${balanceAsAt} · owed by factories` },
      ],
      body: (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard title="Fuel received vs steam sold, by factory">
              <GroupedBarChart
                seriesA="Fuel value"
                seriesB="Steam value"
                rows={rows
                  .filter((r) => r.fuelValue > 0 || r.steamValue > 0)
                  .map((r) => ({
                    label: r.site.name, a: r.fuelValue, b: r.steamValue,
                    displayA: fmtRs(r.fuelValue), displayB: fmtRs(r.steamValue),
                  }))}
                hint="orange is fuel bought for the factory, blue is steam sold to it."
              />
            </ChartCard>
            <ChartCard title="Expenses by factory">
              <BarChart
                data={rows
                  .filter((r) => r.expenseTotal > 0)
                  .sort((a, b) => b.expenseTotal - a.expenseTotal)
                  .map((r) => ({ label: r.site.name, value: r.expenseTotal, display: fmtRs(r.expenseTotal) }))}
                hint="approved factory expenses in the selected period."
              />
            </ChartCard>
          </div>
          <TableWrap minWidth="min-w-[1080px]">
            <thead>
              <tr>
                <Th><span className="sr-only">Expand</span></Th>
                <Th>Factory</Th>
                <Th align="right">Fuel Qty (Monds)</Th>
                <Th align="right">Fuel Value</Th>
                <Th align="right">Steam (Tons)</Th>
                <Th align="right">Steam Value</Th>
                <Th align="right">Expenses</Th>
                <Th align="right">Receipts</Th>
                <Th align="right">Opening B/F</Th>
                <Th align="right">Client Balance</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const open = openSite === r.site.id;
                return (
                  <Fragment key={r.site.id}>
                    <tr className={ROW}>
                      <td className="px-2 py-1.5 w-11">
                        <DrillButton
                          open={open}
                          label={`${open ? "Hide" : "Show"} detail for ${r.site.name}`}
                          onClick={() => setOpenSite(open ? null : r.site.id)}
                        />
                      </td>
                      <Td bold>
                        {r.site.name}
                        <span className="block text-xs font-medium text-gray-400">
                          Code {r.site.code} · {r.site.city}
                        </span>
                      </Td>
                      <Td align="right">{fmtMonds(r.fuelQty)}</Td>
                      <Td align="right">{fmtRs(r.fuelValue)}</Td>
                      <Td align="right">{fmtNum(r.steamTons)}</Td>
                      <Td align="right">{fmtRs(r.steamValue)}</Td>
                      <Td align="right">{fmtRs(r.expenseTotal)}</Td>
                      <Td align="right">{fmtRs(r.receiptTotal)}</Td>
                      <Td align="right" muted>{balanceText(r.opening, "DB")}</Td>
                      <Td align="right" bold>{balanceText(r.balance, "DB")}</Td>
                    </tr>
                    {open && (
                      <tr className="bg-orange-50/40 border-b border-gray-200">
                        <td colSpan={10} className="px-4 py-4">
                          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                            <div>
                              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                                Fuel received by item
                              </h4>
                              {r.byItem.length === 0 ? (
                                <p className="text-sm text-gray-500">No approved loads in this period.</p>
                              ) : (
                                <TableWrap minWidth="min-w-[380px]">
                                  <thead>
                                    <tr>
                                      <Th>Item</Th><Th align="right">Loads</Th>
                                      <Th align="right">Qty (Monds)</Th><Th align="right">Value</Th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {r.byItem.map((i) => (
                                      <tr key={i.itemId} className={ROW}>
                                        <Td>{itemName(i.itemId)}</Td>
                                        <Td align="right">{i.loads}</Td>
                                        <Td align="right">{fmtMonds(i.qty)}</Td>
                                        <Td align="right" bold>{fmtRs(i.value)}</Td>
                                      </tr>
                                    ))}
                                    <tr className={SUBTOTAL_ROW}>
                                      <Td>Total</Td>
                                      <Td align="right">{r.loads.length}</Td>
                                      <Td align="right">{fmtMonds(r.fuelQty)}</Td>
                                      <Td align="right">{fmtRs(r.fuelValue)}</Td>
                                    </tr>
                                  </tbody>
                                </TableWrap>
                              )}
                            </div>
                            <div>
                              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                                Steam sold by shift
                              </h4>
                              {r.byShift.length === 0 ? (
                                <p className="text-sm text-gray-500">No approved steam in this period.</p>
                              ) : (
                                <TableWrap minWidth="min-w-[340px]">
                                  <thead>
                                    <tr>
                                      <Th>Shift</Th><Th align="right">Entries</Th>
                                      <Th align="right">Tons</Th><Th align="right">Value</Th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {r.byShift.map((sh) => (
                                      <tr key={sh.shift} className={ROW}>
                                        <Td>{sh.shift}</Td>
                                        <Td align="right">{sh.entries}</Td>
                                        <Td align="right">{fmtNum(sh.tons)}</Td>
                                        <Td align="right" bold>{fmtRs(sh.value)}</Td>
                                      </tr>
                                    ))}
                                    <tr className={SUBTOTAL_ROW}>
                                      <Td>Total</Td>
                                      <Td align="right">{r.steamRows.length}</Td>
                                      <Td align="right">{fmtNum(r.steamTons)}</Td>
                                      <Td align="right">{fmtRs(r.steamValue)}</Td>
                                    </tr>
                                  </tbody>
                                </TableWrap>
                              )}
                            </div>
                            <div>
                              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                                Expenses by category
                              </h4>
                              {r.byCat.length === 0 ? (
                                <p className="text-sm text-gray-500">No approved expenses in this period.</p>
                              ) : (
                                <TableWrap minWidth="min-w-[320px]">
                                  <thead>
                                    <tr>
                                      <Th>Category</Th><Th align="right">Entries</Th>
                                      <Th align="right">Total</Th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {r.byCat.map((c) => (
                                      <tr key={c.category} className={ROW}>
                                        <Td>{c.category}</Td>
                                        <Td align="right">{c.count}</Td>
                                        <Td align="right" bold>{fmtRs(c.total)}</Td>
                                      </tr>
                                    ))}
                                    <tr className={SUBTOTAL_ROW}>
                                      <Td>Total</Td>
                                      <Td align="right">{r.expRows.length}</Td>
                                      <Td align="right">{fmtRs(r.expenseTotal)}</Td>
                                    </tr>
                                  </tbody>
                                </TableWrap>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              <tr className={GRAND_ROW}>
                <td className="px-3 py-3" />
                <td className="px-3 py-3">TOTAL</td>
                <td className="px-3 py-3 text-right">{fmtMonds(totalFuelQty)}</td>
                <td className="px-3 py-3 text-right">{fmtRs(totalFuelValue)}</td>
                <td className="px-3 py-3 text-right">{fmtNum(totalSteamTons)}</td>
                <td className="px-3 py-3 text-right">{fmtRs(totalSteamValue)}</td>
                <td className="px-3 py-3 text-right">{fmtRs(totalExpenses)}</td>
                <td className="px-3 py-3 text-right">{fmtRs(totalReceipts)}</td>
                <td className="px-3 py-3 text-right">{balanceText(totalOpening, "DB")}</td>
                <td className="px-3 py-3 text-right">{balanceText(totalBalance, "DB")}</td>
              </tr>
            </tbody>
          </TableWrap>
          <p className="text-xs text-gray-400">
            Client balance = Opening B/F + steam sold − receipts, matching the client ledger for each factory.
          </p>
        </div>
      ),
      csvName: "factory-report.csv",
      csvRows,
    };
  }

  /* ================================================================== */
  /* 4. Vendor × Factory matrix                                          */
  /* ================================================================== */

  function buildMatrix(): BuiltReport {
    const { cell, activeVendors, matrixSites, rowTotal, colTotal, grand, maxCellValue, pairs, topPair, csvRows } = matrixData(ctx);
    const mVendorName = (id: string): string => (id === ORPHAN_VENDOR_ID ? ORPHAN_VENDOR_LABEL : vendorName(id));
    const mSiteName = (id: string): string => (id === ORPHAN_SITE_ID ? ORPHAN_SITE_LABEL : siteName(id));
    const renderCell = (c: typeof grand, strong = false): ReactNode => {
      if (c.loads === 0) return <span className="text-gray-300">—</span>;
      return (
        <span className="block leading-tight">
          {(matrixMetric === "both" || matrixMetric === "qty") && (
            <span className={`block ${strong ? "font-extrabold" : "font-bold"} text-gray-900`}>
              {fmtMonds(c.qty)}
              <span className="text-[10px] font-semibold text-gray-400"> Monds</span>
            </span>
          )}
          {(matrixMetric === "both" || matrixMetric === "value") && (
            <span className={`block ${matrixMetric === "value" ? "font-bold text-gray-900" : "text-xs text-gray-500"}`}>
              {fmtRs(c.value)}
            </span>
          )}
        </span>
      );
    };

    return {
      title: "Vendor × Factory",
      summary:
        fuel.length === 0
          ? EMPTY
          : `${periodOpener}, ${activeVendors.length} vendor${activeVendors.length === 1 ? "" : "s"} supplied ${pairs.length} vendor–factory combination${pairs.length === 1 ? "" : "s"}, totalling ${fmtMonds(grand.qty)} Monds worth ${fmtRs(grand.value)}.${topPair ? ` The biggest flow was ${mVendorName(topPair.vendorId)} → ${mSiteName(topPair.siteId)} at ${fmtRs(topPair.value)}.` : ""} Darker cells are bigger values.`,
      kpis: [
        { label: "Total quantity", value: `${fmtMonds(grand.qty)} Monds` },
        { label: "Total value", value: fmtRs(grand.value) },
        { label: "Active combinations", value: String(pairs.length), sub: `${activeVendors.length} vendors × ${matrixSites.length} factories` },
        {
          label: "Biggest flow",
          value: topPair ? fmtRs(topPair.value) : "—",
          sub: topPair ? `${mVendorName(topPair.vendorId)} → ${mSiteName(topPair.siteId)}` : undefined,
        },
      ],
      controls: (
        <PillToggle
          ariaLabel="Matrix metric"
          value={matrixMetric}
          onChange={setMatrixMetric}
          options={[
            { key: "both", label: "Qty + Value" },
            { key: "qty", label: "Qty only" },
            { key: "value", label: "Value only" },
          ]}
        />
      ),
      body:
        fuel.length === 0 ? (
          <EmptyState text={EMPTY} />
        ) : (
          <div className="space-y-4">
            <ChartCard title="Biggest vendor → factory flows (value)">
              <BarChart
                data={pairs.slice(0, 8).map((p) => ({
                  label: `${mVendorName(p.vendorId)} → ${mSiteName(p.siteId)}`,
                  value: p.value,
                  display: fmtRs(p.value),
                }))}
                hint="the supply routes carrying the most money in this period."
              />
            </ChartCard>
            <TableWrap minWidth="min-w-[980px]">
              <thead>
                <tr>
                  <Th>Vendor \ Factory</Th>
                  {matrixSites.map((s) => (
                    <Th key={s.id} align="right">{s.name}</Th>
                  ))}
                  <Th align="right">Vendor Total</Th>
                </tr>
              </thead>
              <tbody>
                {activeVendors.map((v) => (
                  <tr key={v.id} className={ROW}>
                    <Td bold>
                      {v.name}
                      <span className="block text-xs font-medium text-gray-400">Code {v.code}</span>
                    </Td>
                    {matrixSites.map((s) => {
                      const c = cell(v.id, s.id);
                      const alpha = maxCellValue > 0 ? (c.value / maxCellValue) * 0.16 : 0;
                      return (
                        <td
                          key={s.id}
                          className="px-3 py-2.5 text-right"
                          style={c.loads > 0 ? { backgroundColor: `rgba(255,102,0,${alpha.toFixed(3)})` } : undefined}
                          title={c.loads > 0 ? `${v.name} → ${s.name}: ${c.loads} loads, ${fmtMonds(c.qty)} Monds, ${fmtRs(c.value)}` : undefined}
                        >
                          {renderCell(c)}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2.5 text-right bg-gray-50">{renderCell(rowTotal(v.id), true)}</td>
                  </tr>
                ))}
                <tr className="bg-gray-100 font-extrabold text-gray-900 border-t-2 border-gray-300">
                  <td className="px-3 py-3">Factory Total</td>
                  {matrixSites.map((s) => (
                    <td key={s.id} className="px-3 py-3 text-right">{renderCell(colTotal(s.id), true)}</td>
                  ))}
                  <td className="px-3 py-3 text-right bg-[#181B20] text-white">
                    <span className="block leading-tight">
                      {(matrixMetric === "both" || matrixMetric === "qty") && (
                        <span className="block">{fmtMonds(grand.qty)}<span className="text-[10px] font-semibold opacity-70"> Monds</span></span>
                      )}
                      {(matrixMetric === "both" || matrixMetric === "value") && (
                        <span className="block text-xs opacity-90">{fmtRs(grand.value)}</span>
                      )}
                    </span>
                  </td>
                </tr>
              </tbody>
            </TableWrap>
            <p className="text-xs text-gray-400">
              Vendors with no approved loads in this period are not listed. Loads whose vendor or factory was
              deleted are grouped under “Unknown (deleted)” so the matrix always foots to the grand total. Row
              totals match the Vendor Report; column totals match the Factory Report fuel figures.
            </p>
          </div>
        ),
      csvName: "vendor-factory-matrix.csv",
      csvRows,
    };
  }

  /* ================================================================== */
  /* 5. Expense Report                                                   */
  /* ================================================================== */

  function buildExpenses(): BuiltReport {
    const { total, catRows, siteRows, dailyRows, span, activeDays, avgPerDay, topCat, filteredEntries, filteredTotal, ledgerOpening, ledgerRows, ledgerTotal, csvRows } = expenseData(ctx, expenseView, expenseCat, expenseSite, ledgerCat);
    const drillToEntries = (cat: string, site: string) => {
      setExpenseCat(cat);
      setExpenseSite(site);
      setExpenseView("entries");
    };

    const overviewBody = (
      <div className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard title="Spending by category">
            <BarChart
              data={catRows.map((r) => ({ label: r.category, value: r.total, display: fmtRs(r.total) }))}
              hint="the longest bar is where most of the money went. Click a category below to see its entries."
            />
          </ChartCard>
          <ChartCard title="Share of spending by category">
            <DonutChart
              data={catRows.map((r) => ({ label: r.category, value: r.total, display: fmtRs(r.total) }))}
              centreLabel={fmtRs(total)}
              hint="each slice is one category's share of the total in the middle."
            />
          </ChartCard>
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
          <div>
            <h3 className="text-sm font-bold text-gray-900 font-[family-name:var(--font-display)] mb-2">
              Category totals
            </h3>
            <TableWrap minWidth="min-w-[460px]">
              <thead>
                <tr>
                  <Th>Category</Th><Th align="right">Entries</Th>
                  <Th align="right">Total</Th><Th align="right">Share</Th><Th align="right">Average</Th>
                </tr>
              </thead>
              <tbody>
                {catRows.map((r) => (
                  <tr key={r.category} className={ROW}>
                    <Td>
                      <button
                        type="button"
                        onClick={() => drillToEntries(r.category, "all")}
                        className="no-print font-bold text-gray-900 hover:text-[#FF6600] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] rounded"
                      >
                        {r.category}
                      </button>
                      <span className="hidden print:inline font-bold text-gray-900">{r.category}</span>
                    </Td>
                    <Td align="right">{r.count}</Td>
                    <Td align="right" bold>{fmtRs(r.total)}</Td>
                    <Td align="right" muted>{fmtPct(r.total, total)}</Td>
                    <Td align="right" muted>{r.count > 0 ? fmtRs(r.total / r.count) : "—"}</Td>
                  </tr>
                ))}
                <tr className={GRAND_ROW}>
                  <td className="px-3 py-3">TOTAL</td>
                  <td className="px-3 py-3 text-right">{expenses.length}</td>
                  <td className="px-3 py-3 text-right">{fmtRs(total)}</td>
                  <td className="px-3 py-3 text-right">100%</td>
                  <td className="px-3 py-3 text-right">
                    {expenses.length > 0 ? fmtRs(total / expenses.length) : "—"}
                  </td>
                </tr>
              </tbody>
            </TableWrap>
          </div>
          <div>
            <h3 className="text-sm font-bold text-gray-900 font-[family-name:var(--font-display)] mb-2">
              Site-wise totals
            </h3>
            <TableWrap minWidth="min-w-[420px]">
              <thead>
                <tr>
                  <Th>Factory</Th><Th align="right">Entries</Th>
                  <Th align="right">Total</Th><Th align="right">Share</Th>
                </tr>
              </thead>
              <tbody>
                {siteRows.map((r) => (
                  <tr key={r.site.id} className={ROW}>
                    <Td>
                      <button
                        type="button"
                        onClick={() => drillToEntries("all", r.site.id)}
                        className="no-print font-bold text-gray-900 hover:text-[#FF6600] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] rounded"
                      >
                        {r.site.name}
                      </button>
                      <span className="hidden print:inline font-bold text-gray-900">{r.site.name}</span>
                    </Td>
                    <Td align="right">{r.count}</Td>
                    <Td align="right" bold>{fmtRs(r.total)}</Td>
                    <Td align="right" muted>{fmtPct(r.total, total)}</Td>
                  </tr>
                ))}
                <tr className={GRAND_ROW}>
                  <td className="px-3 py-3">TOTAL</td>
                  <td className="px-3 py-3 text-right">{expenses.length}</td>
                  <td className="px-3 py-3 text-right">{fmtRs(total)}</td>
                  <td className="px-3 py-3 text-right">100%</td>
                </tr>
              </tbody>
            </TableWrap>
          </div>
        </div>
      </div>
    );

    const dailyBody = (
      <div className="space-y-4">
        <ChartCard title="Expense total by day">
          <LineChart
            data={dailyRows.map((d) => ({
              label: fmtDateShort(d.date), value: d.total, display: fmtRs(d.total),
            }))}
            hint="each dot is one day's approved expenses — look for spikes."
          />
        </ChartCard>
        <TableWrap minWidth="min-w-[520px]">
          <thead>
            <tr>
              <Th>Date</Th><Th align="right">Entries</Th>
              <Th align="right">Daily Total</Th><Th align="right">Cumulative</Th>
            </tr>
          </thead>
          <tbody>
            {dailyRows.map((d) => (
              <tr key={d.date} className={ROW}>
                <Td>{fmtDate(d.date)}</Td>
                <Td align="right">{d.count}</Td>
                <Td align="right" bold={d.total > 0} muted={d.total === 0}>{fmtRs(d.total)}</Td>
                <Td align="right" muted>{fmtRs(d.cumulative)}</Td>
              </tr>
            ))}
            <tr className={GRAND_ROW}>
              <td className="px-3 py-3">TOTAL</td>
              <td className="px-3 py-3 text-right">{expenses.length}</td>
              <td className="px-3 py-3 text-right">{fmtRs(total)}</td>
              <td className="px-3 py-3" />
            </tr>
          </tbody>
        </TableWrap>
      </div>
    );

    const entriesBody =
      filteredEntries.length === 0 ? (
        <EmptyState text="No approved expenses match these filters in this period." />
      ) : (
        <TableWrap minWidth="min-w-[920px]">
          <thead>
            <tr>
              <Th>Date</Th><Th>Entry</Th><Th>Factory</Th><Th>Category</Th>
              <Th>Note</Th><Th>Entered by</Th><Th>Via</Th><Th>Paid from</Th>
              <Th align="right">Amount</Th>
            </tr>
          </thead>
          <tbody>
            {filteredEntries.map((e) => (
              <tr key={e.id} className={ROW}>
                <Td>{fmtDate(e.date)}</Td>
                <Td muted>{e.entryNo}</Td>
                <Td>{siteName(e.siteId)}</Td>
                <Td>
                  <span className="inline-flex px-2 py-0.5 rounded-full bg-gray-100 text-xs font-bold text-gray-700">
                    {e.category}
                  </span>
                </Td>
                <Td>{e.note || "—"}</Td>
                <Td muted>{e.enteredBy}</Td>
                <Td muted>{e.enteredVia === "app" ? "Field App" : "Office"}</Td>
                <Td muted>{e.paidFrom === "bank" ? "Bank" : "Cash"}</Td>
                <Td align="right" bold>{fmtRs(e.amount)}</Td>
              </tr>
            ))}
            <tr className={GRAND_ROW}>
              <td className="px-3 py-3" colSpan={8}>
                TOTAL — {filteredEntries.length} entries
                {expenseCat !== "all" ? ` · ${expenseCat}` : ""}
                {expenseSite !== "all" ? ` · ${siteName(expenseSite)}` : ""}
              </td>
              <td className="px-3 py-3 text-right">{fmtRs(filteredTotal)}</td>
            </tr>
          </tbody>
        </TableWrap>
      );

    const ledgerBody = (
      <div className="space-y-3">
        <p className="text-sm text-gray-500">
          Every approved <strong className="text-gray-800">{ledgerCat}</strong> expense in date order, with the
          running total{ledgerOpening !== 0 ? " carried from before the period" : ""}.
        </p>
        {ledgerRows.length === 0 && ledgerOpening === 0 ? (
          <EmptyState text={`No approved ${ledgerCat} expenses in this period.`} />
        ) : (
          <TableWrap minWidth="min-w-[820px]">
            <thead>
              <tr>
                <Th>Date</Th><Th>Entry</Th><Th>Factory</Th><Th>Note</Th>
                <Th>Entered by</Th><Th align="right">Amount</Th>
                <Th align="right">Running Total</Th>
              </tr>
            </thead>
            <tbody>
              {ledgerOpening !== 0 && (
                <tr className={GROUP_ROW}>
                  <Td>{from ? fmtDate(from) : "—"}</Td>
                  <Td muted>—</Td>
                  <Td muted>—</Td>
                  <Td bold>Opening brought forward</Td>
                  <Td muted>—</Td>
                  <Td align="right" muted>—</Td>
                  <Td align="right" bold>{fmtRs(ledgerOpening)}</Td>
                </tr>
              )}
              {ledgerRows.map((r) => (
                <tr key={r.entry.id} className={ROW}>
                  <Td>{fmtDate(r.entry.date)}</Td>
                  <Td muted>{r.entry.entryNo}</Td>
                  <Td>{siteName(r.entry.siteId)}</Td>
                  <Td>{r.entry.note || "—"}</Td>
                  <Td muted>{r.entry.enteredBy}</Td>
                  <Td align="right">{fmtRs(r.entry.amount)}</Td>
                  <Td align="right" bold>{fmtRs(r.runningTotal)}</Td>
                </tr>
              ))}
              <tr className={GRAND_ROW}>
                <td className="px-3 py-3" colSpan={5}>
                  TOTAL — {ledgerCat} in period
                </td>
                <td className="px-3 py-3 text-right">{fmtRs(ledgerTotal)}</td>
                <td className="px-3 py-3 text-right">{fmtRs(ledgerOpening + ledgerTotal)}</td>
              </tr>
            </tbody>
          </TableWrap>
        )}
      </div>
    );

    const expenseViewLabel =
      expenseView === "overview" ? "Overview" : expenseView === "daily" ? "Daily Totals" : expenseView === "entries" ? "Entries" : "Category Ledger";
    const expenseFilters: string[] = [];
    if (expenseView === "entries") {
      if (expenseCat !== "all") expenseFilters.push(`Category: ${expenseCat}`);
      if (expenseSite !== "all") expenseFilters.push(`Factory: ${siteName(expenseSite)}`);
    }
    if (expenseView === "ledger") expenseFilters.push(`Category: ${ledgerCat}`);
    const expenseFilterText = expenseFilters.length > 0 ? expenseFilters.join(" · ") : null;
    return {
      title: `Expense Report — ${expenseViewLabel}${expenseFilterText ? ` (${expenseFilterText})` : ""}`,
      summary:
        (expenseFilterText ? `Filtered to ${expenseFilterText}. ` : "") +
        (expenses.length === 0
          ? EMPTY
          : `${periodOpener}, approved factory expenses totalled ${fmtRs(total)} across ${expenses.length} entries${topCat ? `, led by ${topCat.category} at ${fmtRs(topCat.total)} (${fmtPct(topCat.total, total)})` : ""}. That is about ${fmtRs(avgPerDay)} per ${span !== null ? "day in the period" : "active day"}.`),
      kpis: [
        { label: "Total expenses", value: fmtRs(total) },
        { label: "Entries", value: String(expenses.length) },
        {
          label: span !== null ? "Average per day" : "Average per active day",
          value: fmtRs(avgPerDay),
          sub: span !== null ? `${span} days` : `${activeDays} days with expenses`,
        },
        {
          label: "Biggest category",
          value: topCat ? topCat.category : "—",
          sub: topCat ? `${fmtRs(topCat.total)} · ${fmtPct(topCat.total, total)}` : undefined,
        },
      ],
      controls: (
        <>
          <PillToggle
            ariaLabel="Expense view"
            value={expenseView}
            onChange={setExpenseView}
            options={[
              { key: "overview", label: "Overview" },
              { key: "daily", label: "Daily Totals" },
              { key: "entries", label: "Entries" },
              { key: "ledger", label: "Category Ledger" },
            ]}
          />
          {expenseView === "entries" && (
            <>
              <FilterSelect
                label="Category"
                value={expenseCat}
                onChange={setExpenseCat}
                options={[
                  { value: "all", label: "All categories" },
                  ...EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c })),
                ]}
              />
              <FilterSelect
                label="Factory"
                value={expenseSite}
                onChange={setExpenseSite}
                options={[
                  { value: "all", label: "All factories" },
                  ...sites.map((s) => ({ value: s.id, label: s.name })),
                ]}
              />
            </>
          )}
          {expenseView === "ledger" && (
            <FilterSelect
              label="Category"
              value={ledgerCat}
              onChange={(v) => setLedgerCat(v as ExpenseCategory)}
              options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
          )}
        </>
      ),
      body:
        expenses.length === 0 && expenseView !== "ledger" ? (
          <EmptyState text={EMPTY} />
        ) : expenseView === "overview" ? (
          overviewBody
        ) : expenseView === "daily" ? (
          dailyBody
        ) : expenseView === "entries" ? (
          entriesBody
        ) : (
          ledgerBody
        ),
      csvName: `expense-report-${expenseView}${expenseFilterText ? `-${fileSlug(expenseFilterText)}` : ""}.csv`,
      csvRows,
    };
  }

  /* ================================================================== */
  /* 6. Warehouse Stock Report                                           */
  /* ================================================================== */

  function buildWarehouse(): BuiltReport {
    const { rows, totalOpening, totalReceived, totalDispatched, totalBalance, stockedRows, biggest, asAt, siteAgg, itemBalance, sourceLabel, csvRows, siteGroups } = warehouseData(ctx);
    return {
      title: "Warehouse Stock Report",
      summary:
        rows.length === 0
          ? EMPTY
          : `${periodOpener}, warehouses received ${fmtMonds(totalReceived)} Monds and stock out (boiler use) was ${fmtMonds(totalDispatched)} Monds, leaving a closing balance of ${fmtMonds(totalBalance)} Monds as at ${asAt} across ${stockedRows.length} factory stock lines.${biggest && biggest.balance > 0 ? ` The largest stock is ${itemName(biggest.itemId)} at ${siteName(biggest.siteId)} (${fmtMonds(biggest.balance)} Monds).` : ""} Click a row to see its movements.`,
      kpis: [
        { label: "Closing balance", value: `${fmtMonds(totalBalance)} Monds`, sub: `as at ${asAt}` },
        { label: "Received (period)", value: `${fmtMonds(totalReceived)} Monds` },
        { label: "Stock out (period)", value: `${fmtMonds(totalDispatched)} Monds` },
        { label: "Stocks held", value: String(stockedRows.length), sub: "factory–item combinations" },
      ],
      body:
        rows.length === 0 ? (
          <EmptyState text={EMPTY} />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ChartCard title="Received vs stock out by factory (Monds)">
                <GroupedBarChart
                  seriesA="Received"
                  seriesB="Stock out"
                  rows={siteAgg.map((r) => ({
                    label: r.site.name, a: r.received, b: r.dispatched,
                    displayA: fmtMonds(r.received), displayB: fmtMonds(r.dispatched),
                  }))}
                  hint="orange came in from approved loads, blue went out to the boilers."
                />
              </ChartCard>
              <ChartCard title="Closing balance by fuel item (Monds)">
                <BarChart
                  data={itemBalance.map((r) => ({
                    label: r.item.name, value: r.balance, display: `${fmtMonds(r.balance)} Monds`,
                  }))}
                  hint="total stock of each item across all factories."
                />
              </ChartCard>
            </div>
            <TableWrap minWidth="min-w-[860px]">
              <thead>
                <tr>
                  <Th><span className="sr-only">Expand</span></Th>
                  <Th>Factory</Th>
                  <Th>Item</Th>
                  <Th align="right">Opening B/F</Th>
                  <Th align="right">Received</Th>
                  <Th align="right">Stock out</Th>
                  <Th align="right">Balance (Monds)</Th>
                </tr>
              </thead>
              <tbody>
                {siteGroups.map((g) => {
                  const gOpening = sumBy(g.rows, (r) => r.opening);
                  const gReceived = sumBy(g.rows, (r) => r.received);
                  const gDispatched = sumBy(g.rows, (r) => r.dispatched);
                  const gBalance = sumBy(g.rows, (r) => r.balance);
                  return (
                    <Fragment key={g.site.id}>
                      <tr className={GROUP_ROW}>
                        <td colSpan={7} className="px-3 py-2.5 font-extrabold text-gray-900">
                          {g.site.name}
                          <span className="ml-2 text-xs font-bold text-gray-500">Code {g.site.code}</span>
                        </td>
                      </tr>
                      {g.rows.map((r) => {
                        const key = `${r.siteId}|${r.itemId}`;
                        const open = openStock === key;
                        return (
                          <Fragment key={key}>
                            <tr className={ROW}>
                              <td className="px-2 py-1.5 w-11">
                                <DrillButton
                                  open={open}
                                  label={`${open ? "Hide" : "Show"} movements for ${itemName(r.itemId)} at ${g.site.name}`}
                                  onClick={() => setOpenStock(open ? null : key)}
                                />
                              </td>
                              <Td muted>{g.site.name}</Td>
                              <Td bold>{itemName(r.itemId)}</Td>
                              <Td align="right" muted>{fmtMonds(r.opening)}</Td>
                              <Td align="right">{fmtMonds(r.received)}</Td>
                              <Td align="right">{fmtMonds(r.dispatched)}</Td>
                              <Td
                                align="right"
                                bold
                                className={r.balance < 0 ? "text-red-600" : ""}
                              >
                                {fmtMonds(r.balance)}
                              </Td>
                            </tr>
                            {open && (
                              <tr className="bg-orange-50/40 border-b border-gray-200">
                                <td colSpan={7} className="px-4 py-4">
                                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                                    Movements — {itemName(r.itemId)} at {g.site.name}
                                  </h4>
                                  {r.moves.length === 0 ? (
                                    <p className="text-sm text-gray-500">
                                      No movements in this period — balance is carried from opening.
                                    </p>
                                  ) : (
                                    <TableWrap minWidth="min-w-[680px]">
                                      <thead>
                                        <tr>
                                          <Th>Date</Th><Th>Type</Th><Th>Source</Th>
                                          <Th>Note</Th><Th>Entered by</Th>
                                          <Th align="right">Qty (Monds)</Th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {r.opening !== 0 && (
                                          <tr className={GROUP_ROW}>
                                            <Td>{from ? fmtDate(from) : "—"}</Td>
                                            <Td muted>—</Td>
                                            <Td muted>—</Td>
                                            <Td bold>Opening brought forward</Td>
                                            <Td muted>—</Td>
                                            <Td align="right" bold>{fmtMonds(r.opening)}</Td>
                                          </tr>
                                        )}
                                        {r.moves.map((m) => (
                                          <tr key={m.id} className={ROW}>
                                            <Td>{fmtDate(m.date)}</Td>
                                            <Td>
                                              <span
                                                className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold ${
                                                  m.type === "in"
                                                    ? "bg-emerald-50 text-emerald-700"
                                                    : "bg-sky-50 text-sky-700"
                                                }`}
                                              >
                                                {m.type === "in" ? "In" : "Out"}
                                              </span>
                                            </Td>
                                            <Td>{sourceLabel(m)}</Td>
                                            <Td muted>{m.note || "—"}</Td>
                                            <Td muted>{m.enteredBy}</Td>
                                            <Td align="right" bold>
                                              {m.type === "in" ? "+" : "−"} {fmtMonds(m.qtyMonds)}
                                            </Td>
                                          </tr>
                                        ))}
                                        <tr className={SUBTOTAL_ROW}>
                                          <Td colSpan={5}>Closing balance</Td>
                                          <Td align="right">{fmtMonds(r.balance)}</Td>
                                        </tr>
                                      </tbody>
                                    </TableWrap>
                                  )}
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                      <tr className={SUBTOTAL_ROW}>
                        <td className="px-3 py-2.5" />
                        <Td colSpan={2}>Subtotal — {g.site.name}</Td>
                        <Td align="right">{fmtMonds(gOpening)}</Td>
                        <Td align="right">{fmtMonds(gReceived)}</Td>
                        <Td align="right">{fmtMonds(gDispatched)}</Td>
                        <Td align="right">{fmtMonds(gBalance)}</Td>
                      </tr>
                    </Fragment>
                  );
                })}
                <tr className={GRAND_ROW}>
                  <td className="px-3 py-3" />
                  <td className="px-3 py-3" colSpan={2}>GRAND TOTAL</td>
                  <td className="px-3 py-3 text-right">{fmtMonds(totalOpening)}</td>
                  <td className="px-3 py-3 text-right">{fmtMonds(totalReceived)}</td>
                  <td className="px-3 py-3 text-right">{fmtMonds(totalDispatched)}</td>
                  <td className="px-3 py-3 text-right">{fmtMonds(totalBalance)}</td>
                </tr>
              </tbody>
            </TableWrap>
            <p className="text-xs text-gray-400">
              Balance = Opening B/F + received − stock out. Received is approved fuel loads stocked in;
              stock out is boiler use and other out-entries. On “All” the balance is the current warehouse stock.
            </p>
          </div>
        ),
      csvName: "warehouse-stock-report.csv",
      csvRows,
    };
  }

  /* ================================================================== */
  /* 7. Steam Report                                                     */
  /* ================================================================== */

  function buildSteam(): BuiltReport {
    const { totalTons, totalValue, factoryRows, shiftRows, dailyRows, span, avgTonsPerDay, topFactory, topShift, csvRows } = steamData(ctx);
    return {
      title: "Steam Report",
      summary:
        steam.length === 0
          ? EMPTY
          : `${periodOpener}, ${fmtTons(totalTons)} of steam was sold for ${fmtRs(totalValue)} across ${steam.length} approved entries (average ${totalTons > 0 ? fmtRs(totalValue / totalTons) : "—"} per ton).${topFactory ? ` ${topFactory.site.name} took the most (${fmtTons(topFactory.tons)}, ${fmtRs(topFactory.value)}).` : ""}${topShift && topShift.tons > 0 ? ` The ${topShift.shift} shift produced the most steam (${fmtPct(topShift.tons, totalTons)} of tons).` : ""}`,
      kpis: [
        { label: "Steam sold", value: fmtTons(totalTons) },
        { label: "Steam value", value: fmtRs(totalValue) },
        { label: "Approved entries", value: String(steam.length) },
        {
          label: span !== null ? "Average tons / day" : "Average tons / active day",
          value: fmtNum(avgTonsPerDay, 1),
          sub: totalTons > 0 ? `avg ${fmtRs(totalValue / totalTons)} / ton` : undefined,
        },
      ],
      body:
        steam.length === 0 ? (
          <EmptyState text={EMPTY} />
        ) : (
          <div className="space-y-4">
            <ChartCard title="Daily steam trend (tons)">
              <LineChart
                data={dailyRows.map((d) => ({
                  label: fmtDateShort(d.date), value: d.tons, display: fmtTons(d.tons),
                }))}
                hint="each dot is one day's approved steam sold — a steady line means steady production."
              />
            </ChartCard>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ChartCard title="Steam value by factory">
                <BarChart
                  data={factoryRows.map((r) => ({
                    label: r.site.name, value: r.value, display: fmtRs(r.value),
                  }))}
                  hint="the longest bar is the factory buying the most steam."
                />
              </ChartCard>
              <ChartCard title="Steam tons by shift">
                <DonutChart
                  data={shiftRows.map((r) => ({
                    label: r.shift, value: r.tons, display: fmtTons(r.tons),
                  }))}
                  centreLabel={fmtTons(totalTons)}
                  hint="each slice is one shift's share of total tons."
                />
              </ChartCard>
            </div>

            <div>
              <h3 className="text-sm font-bold text-gray-900 font-[family-name:var(--font-display)] mb-2">
                By factory
              </h3>
              <TableWrap minWidth="min-w-[820px]">
                <thead>
                  <tr>
                    <Th><span className="sr-only">Expand</span></Th>
                    <Th>Factory</Th>
                    <Th align="right">Entries</Th>
                    <Th align="right">Steam (Tons)</Th>
                    <Th align="right">Avg Rate / Ton</Th>
                    <Th align="right">Value</Th>
                    <Th align="right">Share</Th>
                  </tr>
                </thead>
                <tbody>
                  {factoryRows.map((r) => {
                    const open = openSteamSite === r.site.id;
                    return (
                      <Fragment key={r.site.id}>
                        <tr className={ROW}>
                          <td className="px-2 py-1.5 w-11">
                            <DrillButton
                              open={open}
                              label={`${open ? "Hide" : "Show"} steam entries for ${r.site.name}`}
                              onClick={() => setOpenSteamSite(open ? null : r.site.id)}
                            />
                          </td>
                          <Td bold>
                            {r.site.name}
                            <span className="block text-xs font-medium text-gray-400">
                              Code {r.site.code} · {r.site.city}
                            </span>
                          </Td>
                          <Td align="right">{r.entries.length}</Td>
                          <Td align="right">{fmtNum(r.tons)}</Td>
                          <Td align="right" muted>{r.tons > 0 ? fmtRs(r.value / r.tons) : "—"}</Td>
                          <Td align="right" bold>{fmtRs(r.value)}</Td>
                          <Td align="right" muted>{fmtPct(r.value, totalValue)}</Td>
                        </tr>
                        {open && (
                          <tr className="bg-orange-50/40 border-b border-gray-200">
                            <td colSpan={7} className="px-4 py-4">
                              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                                Steam entries — {r.site.name}
                              </h4>
                              <TableWrap minWidth="min-w-[700px]">
                                <thead>
                                  <tr>
                                    <Th>Date</Th><Th>Entry</Th><Th>Shift</Th><Th>Boiler</Th>
                                    <Th>Voucher</Th><Th align="right">Tons</Th>
                                    <Th align="right">Rate / Ton</Th><Th align="right">Value</Th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {r.entries.map((e: SteamEntry) => (
                                    <tr key={e.id} className={ROW}>
                                      <Td>{fmtDate(e.date)}</Td>
                                      <Td muted>{e.entryNo}</Td>
                                      <Td>{e.shift}</Td>
                                      <Td muted>{e.boilerId ? (boilerById.get(e.boilerId)?.code ?? "—") : "—"}</Td>
                                      <Td muted>{e.voucherNo ?? "—"}</Td>
                                      <Td align="right">{fmtNum(e.tons)}</Td>
                                      <Td align="right">{e.ratePerTon !== null ? fmtRs(e.ratePerTon) : "—"}</Td>
                                      <Td align="right" bold>{fmtRs(steamAmount(e))}</Td>
                                    </tr>
                                  ))}
                                  <tr className={SUBTOTAL_ROW}>
                                    <Td colSpan={5}>Total — {r.entries.length} entries</Td>
                                    <Td align="right">{fmtNum(r.tons)}</Td>
                                    <Td align="right">{r.tons > 0 ? fmtRs(r.value / r.tons) : "—"}</Td>
                                    <Td align="right">{fmtRs(r.value)}</Td>
                                  </tr>
                                </tbody>
                              </TableWrap>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                  <tr className={GRAND_ROW}>
                    <td className="px-3 py-3" />
                    <td className="px-3 py-3">TOTAL</td>
                    <td className="px-3 py-3 text-right">{steam.length}</td>
                    <td className="px-3 py-3 text-right">{fmtNum(totalTons)}</td>
                    <td className="px-3 py-3 text-right">
                      {totalTons > 0 ? fmtRs(totalValue / totalTons) : "—"}
                    </td>
                    <td className="px-3 py-3 text-right">{fmtRs(totalValue)}</td>
                    <td className="px-3 py-3 text-right">100%</td>
                  </tr>
                </tbody>
              </TableWrap>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
              <div>
                <h3 className="text-sm font-bold text-gray-900 font-[family-name:var(--font-display)] mb-2">
                  By shift
                </h3>
                <TableWrap minWidth="min-w-[460px]">
                  <thead>
                    <tr>
                      <Th>Shift</Th><Th align="right">Entries</Th>
                      <Th align="right">Steam (Tons)</Th><Th align="right">Value</Th>
                      <Th align="right">Share of Tons</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {shiftRows.map((r) => (
                      <tr key={r.shift} className={ROW}>
                        <Td bold>{r.shift}</Td>
                        <Td align="right">{r.count}</Td>
                        <Td align="right">{fmtNum(r.tons)}</Td>
                        <Td align="right" bold>{fmtRs(r.value)}</Td>
                        <Td align="right" muted>{fmtPct(r.tons, totalTons)}</Td>
                      </tr>
                    ))}
                    <tr className={GRAND_ROW}>
                      <td className="px-3 py-3">TOTAL</td>
                      <td className="px-3 py-3 text-right">{steam.length}</td>
                      <td className="px-3 py-3 text-right">{fmtNum(totalTons)}</td>
                      <td className="px-3 py-3 text-right">{fmtRs(totalValue)}</td>
                      <td className="px-3 py-3 text-right">100%</td>
                    </tr>
                  </tbody>
                </TableWrap>
              </div>
              <div>
                <h3 className="text-sm font-bold text-gray-900 font-[family-name:var(--font-display)] mb-2">
                  Daily totals
                </h3>
                <TableWrap minWidth="min-w-[460px]">
                  <thead>
                    <tr>
                      <Th>Date</Th><Th align="right">Entries</Th>
                      <Th align="right">Steam (Tons)</Th><Th align="right">Value</Th>
                      <Th align="right">Cumulative Tons</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {dailyRows.map((d) => (
                      <tr key={d.date} className={ROW}>
                        <Td>{fmtDate(d.date)}</Td>
                        <Td align="right">{d.count}</Td>
                        <Td align="right" bold={d.tons > 0} muted={d.tons === 0}>{fmtNum(d.tons)}</Td>
                        <Td align="right">{fmtRs(d.value)}</Td>
                        <Td align="right" muted>{fmtNum(d.cumulativeTons)}</Td>
                      </tr>
                    ))}
                    <tr className={GRAND_ROW}>
                      <td className="px-3 py-3">TOTAL</td>
                      <td className="px-3 py-3 text-right">{steam.length}</td>
                      <td className="px-3 py-3 text-right">{fmtNum(totalTons)}</td>
                      <td className="px-3 py-3 text-right">{fmtRs(totalValue)}</td>
                      <td className="px-3 py-3" />
                    </tr>
                  </tbody>
                </TableWrap>
              </div>
            </div>
          </div>
        ),
      csvName: "steam-report.csv",
      csvRows,
    };
  }

  /* ================================================================== */
  /* 8. Payments & Receipts (cheque register)                            */
  /* ================================================================== */

  function buildPayments(): BuiltReport {
    const { kindLabel, filtered, totalIn, totalOut, net, chequeCount, accountRows, kindRows, csvRows } = paymentData(ctx, payKind, payAccount);
    const payKindLabel =
      payKind === "vendor_payment" ? "Vendor payments" : payKind === "client_receipt" ? "Client receipts" : payKind === "other" ? "Other in / out" : null;
    const payFilters: string[] = [];
    if (payKindLabel) payFilters.push(`Type: ${payKindLabel}`);
    if (payAccount !== "all") payFilters.push(`Account: ${accountName(payAccount)}`);
    const payFilterText = payFilters.length > 0 ? payFilters.join(" · ") : null;
    return {
      title: `Payments & Receipts — Cheque Register${payFilterText ? ` (${payFilterText})` : ""}`,
      summary:
        (payFilterText ? `Filtered to ${payFilterText}. ` : "") +
        (filtered.length === 0
          ? "No payments or receipts match these filters in this period."
          : `${periodOpener}, ${filtered.length} money movement${filtered.length === 1 ? "" : "s"} ${filtered.length === 1 ? "was" : "were"} recorded (${chequeCount} by cheque): ${fmtRs(totalIn)} came in and ${fmtRs(totalOut)} went out, a net of ${net >= 0 ? fmtRs(net) + " in" : fmtRs(-net) + " out"}.`),
      kpis: [
        { label: "Money in", value: fmtRs(totalIn), sub: "receipts" },
        { label: "Money out", value: fmtRs(totalOut), sub: "payments" },
        { label: "Net movement", value: net >= 0 ? `${fmtRs(net)} in` : `${fmtRs(-net)} out` },
        { label: "Entries", value: String(filtered.length), sub: `${chequeCount} by cheque` },
      ],
      controls: (
        <>
          <FilterSelect
            label="Type"
            value={payKind}
            onChange={setPayKind}
            options={[
              { value: "all", label: "All movements" },
              { value: "vendor_payment", label: "Vendor payments" },
              { value: "client_receipt", label: "Client receipts" },
              { value: "other", label: "Other in / out" },
            ]}
          />
          <FilterSelect
            label="Account"
            value={payAccount}
            onChange={setPayAccount}
            options={[
              { value: "all", label: "All accounts" },
              ...accounts.map((a) => ({ value: a.id, label: a.name })),
            ]}
          />
        </>
      ),
      body:
        filtered.length === 0 ? (
          <EmptyState text="No payments or receipts match these filters in this period." />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ChartCard title="Money in vs out by account">
                <GroupedBarChart
                  seriesA="Money in"
                  seriesB="Money out"
                  rows={accountRows.map((r) => ({
                    label: r.account.name, a: r.moneyIn, b: r.moneyOut,
                    displayA: fmtRs(r.moneyIn), displayB: fmtRs(r.moneyOut),
                  }))}
                  hint="orange came into the account, blue went out of it."
                />
              </ChartCard>
              <ChartCard title="Totals by type">
                <BarChart
                  data={kindRows.map((r) => ({
                    label: `${r.label} (${r.count})`, value: r.total, display: fmtRs(r.total),
                  }))}
                  hint="where the money moved, grouped by movement type."
                />
              </ChartCard>
            </div>
            <TableWrap minWidth="min-w-[1020px]">
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Voucher</Th>
                  <Th>Vendor / Client</Th>
                  <Th>Type</Th>
                  <Th>Cheque No</Th>
                  <Th>Account</Th>
                  <Th align="right">Money In</Th>
                  <Th align="right">Money Out</Th>
                  <Th>Note</Th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const moneyIn = isMoneyIn(p);
                  const account = accountById.get(p.accountId);
                  return (
                    <tr key={p.id} className={ROW}>
                      <Td>{fmtDate(p.date)}</Td>
                      <Td muted>{p.voucherNo}</Td>
                      <Td bold>{p.partyName}</Td>
                      <Td>
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold ${
                            moneyIn ? "bg-emerald-50 text-emerald-700" : "bg-orange-50 text-[#CC5200]"
                          }`}
                        >
                          {kindLabel(p)}
                        </span>
                      </Td>
                      <Td>{p.chequeNo ?? (account?.kind === "cash" ? "Cash" : "—")}</Td>
                      <Td>{accountName(p.accountId)}</Td>
                      <Td align="right" bold={moneyIn} muted={!moneyIn}>
                        {moneyIn ? fmtRs(p.amount) : "—"}
                      </Td>
                      <Td align="right" bold={!moneyIn} muted={moneyIn}>
                        {moneyIn ? "—" : fmtRs(p.amount)}
                      </Td>
                      <Td muted>{p.note || "—"}</Td>
                    </tr>
                  );
                })}
                <tr className={GRAND_ROW}>
                  <td className="px-3 py-3" colSpan={6}>
                    TOTAL — {filtered.length} entries
                  </td>
                  <td className="px-3 py-3 text-right">{fmtRs(totalIn)}</td>
                  <td className="px-3 py-3 text-right">{fmtRs(totalOut)}</td>
                  <td className="px-3 py-3 text-right">
                    Net {net >= 0 ? `${fmtRs(net)} in` : `${fmtRs(-net)} out`}
                  </td>
                </tr>
              </tbody>
            </TableWrap>
            <p className="text-xs text-gray-400">
              Vendor payments carry CP vouchers and client receipts CR vouchers, matching the vendor and
              client ledgers. Cash movements show “Cash” instead of a cheque number.
            </p>
          </div>
        ),
      csvName: `payments-receipts-register${payFilterText ? `-${fileSlug(payFilterText)}` : ""}.csv`,
      csvRows,
    };
  }

  /* ---------------- Build selected report + card headlines ---------------- */

  const report: BuiltReport =
    selected === "raw"
      ? buildRaw()
      : selected === "vendors"
        ? buildVendors()
        : selected === "factories"
          ? buildFactories()
          : selected === "matrix"
            ? buildMatrix()
            : selected === "expenses"
              ? buildExpenses()
              : selected === "warehouse"
                ? buildWarehouse()
                : selected === "steam"
                  ? buildSteam()
                  : buildPayments();

  const headlines = headlinesData(ctx);

  function selectReport(id: ReportId) {
    setSelected(id);
    window.setTimeout(() => {
      document.getElementById("report-view")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }

  const pendingNote =
    pendingTotal > 0
      ? `${pendingTotal} pending ${pendingTotal === 1 ? "entry is" : "entries are"} not included: ${pendingFuel} fuel load${pendingFuel === 1 ? "" : "s"}, ${pendingSteam} steam, ${pendingExpenses} expense${pendingExpenses === 1 ? "" : "s"} awaiting approval in this period.`
      : "All entries in this period are approved — nothing is pending.";

  /* ---------------- Render ---------------- */

  return (
    <div className="space-y-6 min-w-0">
      {/* Header */}
      <div className="no-print">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-900 font-[family-name:var(--font-display)]">
          Reports
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          Eight reports worked out live from your approved fuel loads, steam sales, expenses, payments and
          warehouse stock. Pick a period, then a report — every total foots back to the ledgers.
        </p>
      </div>

      {/* Period + actions toolbar */}
      <div className="no-print bg-white rounded-3xl border border-gray-200 card-shadow p-4 sm:p-5">
        <div className="flex flex-col xl:flex-row xl:items-center gap-4">
          <PillToggle
            ariaLabel="Period preset"
            // "custom" matches no preset option, so no pill is highlighted.
            value={preset as Exclude<PresetKey, "custom">}
            onChange={(p) => applyPreset(p)}
            options={PRESETS}
          />
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-600">
              From
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(e) => {
                  const v = e.target.value;
                  setFrom(v);
                  // Never allow an inverted range: pull the other bound along.
                  if (v && to && v > to) setTo(v);
                  setPreset("custom");
                }}
                className="min-h-[44px] px-3 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-800 focus:outline-none focus:border-[#FF6600]"
              />
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-600">
              To
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => {
                  const v = e.target.value;
                  setTo(v);
                  if (v && from && v < from) setFrom(v);
                  setPreset("custom");
                }}
                className="min-h-[44px] px-3 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-800 focus:outline-none focus:border-[#FF6600]"
              />
            </label>
            <span className="text-sm font-bold text-gray-800">{periodText}</span>
            {preset === "custom" && (
              <span className="inline-flex px-2.5 py-1 rounded-full bg-orange-50 text-xs font-bold text-[#CC5200]">
                Custom range
              </span>
            )}
          </div>
          <div className="flex gap-2 xl:ml-auto">
            <button
              type="button"
              onClick={() => downloadCsv(report.csvName, report.csvRows)}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-full text-sm font-bold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
            >
              <Download className="w-4 h-4" /> CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-full text-sm font-bold text-white bg-[#FF6600] hover:bg-[#E65C00] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
            >
              <Printer className="w-4 h-4" /> Print / PDF
            </button>
          </div>
        </div>
        <p className="mt-3 flex items-start gap-2 text-xs text-gray-500">
          <Info className="w-4 h-4 shrink-0 text-[#FF6600]" />
          <span>
            Approved data only. {pendingNote}
          </span>
        </p>
      </div>

      {/* Report switcher */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {REPORTS.map((meta) => {
          const Icon = meta.icon;
          const isActive = selected === meta.id;
          const h = headlines[meta.id];
          return (
            <button
              key={meta.id}
              type="button"
              onClick={() => selectReport(meta.id)}
              aria-pressed={isActive}
              className={`text-left bg-white rounded-3xl border p-5 card-shadow transition-all hover:border-[#FF6600] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] min-w-0 ${
                isActive ? "border-[#FF6600] ring-1 ring-[#FF6600]" : "border-gray-200"
              }`}
            >
              <span className={`w-11 h-11 rounded-2xl border flex items-center justify-center ${meta.tint}`}>
                <Icon className="w-5 h-5" />
              </span>
              <span className="block mt-3 font-bold text-gray-900 font-[family-name:var(--font-display)] leading-snug">
                {meta.question}
              </span>
              <span className="block mt-1 text-xs text-gray-500 leading-relaxed">{meta.desc}</span>
              <span className="block mt-3 text-xl font-extrabold text-gray-900 leading-tight break-words tabular-nums">
                {h.headline}
              </span>
              <span className="block text-xs text-gray-500">{h.sub}</span>
              <span className="mt-2 inline-flex items-center min-h-[44px] text-sm font-bold text-[#FF6600]">
                {isActive ? "Viewing below ↓" : "Open report →"}
              </span>
            </button>
          );
        })}
      </div>

      {/* Report view (print area) */}
      <section id="report-view" className="print-area space-y-4 scroll-mt-4">
        {/* Print-only letterhead */}
        <div className="hidden print:block border-b-2 border-black pb-3 mb-2">
          <div className="text-lg font-extrabold">{companyName}</div>
          <div className="text-base font-bold">{report.title}</div>
          <div className="text-sm">
            Period: {periodText} · Generated {fmtDate(isoOf(new Date()))} · Approved data only. {pendingNote}
          </div>
        </div>

        <div className="no-print flex flex-col gap-1">
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-gray-900 font-[family-name:var(--font-display)]">
            {report.title}
          </h2>
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">{periodText}</p>
        </div>

        <p className="text-sm sm:text-base text-gray-700 leading-relaxed bg-orange-50/60 border border-orange-100 rounded-3xl px-5 py-4 print:bg-white print:border-gray-300">
          {report.summary}
        </p>

        <KpiTiles kpis={report.kpis} />

        {report.controls && (
          <div className="no-print flex flex-wrap items-center gap-3">{report.controls}</div>
        )}

        {report.body}

        <p className="hidden print:block text-xs text-gray-600 pt-2 border-t border-gray-300">
          {companyName} — {report.title} — {periodText}. Totals are computed from approved entries only and
          foot to the vendor, client and warehouse records.
        </p>
      </section>
    </div>
  );
}
