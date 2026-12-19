"use client";

import { useEffect, useMemo, useState } from "react";
import { Panel, Button } from "@stoker/ui";
import { CheckCircle2, Clock, Download, Pencil, Plus, Printer, Users, X } from "lucide-react";
import { DemoStore, type SalaryRecord, type Site, type StaffMember } from "../../demo-store";

// Payroll — deliberately very simple (client model): staff grouped by site
// under their foreman, one monthly salary each, paid/pending per month.
// Marking paid posts the cash-out in the Cash ledger (derived in the store
// from paid SalaryRecords — no duplicate expense is created here).

// Contract gap (see module report): the spec API has markSalaryPaid(id, ...)
// but no way to create a SalaryRecord for a month that has none yet. If the
// store provides one of these, we use it; otherwise Mark Paid explains.
interface StoreExtras {
  ensureSalaryRecord?: (staffId: string, month: string) => SalaryRecord | null;
  getOrCreateSalaryRecord?: (staffId: string, month: string) => SalaryRecord | null;
  createSalaryRecord?: (staffId: string, month: string) => SalaryRecord | null;
}
const extras = DemoStore as typeof DemoStore & StoreExtras;

function fmtRs(n: number): string {
  return `Rs. ${n.toLocaleString("en-PK", { maximumFractionDigits: Number.isInteger(n) ? 0 : 2 })}`;
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return d && m && y ? `${d}/${m}/${y}` : iso;
}

function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  if (!y || !m) return month;
  return new Date(y, m - 1, 1).toLocaleDateString("en-PK", { month: "long", year: "numeric" });
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

const inputCls =
  "w-full min-h-[44px] px-3 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-[#FF6600]/40";
const labelCls = "block text-xs font-bold text-[var(--ink-2)] mb-1 uppercase tracking-wide";

interface StaffForm {
  name: string;
  siteId: string;
  role: string;
  monthlySalary: string;
  phone: string;
  status: StaffMember["status"];
  joinedDate: string;
}

const ROLE_SUGGESTIONS = ["Boiler Operator", "Helper", "Chowkidar", "Fitter", "Electrician"];

export default function PayrollPage() {
  const [, setTick] = useState(0);
  const [month, setMonth] = useState<string>("");
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [form, setForm] = useState<StaffForm>({
    name: "",
    siteId: "",
    role: "",
    monthlySalary: "",
    phone: "",
    status: "active",
    joinedDate: todayIso(),
  });

  useEffect(() => {
    const unsub = DemoStore.subscribe(() => setTick((t) => t + 1));
    return () => unsub();
  }, []);

  const sites = DemoStore.getSites();
  const staff = DemoStore.getStaff();
  const records = DemoStore.getSalaryRecords();
  const activeUser = DemoStore.getActiveUser();
  const isAdmin = activeUser?.role === "Admin";

  // Default to the latest month that has salary records (seed month),
  // falling back to the current month.
  const effectiveMonth = useMemo(() => {
    if (month) return month;
    const months = records.map((r) => r.month).sort();
    return months[months.length - 1] ?? todayIso().slice(0, 7);
  }, [month, records]);

  const recordFor = (staffId: string): SalaryRecord | undefined =>
    records.find((r) => r.staffId === staffId && r.month === effectiveMonth);

  const activeStaff = staff.filter((s) => s.status === "active");
  const totals = (() => {
    let total = 0;
    let paid = 0;
    for (const s of activeStaff) {
      const rec = records.find((r) => r.staffId === s.id && r.month === effectiveMonth);
      const amount = rec?.amount ?? s.monthlySalary;
      total += amount;
      if (rec?.status === "paid") paid += amount;
    }
    return { total, paid, pending: total - paid };
  })();

  const markPaid = (member: StaffMember) => {
    setNotice(null);
    let rec = recordFor(member.id);
    if (!rec) {
      const ensure =
        extras.ensureSalaryRecord ?? extras.getOrCreateSalaryRecord ?? extras.createSalaryRecord;
      if (!ensure) {
        setNotice(
          `No salary record exists for ${member.name} in ${monthLabel(effectiveMonth)} and the store has no create-salary-record method yet (contract gap — see module report).`
        );
        return;
      }
      rec = ensure(member.id, effectiveMonth) ?? undefined;
      if (!rec) {
        setNotice(`Could not create a salary record for ${member.name}.`);
        return;
      }
    }
    const result = DemoStore.markSalaryPaid(rec.id, activeUser?.name ?? "Admin", todayIso());
    if (!result) setNotice(`Marking ${member.name} paid was refused by the store.`);
  };

  const openAdd = () => {
    setEditing(null);
    setForm({
      name: "",
      siteId: sites[0]?.id ?? "",
      role: "",
      monthlySalary: "",
      phone: "",
      status: "active",
      joinedDate: todayIso(),
    });
    setFormOpen(true);
  };

  const openEdit = (member: StaffMember) => {
    setEditing(member);
    setForm({
      name: member.name,
      siteId: member.siteId,
      role: member.role,
      monthlySalary: String(member.monthlySalary),
      phone: member.phone,
      status: member.status,
      joinedDate: member.joinedDate,
    });
    setFormOpen(true);
  };

  const saveStaff = () => {
    const salary = Number(form.monthlySalary);
    if (!form.name.trim() || !form.siteId || !form.role.trim() || !(salary > 0)) {
      setNotice("Name, site, role and a salary above zero are required.");
      return;
    }
    const payload = {
      name: form.name.trim(),
      siteId: form.siteId,
      role: form.role.trim(),
      monthlySalary: salary,
      phone: form.phone.trim(),
      status: form.status,
      joinedDate: form.joinedDate || todayIso(),
    };
    const result = editing
      ? DemoStore.updateStaff(editing.id, payload)
      : DemoStore.addStaff(payload);
    if (!result) {
      setNotice("Saving staff was refused by the store.");
      return;
    }
    setNotice(null);
    setFormOpen(false);
  };

  const downloadCsv = () => {
    const rows: string[][] = [
      ["Site", "Foreman", "Staff", "Role", "Phone", "Month", "Salary", "Status", "Paid Date", "Paid By"],
    ];
    for (const site of sites) {
      for (const s of staff.filter((m) => m.siteId === site.id)) {
        const rec = recordFor(s.id);
        rows.push([
          site.name,
          site.foremanName,
          s.name,
          s.role,
          s.phone,
          effectiveMonth,
          String(rec?.amount ?? s.monthlySalary),
          rec?.status ?? "pending",
          rec?.paidDate ?? "",
          rec?.paidBy ?? "",
        ]);
      }
    }
    rows.push(["", "", "GRAND TOTAL (active staff)", "", "", effectiveMonth, String(totals.total), `Paid ${totals.paid} / Pending ${totals.pending}`, "", ""]);
    const csv = rows
      .map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `payroll-${effectiveMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const siteSection = (site: Site) => {
    const members = staff.filter((s) => s.siteId === site.id);
    if (members.length === 0) return null;
    const siteActive = members.filter((s) => s.status === "active");
    const siteTotal = siteActive.reduce(
      (sum, s) => sum + (recordFor(s.id)?.amount ?? s.monthlySalary),
      0
    );
    const sitePaid = siteActive.reduce((sum, s) => {
      const rec = recordFor(s.id);
      return rec?.status === "paid" ? sum + rec.amount : sum;
    }, 0);
    return (
      <Panel
        key={site.id}
        title={`${site.name} — ${site.clientName}`}
        description={`Foreman: ${site.foremanName}${site.foremanPhone ? ` · ${site.foremanPhone}` : ""} · ${siteActive.length} active staff`}
        action={
          <div className="text-right">
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Site total</div>
            <div className="text-base font-extrabold text-gray-900 tabular-nums">{fmtRs(siteTotal)}</div>
            <div className="text-[11px] text-gray-500 tabular-nums">
              Paid {fmtRs(sitePaid)} · Pending {fmtRs(siteTotal - sitePaid)}
            </div>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-gray-200 text-left text-[11px] uppercase tracking-wider text-gray-400">
                <th className="py-2 pr-3 font-bold">Staff</th>
                <th className="py-2 pr-3 font-bold">Role</th>
                <th className="py-2 pr-3 font-bold">Phone</th>
                <th className="py-2 pr-3 font-bold text-right">Monthly Salary</th>
                <th className="py-2 pr-3 font-bold">Status — {monthLabel(effectiveMonth)}</th>
                <th className="py-2 font-bold text-right no-print">Actions</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => {
                const rec = recordFor(member.id);
                const paid = rec?.status === "paid";
                return (
                  <tr
                    key={member.id}
                    className={`border-b border-gray-100 ${member.status === "left" ? "opacity-50" : ""}`}
                  >
                    <td className="py-2.5 pr-3 font-bold text-[var(--ink)]">
                      {member.name}
                      {member.status === "left" && (
                        <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-500 border border-gray-200">
                          Left
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-[var(--ink-2)]">{member.role}</td>
                    <td className="py-2.5 pr-3 text-[var(--ink-2)] tabular-nums">{member.phone || "—"}</td>
                    <td className="py-2.5 pr-3 text-right font-bold tabular-nums">
                      {fmtRs(rec?.amount ?? member.monthlySalary)}
                    </td>
                    <td className="py-2.5 pr-3">
                      {paid ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Paid {fmtDate(rec?.paidDate ?? null)}
                          {rec?.paidBy ? ` · ${rec.paidBy}` : ""}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          <Clock className="w-3.5 h-3.5" />
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-right no-print">
                      <div className="flex items-center justify-end gap-2">
                        {!paid && member.status === "active" && (
                          <button
                            onClick={() => markPaid(member)}
                            disabled={!isAdmin}
                            title={isAdmin ? "Mark this salary paid" : "Only Admin can mark salary paid"}
                            className="px-3 min-h-[44px] rounded-full text-xs font-bold bg-[#FF6600] text-white hover:bg-[#e55c00] disabled:bg-gray-200 disabled:text-gray-400"
                          >
                            Mark Paid
                          </button>
                        )}
                        <button
                          onClick={() => openEdit(member)}
                          className="flex items-center gap-1 px-3 min-h-[44px] rounded-full text-xs font-bold bg-white border border-gray-300 text-gray-700 hover:border-[#FF6600] hover:text-[#FF6600]"
                          aria-label={`Edit ${member.name}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="text-sm font-extrabold text-gray-900">
                <td className="py-2.5 pr-3" colSpan={3}>
                  {site.name} total (active staff)
                </td>
                <td className="py-2.5 pr-3 text-right tabular-nums">{fmtRs(siteTotal)}</td>
                <td className="py-2.5 pr-3 text-xs font-bold text-gray-500 tabular-nums" colSpan={2}>
                  Paid {fmtRs(sitePaid)} · Pending {fmtRs(siteTotal - sitePaid)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Panel>
    );
  };

  return (
    <div className="space-y-6 print-area">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)] font-[family-name:var(--font-display)]">
            Payroll
          </h1>
          <p className="text-sm text-[var(--ink-3)] mt-1">
            Staff by site under their foreman. Salary is disbursed by the foreman from the field
            app or marked paid here by Admin; paid salary appears as cash-out in the Cash ledger.
          </p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <button
            onClick={downloadCsv}
            className="flex items-center gap-1.5 px-4 min-h-[44px] rounded-full text-xs font-bold bg-white border border-gray-300 text-gray-700 hover:border-[#FF6600] hover:text-[#FF6600]"
          >
            <Download className="w-4 h-4" /> CSV
          </button>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-4 min-h-[44px] rounded-full text-xs font-bold bg-white border border-gray-300 text-gray-700 hover:border-[#FF6600] hover:text-[#FF6600]"
          >
            <Printer className="w-4 h-4" /> Print
          </button>
          <Button variant="primary" onClick={openAdd} className="flex items-center gap-2 min-h-[44px]">
            <Plus className="w-4 h-4" /> Add Staff
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 no-print">
        <label className="text-sm font-bold text-[var(--ink-2)]" htmlFor="payroll-month">
          Salary month
        </label>
        <input
          id="payroll-month"
          type="month"
          value={effectiveMonth}
          onChange={(e) => setMonth(e.target.value)}
          className="min-h-[44px] px-3 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-[#FF6600]/40"
        />
        <span className="text-sm text-[var(--ink-3)]">{monthLabel(effectiveMonth)}</span>
        {!isAdmin && (
          <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-3 py-1.5">
            Mark Paid is Admin only{activeUser ? ` — you are ${activeUser.name} (${activeUser.role})` : ""}
          </span>
        )}
      </div>

      {notice && (
        <div className="no-print flex items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} aria-label="Dismiss" className="shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#181B20] text-white rounded-3xl px-6 py-5">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">
            <Users className="w-4 h-4 text-[#FF6600]" /> Grand total — {monthLabel(effectiveMonth)}
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums">{fmtRs(totals.total)}</div>
          <div className="text-xs text-gray-400 mt-0.5">{activeStaff.length} active staff, all sites</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-3xl px-6 py-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Paid</div>
          <div className="text-2xl font-extrabold mt-1 text-emerald-600 tabular-nums">{fmtRs(totals.paid)}</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-3xl px-6 py-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Pending</div>
          <div className="text-2xl font-extrabold mt-1 text-amber-600 tabular-nums">{fmtRs(totals.pending)}</div>
        </div>
      </div>

      {staff.length === 0 ? (
        <Panel title="No staff yet">
          <p className="text-sm text-gray-500">
            Add the first staff member with the Add Staff button — name, site, role and monthly salary.
          </p>
        </Panel>
      ) : (
        sites.map(siteSection)
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4 no-print">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-gray-900 font-[family-name:var(--font-display)]">
                {editing ? `Edit Staff — ${editing.name}` : "Add Staff"}
              </h2>
              <button onClick={() => setFormOpen(false)} aria-label="Close" className="p-2">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="staff-name">Name</label>
                <input id="staff-name" className={inputCls} value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Muhammad Ramzan" />
              </div>
              <div>
                <label className={labelCls} htmlFor="staff-site">Site</label>
                <select id="staff-site" className={inputCls} value={form.siteId}
                  onChange={(e) => setForm({ ...form, siteId: e.target.value })}>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} — {s.clientName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="staff-role">Role</label>
                <input id="staff-role" className={inputCls} value={form.role} list="staff-roles"
                  onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="Boiler Operator" />
                <datalist id="staff-roles">
                  {ROLE_SUGGESTIONS.map((r) => <option key={r} value={r} />)}
                </datalist>
              </div>
              <div>
                <label className={labelCls} htmlFor="staff-salary">Monthly Salary (Rs.)</label>
                <input id="staff-salary" className={inputCls} type="number" min="0" inputMode="numeric"
                  value={form.monthlySalary}
                  onChange={(e) => setForm({ ...form, monthlySalary: e.target.value })} placeholder="45000" />
              </div>
              <div>
                <label className={labelCls} htmlFor="staff-phone">Phone</label>
                <input id="staff-phone" className={inputCls} value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="03xx-xxxxxxx" />
              </div>
              <div>
                <label className={labelCls} htmlFor="staff-joined">Joined Date</label>
                <input id="staff-joined" className={inputCls} type="date" value={form.joinedDate}
                  onChange={(e) => setForm({ ...form, joinedDate: e.target.value })} />
              </div>
              <div>
                <label className={labelCls} htmlFor="staff-status">Status</label>
                <select id="staff-status" className={inputCls} value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as StaffMember["status"] })}>
                  <option value="active">Active</option>
                  <option value="left">Left</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setFormOpen(false)}
                className="px-5 min-h-[44px] rounded-full text-sm font-bold bg-white border border-gray-300 text-gray-700">
                Cancel
              </button>
              <button onClick={saveStaff}
                className="px-5 min-h-[44px] rounded-full text-sm font-bold bg-[#FF6600] text-white hover:bg-[#e55c00]">
                {editing ? "Save Changes" : "Add Staff"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
