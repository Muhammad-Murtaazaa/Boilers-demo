"use client";

import { useEffect, useState } from "react";
import { Panel, Button } from "@stoker/ui";
import { Lock, Pencil, Plus, Search, Trash2, Wrench, X } from "lucide-react";
import { DemoStore, type WorkOrder } from "../../demo-store";
import Modal from "../_components/Modal";

// Maintenance — ADMIN ONLY (client model). Non-admin users get a locked
// notice and no work-order data is rendered at all.

function fmtRs(n: number): string {
  return `Rs. ${n.toLocaleString("en-PK", { maximumFractionDigits: Number.isInteger(n) ? 0 : 2 })}`;
}

function fmtDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return d && m && y ? `${d}/${m}/${y}` : iso;
}

const inputCls =
  "w-full min-h-[44px] px-3 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-[#FF6600]/40";
const labelCls = "block text-xs font-bold text-[var(--ink-2)] mb-1 uppercase tracking-wide";

const STATUS_STYLES: Record<WorkOrder["status"], string> = {
  Open: "bg-red-50 text-red-700 border-red-200",
  "In Progress": "bg-amber-50 text-amber-700 border-amber-200",
  Done: "bg-emerald-50 text-emerald-700 border-emerald-200",
};
const PRIORITY_STYLES: Record<WorkOrder["priority"], string> = {
  Low: "bg-gray-100 text-gray-600 border-gray-200",
  Medium: "bg-sky-50 text-sky-700 border-sky-200",
  High: "bg-red-50 text-red-700 border-red-200",
};

interface WorkOrderForm {
  siteId: string;
  boilerId: string;
  title: string;
  description: string;
  priority: WorkOrder["priority"];
  status: WorkOrder["status"];
  date: string;
  cost: string;
}

export default function MaintenancePage() {
  const [, setTick] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | WorkOrder["status"]>("All");
  const [priorityFilter, setPriorityFilter] = useState<"All" | WorkOrder["priority"]>("All");
  const [siteFilter, setSiteFilter] = useState<string>("All");
  const [notice, setNotice] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<WorkOrder | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState<WorkOrderForm>({
    siteId: "",
    boilerId: "",
    title: "",
    description: "",
    priority: "Medium",
    status: "Open",
    date: new Date().toISOString().slice(0, 10),
    cost: "0",
  });

  useEffect(() => {
    const unsub = DemoStore.subscribe(() => setTick((t) => t + 1));
    return () => unsub();
  }, []);

  // Armed delete-confirm expires: on any list/filter change and after 15s,
  // so a stray later click can never delete (audit D-05).
  const workOrderIds =
    DemoStore.getActiveUser()?.role === "Admin"
      ? DemoStore.getWorkOrders().map((w) => w.id).join(",")
      : "";
  useEffect(() => {
    setConfirmDeleteId(null);
  }, [workOrderIds, search, statusFilter, priorityFilter, siteFilter]);
  useEffect(() => {
    if (!confirmDeleteId) return;
    const t = setTimeout(() => setConfirmDeleteId(null), 15000);
    return () => clearTimeout(t);
  }, [confirmDeleteId]);

  const activeUser = DemoStore.getActiveUser();

  const sites = DemoStore.getSites();
  const boilers = DemoStore.getBoilers();
  const workOrders = activeUser?.role === "Admin" ? DemoStore.getWorkOrders() : [];

  const filtered = (() => {
    const q = search.trim().toLowerCase();
    return workOrders
      .filter((w) => statusFilter === "All" || w.status === statusFilter)
      .filter((w) => priorityFilter === "All" || w.priority === priorityFilter)
      .filter((w) => siteFilter === "All" || w.siteId === siteFilter)
      .filter((w) => {
        if (!q) return true;
        const site = sites.find((s) => s.id === w.siteId);
        return [w.title, w.description, site?.name ?? "", w.createdBy]
          .join(" ")
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  })();

  if (!activeUser || activeUser.role !== "Admin") {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)] font-[family-name:var(--font-display)]">
            Maintenance
          </h1>
        </div>
        <div className="bg-white border border-gray-200 rounded-3xl px-6 py-12 text-center space-y-3">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-orange-50 border border-orange-200 text-[#FF6600] flex items-center justify-center">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-extrabold text-gray-900">Admin only</h2>
          <p className="text-sm text-gray-500 max-w-md mx-auto">
            Maintenance work orders are visible to the Admin only.
            {activeUser
              ? ` You are signed in as ${activeUser.name} (${activeUser.role}). Switch to the Admin user from your name at the top right if you need access.`
              : " Sign in as the Admin user to continue."}
          </p>
        </div>
      </div>
    );
  }

  const totalCost = filtered.reduce((sum, w) => sum + w.cost, 0);
  const openCount = workOrders.filter((w) => w.status !== "Done").length;
  const openCost = workOrders
    .filter((w) => w.status !== "Done")
    .reduce((sum, w) => sum + w.cost, 0);
  const doneCost = workOrders
    .filter((w) => w.status === "Done")
    .reduce((sum, w) => sum + w.cost, 0);

  const openAdd = () => {
    setEditing(null);
    setForm({
      siteId: sites[0]?.id ?? "",
      boilerId: "",
      title: "",
      description: "",
      priority: "Medium",
      status: "Open",
      date: new Date().toISOString().slice(0, 10),
      cost: "0",
    });
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (w: WorkOrder) => {
    setEditing(w);
    setForm({
      siteId: w.siteId,
      boilerId: w.boilerId ?? "",
      title: w.title,
      description: w.description,
      priority: w.priority,
      status: w.status,
      date: w.date,
      cost: String(w.cost),
    });
    setFormError(null);
    setFormOpen(true);
  };

  const save = () => {
    const cost = Number(form.cost);
    if (!form.title.trim()) return setFormError("Enter the title.");
    if (!form.siteId) return setFormError("Choose the factory.");
    if (Number.isNaN(cost) || cost < 0)
      return setFormError("Enter the cost (0 if not known yet).");
    const payload = {
      siteId: form.siteId,
      boilerId: form.boilerId || null,
      title: form.title.trim(),
      description: form.description.trim(),
      priority: form.priority,
      status: form.status,
      date: form.date,
      cost,
      createdBy: editing?.createdBy ?? activeUser.name,
    };
    const result = editing
      ? DemoStore.updateWorkOrder(editing.id, payload)
      : DemoStore.addWorkOrder(payload);
    if (!result) {
      setFormError("Could not save the work order. Please check the details and try again — if it keeps happening, tell the office.");
      return;
    }
    setFormError(null);
    setNotice({ kind: "success", text: `Work order "${result.title}" ${editing ? "updated" : "created"}.` });
    setFormOpen(false);
  };

  const remove = (w: WorkOrder) => {
    if (confirmDeleteId !== w.id) {
      setConfirmDeleteId(w.id);
      return;
    }
    DemoStore.deleteWorkOrder(w.id);
    setConfirmDeleteId(null);
    setNotice({ kind: "success", text: `Work order "${w.title}" deleted.` });
  };

  const siteBoilers = boilers.filter((b) => b.siteId === form.siteId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-100 text-[#FF6600] uppercase tracking-wider">
              Admin Only
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)] font-[family-name:var(--font-display)] mt-1">
            Maintenance Work Orders
          </h1>
          <p className="text-sm text-[var(--ink-3)] mt-1">
            Boiler and site maintenance jobs with cost tracking. Visible to Admin only.
          </p>
        </div>
        <Button variant="primary" onClick={openAdd} className="flex items-center gap-2 min-h-[44px]">
          <Plus className="w-4 h-4" /> New Work Order
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#181B20] text-white rounded-3xl px-6 py-5">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">
            <Wrench className="w-4 h-4 text-[#FF6600]" /> Open / In Progress
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums">{openCount} jobs</div>
          <div className="text-xs text-gray-400 mt-0.5 tabular-nums">Estimated cost {fmtRs(openCost)}</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-3xl px-6 py-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Completed cost</div>
          <div className="text-2xl font-extrabold mt-1 text-emerald-600 tabular-nums">{fmtRs(doneCost)}</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-3xl px-6 py-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
            Filtered total ({filtered.length} of {workOrders.length})
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums">{fmtRs(totalCost)}</div>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
            notice.kind === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-amber-200 bg-amber-50 text-amber-800"
          }`}
        >
          <span>{notice.text}</span>
          <button
            onClick={() => setNotice(null)}
            aria-label="Dismiss"
            className="shrink-0 w-11 h-11 -my-2 -mr-2 flex items-center justify-center rounded-full hover:bg-black/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search work orders"
            placeholder="Search title, description, site…"
            className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-[#FF6600]/40"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "All" | WorkOrder["status"])}
          className="min-h-[44px] px-3 rounded-xl border border-gray-200 bg-white text-sm font-semibold"
          aria-label="Filter by status"
        >
          <option value="All">All statuses</option>
          <option value="Open">Open</option>
          <option value="In Progress">In Progress</option>
          <option value="Done">Done</option>
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as "All" | WorkOrder["priority"])}
          className="min-h-[44px] px-3 rounded-xl border border-gray-200 bg-white text-sm font-semibold"
          aria-label="Filter by priority"
        >
          <option value="All">All priorities</option>
          <option value="Low">Low</option>
          <option value="Medium">Medium</option>
          <option value="High">High</option>
        </select>
        <select
          value={siteFilter}
          onChange={(e) => setSiteFilter(e.target.value)}
          className="min-h-[44px] px-3 rounded-xl border border-gray-200 bg-white text-sm font-semibold"
          aria-label="Filter by site"
        >
          <option value="All">All factories</option>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>

      <Panel title={`Work Orders (${filtered.length})`}>
        {filtered.length === 0 ? (
          <p className="text-sm text-gray-500 py-6 text-center">
            No work orders match. Clear the filters or create a new work order.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-gray-200 text-left text-[11px] uppercase tracking-wider text-gray-400">
                  <th scope="col" className="py-2 pr-3 font-bold">Work Order</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Site / Boiler</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Date</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Priority</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Status</th>
                  <th scope="col" className="py-2 pr-3 font-bold text-right">Cost</th>
                  <th scope="col" className="py-2 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((w) => {
                  const site = DemoStore.siteById(w.siteId);
                  const boiler = w.boilerId ? DemoStore.boilerById(w.boilerId) : null;
                  return (
                    <tr key={w.id} className="border-b border-gray-100">
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-[var(--ink)]">{w.title}</div>
                        {w.description && (
                          <div className="text-xs text-[var(--ink-3)]">{w.description}</div>
                        )}
                        <div className="text-[11px] text-[var(--ink-3)]">Raised by {w.createdBy}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--ink-2)]">
                        {site?.name ?? "—"}
                        {boiler && <div className="text-xs text-[var(--ink-3)] font-mono">{boiler.code} · {boiler.model}</div>}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums text-[var(--ink-2)]">{fmtDate(w.date)}</td>
                      <td className="py-2.5 pr-3">
                        <span className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold border ${PRIORITY_STYLES[w.priority]}`}>
                          {w.priority}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold border ${STATUS_STYLES[w.status]}`}>
                          {w.status}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-bold tabular-nums">{fmtRs(w.cost)}</td>
                      <td className="py-2.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => openEdit(w)}
                            className="flex items-center gap-1 px-3 min-h-[44px] rounded-full text-xs font-bold bg-white border border-gray-300 text-gray-700 hover:border-[#FF6600] hover:text-[#FF6600]"
                            aria-label={`Edit ${w.title}`}
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            onClick={() => remove(w)}
                            className={`flex items-center gap-1 px-3 min-h-[44px] rounded-full text-xs font-bold border ${
                              confirmDeleteId === w.id
                                ? "bg-red-600 border-red-600 text-white"
                                : "bg-white border-gray-300 text-gray-700 hover:border-red-400 hover:text-red-600"
                            }`}
                            aria-label={`Delete ${w.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {confirmDeleteId === w.id ? "Confirm delete" : "Delete"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="text-sm font-extrabold text-gray-900">
                  <td className="py-2.5 pr-3" colSpan={5}>Total cost (filtered)</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{fmtRs(totalCost)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>

      {formOpen && (
        <Modal
          label={editing ? "Edit work order" : "New work order"}
          onClose={() => setFormOpen(false)}
          onSubmit={save}
          panelClassName="w-full max-w-lg bg-white rounded-3xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
        >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-gray-900 font-[family-name:var(--font-display)]">
                {editing ? "Edit Work Order" : "New Work Order"}
              </h2>
              <button onClick={() => setFormOpen(false)} aria-label="Close" className="w-11 h-11 -my-2 -mr-2 flex items-center justify-center rounded-full hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="wo-title">Title</label>
                <input id="wo-title" className={inputCls} value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Replace feed-water pump seal" />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="wo-desc">Description</label>
                <textarea id="wo-desc" className={`${inputCls} py-2`} rows={3} value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div>
                <label className={labelCls} htmlFor="wo-site">Factory</label>
                <select id="wo-site" className={inputCls} value={form.siteId}
                  onChange={(e) => setForm({ ...form, siteId: e.target.value, boilerId: "" })}>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} — {s.clientName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="wo-boiler">Boiler (optional)</label>
                <select id="wo-boiler" className={inputCls} value={form.boilerId}
                  onChange={(e) => setForm({ ...form, boilerId: e.target.value })}>
                  <option value="">Site-level job</option>
                  {siteBoilers.map((b) => (
                    <option key={b.id} value={b.id}>{b.code} · {b.model}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="wo-priority">Priority</label>
                <select id="wo-priority" className={inputCls} value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value as WorkOrder["priority"] })}>
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="wo-status">Status</label>
                <select id="wo-status" className={inputCls} value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as WorkOrder["status"] })}>
                  <option value="Open">Open</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Done">Done</option>
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="wo-date">Date</label>
                <input id="wo-date" className={inputCls} type="date" value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </div>
              <div>
                <label className={labelCls} htmlFor="wo-cost">Cost (Rs.)</label>
                <input id="wo-cost" className={inputCls} type="number" min="0" inputMode="numeric"
                  value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} />
              </div>
            </div>
            {formError && (
              <p role="alert" className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-semibold text-red-700">
                {formError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setFormOpen(false)}
                className="px-5 min-h-[44px] rounded-full text-sm font-bold bg-white border border-gray-300 text-gray-700">
                Cancel
              </button>
              <button onClick={save}
                className="px-5 min-h-[44px] rounded-full text-sm font-bold bg-[#FF6600] text-white hover:bg-[#e55c00]">
                {editing ? "Save Changes" : "Create Work Order"}
              </button>
            </div>
        </Modal>
      )}
    </div>
  );
}
