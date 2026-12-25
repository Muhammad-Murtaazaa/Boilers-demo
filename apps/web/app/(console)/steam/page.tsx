"use client";

/**
 * Steam Log — bio-steam sold to factory clients, by site / boiler / shift.
 * Approved entries (SV voucher) debit the client ledger at tons × rate.
 * Admin entries here are created pending and priced + approved in
 * /approvals (rate prefilled from the site's steam rate there).
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Gauge,
  Search,
  Printer,
  Download,
  Plus,
  X,
  Clock,
  CheckCircle2,
  XCircle,
  Flame,
  Factory,
  Sunrise,
  Sunset,
  MoonStar,
} from "lucide-react";
import { DemoStore } from "../../demo-store";
import type { Boiler, Site, SteamEntry } from "../../demo-store";
import Modal from "../_components/Modal";

type Shift = SteamEntry["shift"];
const SHIFTS: Shift[] = ["Morning", "Evening", "Night"];

const SHIFT_ICONS: Record<Shift, typeof Sunrise> = {
  Morning: Sunrise,
  Evening: Sunset,
  Night: MoonStar,
};

const rs0 = (n: number): string =>
  n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
const rs2 = (n: number): string =>
  n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tons2 = (n: number): string =>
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

interface SteamFormState {
  date: string;
  siteId: string;
  boilerId: string;
  shift: Shift;
  tons: string;
}

function StatusBadge({ status }: { status: SteamEntry["status"] }) {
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

export default function SteamPage() {
  const [mounted, setMounted] = useState(false);
  const [, setTick] = useState(0);

  const [siteFilter, setSiteFilter] = useState("all");
  const [shiftFilter, setShiftFilter] = useState<"all" | Shift>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | SteamEntry["status"]>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<SteamFormState | null>(null);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setMounted(true);
    return DemoStore.subscribe(() => setTick((t) => t + 1));
  }, []);

  const sites: Site[] = mounted ? DemoStore.getSites() : [];
  const boilers: Boiler[] = mounted ? DemoStore.getBoilers() : [];
  const entries: SteamEntry[] = mounted ? DemoStore.getSteamEntries() : [];
  const pending = mounted ? DemoStore.pendingSteamEntries() : [];
  const activeUser = mounted ? DemoStore.getActiveUser() : null;

  const siteName = (id: string) => sites.find((s) => s.id === id)?.name ?? id;
  const boilerLabel = (id: string | null) => {
    if (!id) return "—";
    const boiler = boilers.find((b) => b.id === id);
    return boiler ? `${boiler.code} · ${boiler.model}` : id;
  };

  // Shift tiles must not self-filter to zero (audit D-25): tiles derive from
  // rows filtered by everything EXCEPT shift; the table applies shift too.
  const filteredNoShift = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries
      .filter((e) => siteFilter === "all" || e.siteId === siteFilter)
      .filter((e) => statusFilter === "all" || e.status === statusFilter)
      .filter((e) => !from || e.date >= from)
      .filter((e) => !to || e.date <= to)
      .filter(
        (e) =>
          !q ||
          e.entryNo.toLowerCase().includes(q) ||
          e.enteredBy.toLowerCase().includes(q) ||
          siteName(e.siteId).toLowerCase().includes(q) ||
          (e.voucherNo ?? "").toLowerCase().includes(q)
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [entries, siteFilter, statusFilter, from, to, search, sites]);

  const filtered = useMemo(
    () =>
      shiftFilter === "all"
        ? filteredNoShift
        : filteredNoShift.filter((e) => e.shift === shiftFilter),
    [filteredNoShift, shiftFilter]
  );

  const approvedShown = filtered.filter((e) => e.status === "approved");
  const totalTons = approvedShown.reduce((s, e) => s + e.tons, 0);
  const totalAmount = approvedShown.reduce((s, e) => s + (e.amount ?? 0), 0);

  /** Totals by site × shift (approved, current filters). */
  const siteShiftSummary = useMemo(() => {
    const map = new Map<string, { siteId: string; shift: Shift; tons: number; amount: number; count: number }>();
    for (const e of approvedShown) {
      const key = `${e.siteId}|${e.shift}`;
      const row = map.get(key) ?? { siteId: e.siteId, shift: e.shift, tons: 0, amount: 0, count: 0 };
      row.tons += e.tons;
      row.amount += e.amount ?? 0;
      row.count += 1;
      map.set(key, row);
    }
    return [...map.values()].sort(
      (a, b) =>
        siteName(a.siteId).localeCompare(siteName(b.siteId)) ||
        SHIFTS.indexOf(a.shift) - SHIFTS.indexOf(b.shift)
    );
  }, [approvedShown, sites]);

  const shiftTotals = useMemo(
    () =>
      SHIFTS.map((shift) => {
        const rows = filteredNoShift.filter(
          (e) => e.status === "approved" && e.shift === shift
        );
        return {
          shift,
          tons: rows.reduce((s, e) => s + e.tons, 0),
          amount: rows.reduce((s, e) => s + (e.amount ?? 0), 0),
          count: rows.length,
        };
      }),
    [filteredNoShift]
  );

  if (!mounted) {
    return <div className="py-16 text-center text-sm text-gray-500">Loading steam log…</div>;
  }

  const openForm = () => {
    const siteId = siteFilter !== "all" ? siteFilter : sites[0]?.id ?? "";
    setFormError("");
    setForm({
      date: todayIso(),
      siteId,
      boilerId: boilers.find((b) => b.siteId === siteId)?.id ?? "",
      shift: shiftFilter !== "all" ? shiftFilter : "Morning",
      tons: "",
    });
  };

  const formSite = form ? sites.find((s) => s.id === form.siteId) ?? null : null;
  const formBoilers = form ? boilers.filter((b) => b.siteId === form.siteId) : [];

  const submitForm = () => {
    if (!form) return;
    const tons = Number(form.tons);
    if (!form.date) return setFormError("Choose the date.");
    if (!form.siteId) return setFormError("Choose the factory.");
    if (!Number.isFinite(tons) || tons <= 0)
      return setFormError("Enter the steam quantity in tons (more than zero).");

    const saved = DemoStore.addSteamEntry({
      date: form.date,
      siteId: form.siteId,
      boilerId: form.boilerId || null,
      shift: form.shift,
      tons,
      enteredBy: activeUser?.name ?? "Unknown",
      enteredVia: "admin",
    });
    if (!saved) return setFormError("Could not save — the factory may be inactive, or the boiler does not belong to that factory. Please check the details and try again.");
    setForm(null);
    setNotice(
      `Steam entry ${saved.entryNo} saved as pending — ${tons2(saved.tons)} tons, ${saved.shift} shift at ${siteName(saved.siteId)}. Approve it in Approvals to charge the factory's ledger (SV — steam sale — voucher).`
    );
  };

  const exportCsv = () => {
    downloadCsv("steam-log.csv", [
      ["Entry No", "Date", "Factory", "Boiler", "Shift", "Tons", "Rate / Ton (Rs.)", "Amount (Rs.)", "Voucher", "Status", "Entered by", "Via"],
      ...filtered.map((e) => [
        e.entryNo,
        dmy(e.date),
        siteName(e.siteId),
        boilerLabel(e.boilerId),
        e.shift,
        tons2(e.tons),
        e.ratePerTon === null ? "" : rs2(e.ratePerTon),
        e.amount === null ? "" : rs2(e.amount),
        e.voucherNo ?? "",
        e.status,
        e.enteredBy,
        e.enteredVia === "app" ? "Field App" : "Office",
      ]),
      [],
      ["", "", "", "", "Approved Total (shown)", tons2(totalTons), "", rs2(totalAmount), "", "", "", ""],
    ]);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2">
            <Gauge className="w-6 h-6 text-[#FF6600]" /> Steam Log
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Steam supplied to factories by shift. Approved entries are charged to the
            factory&apos;s ledger (SV — steam sale — voucher).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={openForm}
            className="inline-flex items-center gap-1.5 px-4 min-h-[44px] text-sm font-bold text-white bg-[#FF6600] hover:bg-[#E65C00] rounded-xl transition-colors"
          >
            <Plus className="w-4 h-4" /> Add Steam Entry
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
          {pending.length} steam entr{pending.length === 1 ? "y" : "ies"} pending approval (
          {tons2(pending.reduce((s, e) => s + e.tons, 0))} tons) — price and approve in Approvals →
        </Link>
      )}

      {/* KPI tiles */}
      <div className="no-print grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-white rounded-2xl border border-gray-200 card-shadow p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
            <Flame className="w-4 h-4 text-[#FF6600]" /> Steam Supplied
          </p>
          <p className="text-xl font-black text-gray-900 font-mono tracking-tight mt-1.5">
            {tons2(totalTons)} tons
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">{approvedShown.length} approved entries shown</p>
        </div>
        <div className="bg-[#FFF4ED] rounded-2xl border border-[#FF6600] card-shadow p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#E65C00]">
            <Gauge className="w-4 h-4" /> Sale Value
          </p>
          <p className="text-xl font-black text-gray-900 font-mono tracking-tight mt-1.5">
            Rs. {rs0(totalAmount)}
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">
            avg Rs. {totalTons > 0 ? rs0(totalAmount / totalTons) : "0"} / ton
          </p>
        </div>
        {shiftTotals.map(({ shift, tons, amount, count }) => {
          const Icon = SHIFT_ICONS[shift];
          const active = shiftFilter === shift;
          return (
            <button
              key={shift}
              aria-pressed={active}
              title={active ? `Showing ${shift} only — tap to show all shifts` : `Filter to ${shift} shift`}
              onClick={() => setShiftFilter(active ? "all" : shift)}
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
                <Icon className="w-4 h-4 text-[#FF6600]" /> {shift}
              </p>
              <p className="text-xl font-black font-mono tracking-tight mt-1.5">{tons2(tons)} tons</p>
              <p className={`text-[11px] mt-0.5 ${active ? "text-gray-400" : "text-gray-400"}`}>
                Rs. {rs0(amount)} · {count} entries{active ? " · filtering" : ""}
              </p>
            </button>
          );
        })}
        <div className="bg-white rounded-2xl border border-gray-200 card-shadow p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
            <Clock className="w-4 h-4 text-[#FF6600]" /> Pending
          </p>
          <p className="text-xl font-black text-gray-900 font-mono tracking-tight mt-1.5">
            {pending.length}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {tons2(pending.reduce((s, e) => s + e.tons, 0))} tons awaiting approval (all factories/dates)
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="no-print bg-white rounded-2xl border border-gray-200 card-shadow p-4 flex flex-wrap items-end gap-3">
        <div>
          <label className={labelCls} htmlFor="steam-site">Factory</label>
          <select id="steam-site" value={siteFilter} onChange={(e) => setSiteFilter(e.target.value)} className={filterCls}>
            <option value="all">All factories</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="steam-shift">Shift</label>
          <select
            id="steam-shift"
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value as "all" | Shift)}
            className={filterCls}
          >
            <option value="all">All shifts</option>
            {SHIFTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="steam-status">Status</label>
          <select
            id="steam-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | SteamEntry["status"])}
            className={filterCls}
          >
            <option value="all">All statuses</option>
            <option value="approved">Approved</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="steam-from">From</label>
          <input
            id="steam-from"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(e) => setFrom(e.target.value)}
            className={filterCls}
          />
        </div>
        <div>
          <label className={labelCls} htmlFor="steam-to">To</label>
          <input
            id="steam-to"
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
            aria-label="Search steam entries"
            placeholder="Search entry no, voucher, site, entered by…"
            className="w-full pl-9 pr-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#FF6600] min-h-[44px]"
          />
        </div>
      </div>

      <div className="grid xl:grid-cols-[1fr_380px] gap-5 items-start">
        {/* Steam log table */}
        <div className="print-area bg-white rounded-2xl border border-gray-200 card-shadow overflow-hidden min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-gray-100">
            <h2 className="text-base font-black text-gray-900 flex items-center gap-2">
              <Factory className="w-5 h-5 text-[#FF6600]" /> Steam Entries
            </h2>
            <span className="text-xs text-gray-500">
              {filtered.length} shown · approved{" "}
              <span className="font-mono font-bold text-gray-900">
                {tons2(totalTons)} tons / Rs. {rs0(totalAmount)}
              </span>
            </span>
          </div>
          <div className="overflow-x-auto max-h-[680px] overflow-y-auto">
            <table className="w-full text-left text-xs min-w-[920px]">
              <thead className="sticky top-0 bg-gray-50 z-10">
                <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500">
                  <th scope="col" className="py-3 px-4 font-bold whitespace-nowrap">Date</th>
                  <th scope="col" className="py-3 px-4 font-bold">Factory</th>
                  <th scope="col" className="py-3 px-4 font-bold">Boiler</th>
                  <th scope="col" className="py-3 px-4 font-bold">Shift</th>
                  <th scope="col" className="py-3 px-4 font-bold text-right">Tons</th>
                  <th scope="col" className="py-3 px-4 font-bold text-right whitespace-nowrap">Rate / Ton</th>
                  <th scope="col" className="py-3 px-4 font-bold text-right">Amount</th>
                  <th scope="col" className="py-3 px-4 font-bold">Voucher</th>
                  <th scope="col" className="py-3 px-4 font-bold">Status</th>
                  <th scope="col" className="py-3 px-4 font-bold">Entered by</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((e, idx) => {
                  const Icon = SHIFT_ICONS[e.shift];
                  return (
                    <tr
                      key={e.id}
                      className={`${idx % 2 === 1 ? "bg-gray-50/60" : ""} ${e.status === "rejected" ? "opacity-60" : ""}`}
                    >
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono text-gray-700">
                        {dmy(e.date)}
                        <span className="block text-[10px] text-gray-400">{e.entryNo}</span>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-gray-900">{siteName(e.siteId)}</td>
                      <td className="py-2.5 px-4 text-gray-700">{boilerLabel(e.boilerId)}</td>
                      <td className="py-2.5 px-4">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-bold rounded-full bg-gray-100 text-gray-700">
                          <Icon className="w-3.5 h-3.5 text-[#FF6600]" /> {e.shift}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-gray-900">
                        {tons2(e.tons)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-gray-700">
                        {e.ratePerTon === null ? "—" : `Rs. ${rs0(e.ratePerTon)}`}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-gray-900 whitespace-nowrap">
                        {e.amount === null ? "—" : `Rs. ${rs0(e.amount)}`}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-bold text-gray-700 whitespace-nowrap">
                        {e.voucherNo ?? "—"}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusBadge status={e.status} />
                        {e.status === "rejected" && e.rejectionReason && (
                          <span className="block text-[11px] text-red-600 mt-1 max-w-[160px] truncate" title={e.rejectionReason}>
                            {e.rejectionReason}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-gray-700 whitespace-nowrap">
                        {e.enteredBy}
                        <span className="block text-[10px] text-gray-400">
                          {e.enteredVia === "app" ? "Field App" : "Office"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-sm text-gray-500">
                      No steam entries match these filters.
                    </td>
                  </tr>
                )}
              </tbody>
              {filtered.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-gray-900 bg-gray-50 font-black text-gray-900">
                    <td className="py-3 px-4" colSpan={4}>
                      Approved Total (shown)
                    </td>
                    <td className="py-3 px-4 text-right font-mono">{tons2(totalTons)}</td>
                    <td className="py-3 px-4" />
                    <td className="py-3 px-4 text-right font-mono whitespace-nowrap">
                      Rs. {rs0(totalAmount)}
                    </td>
                    <td className="py-3 px-4" colSpan={3} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        {/* Totals by site + shift */}
        <div className="print-area bg-white rounded-2xl border border-gray-200 card-shadow overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <h2 className="text-base font-black text-gray-900">Totals by Site + Shift</h2>
            <p className="text-xs text-gray-500 mt-0.5">Approved entries under current filters.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50">
                <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500">
                  <th scope="col" className="py-3 px-4 font-bold">Factory</th>
                  <th scope="col" className="py-3 px-4 font-bold">Shift</th>
                  <th scope="col" className="py-3 px-4 font-bold text-right">Tons</th>
                  <th scope="col" className="py-3 px-4 font-bold text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {siteShiftSummary.map((row) => (
                  <tr key={`${row.siteId}-${row.shift}`}>
                    <td className="py-2.5 px-4 font-semibold text-gray-900">
                      {siteName(row.siteId)}
                      <span className="block text-[10px] font-normal text-gray-400">
                        {row.count} entr{row.count === 1 ? "y" : "ies"}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-gray-700">{row.shift}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-gray-900">
                      {tons2(row.tons)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-gray-700 whitespace-nowrap">
                      Rs. {rs0(row.amount)}
                    </td>
                  </tr>
                ))}
                {siteShiftSummary.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-sm text-gray-500">
                      No approved steam in this view.
                    </td>
                  </tr>
                )}
              </tbody>
              {siteShiftSummary.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-gray-900 bg-gray-50 font-black text-gray-900">
                    <td className="py-3 px-4" colSpan={2}>
                      Grand Total
                    </td>
                    <td className="py-3 px-4 text-right font-mono">{tons2(totalTons)}</td>
                    <td className="py-3 px-4 text-right font-mono whitespace-nowrap">
                      Rs. {rs0(totalAmount)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <div className="px-5 py-4 border-t border-gray-100 space-y-1.5">
            {sites.map((s) => (
              <p key={s.id} className="flex items-center justify-between text-xs text-gray-500">
                <span className="font-semibold text-gray-700">{s.name}</span>
                <span className="font-mono">Rs. {rs0(s.steamRatePerTon)} / ton</span>
              </p>
            ))}
            <p className="text-[11px] text-gray-400 pt-1">Site steam rates prefill at approval.</p>
          </div>
        </div>
      </div>

      <p className="no-print text-xs text-gray-500">
        Pending steam does not debit the client ledger until priced and approved in{" "}
        <Link href="/approvals" className="font-bold text-[#FF6600] hover:underline">
          Approvals
        </Link>
        . Foremen log shift steam from the field app.
      </p>

      {/* Add steam modal */}
      {form && (
        <Modal
          label="Add steam entry"
          onClose={() => setForm(null)}
          onSubmit={submitForm}
          backdropClassName="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3"
          panelClassName="w-full max-w-md bg-white rounded-2xl shadow-overlay max-h-[92vh] overflow-y-auto"
        >
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <div>
                <h3 className="text-base font-black text-gray-900">Add Steam Entry</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Created pending — rate
                  {formSite ? ` (site rate Rs. ${rs0(formSite.steamRatePerTon)} / ton)` : ""} is
                  confirmed at approval.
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
                  <label className={labelCls} htmlFor="steamf-date">Date *</label>
                  <input
                    id="steamf-date"
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="steamf-shift">Shift *</label>
                  <select
                    id="steamf-shift"
                    value={form.shift}
                    onChange={(e) => setForm({ ...form, shift: e.target.value as Shift })}
                    className={inputCls}
                  >
                    {SHIFTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls} htmlFor="steamf-site">Site *</label>
                <select
                  id="steamf-site"
                  value={form.siteId}
                  onChange={(e) => {
                    const siteId = e.target.value;
                    setForm({
                      ...form,
                      siteId,
                      boilerId: boilers.find((b) => b.siteId === siteId)?.id ?? "",
                    });
                  }}
                  className={inputCls}
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.city}) — Rs. {rs0(s.steamRatePerTon)} / ton
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="steamf-boiler">Boiler</label>
                <select
                  id="steamf-boiler"
                  value={form.boilerId}
                  onChange={(e) => setForm({ ...form, boilerId: e.target.value })}
                  className={inputCls}
                >
                  <option value="">Not specified</option>
                  {formBoilers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} · {b.model} · {b.capacityTph} tons per hour ({b.status})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="steamf-tons">Steam Quantity (Tons) *</label>
                <input
                  id="steamf-tons"
                  aria-invalid={!!formError}
                  aria-describedby={formError ? "steam-form-error" : undefined}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={form.tons}
                  onChange={(e) => setForm({ ...form, tons: e.target.value })}
                  placeholder="e.g. 145.50"
                  className={inputCls}
                />
                {formSite && Number(form.tons) > 0 && (
                  <p className="text-xs text-gray-500 mt-1.5">
                    Estimated value at site rate:{" "}
                    <span className="font-mono font-bold text-gray-900">
                      Rs. {rs0(Number(form.tons) * formSite.steamRatePerTon)}
                    </span>
                  </p>
                )}
              </div>
              {formError && (
                <p id="steam-form-error" role="alert" className="px-3 py-2.5 text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl">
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
                <Plus className="w-4 h-4" /> Save (Pending)
              </button>
            </div>
        </Modal>
      )}
    </div>
  );
}
