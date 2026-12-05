"use client";

import { useEffect, useState } from "react";
import { Panel, DataTable, StatusPill, Button, Input } from "@stoker/ui";
import { Pencil, Plus, ShieldCheck } from "lucide-react";
import DeleteButton from "../_components/DeleteButton";
import { DemoStore, type DemoCashFloat } from "../../demo-store";

// Cash Floats — backed by the shared DemoStore collection. Issuing a float
// creates its own ledger account and posts Dr Cash Float / Cr Operating
// Bank to the journal (DemoStore.addCashFloat). Previously this page kept
// a private hard-coded list, posted nothing, and was lost on reload while
// its copy claimed the opposite.
const fmt = (n: number) => `Rs. ${n.toLocaleString("en-PK")}`;

export default function CashConsolePage() {
  const [floatsList, setFloatsList] = useState<DemoCashFloat[]>([]);
  const [accountNames, setAccountNames] = useState<Record<string, string>>({});
  const [siteOptions, setSiteOptions] = useState<string[]>([]);
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [editingFloat, setEditingFloat] = useState<DemoCashFloat | null>(null);
  const [custodian, setCustodian] = useState("Tariq Mahmood");
  const [amount, setAmount] = useState("50000");
  const [site, setSite] = useState("");
  const [issueError, setIssueError] = useState("");

  useEffect(() => {
    const refresh = () => {
      const floats = DemoStore.getCashFloats();
      setFloatsList(floats);
      const names: Record<string, string> = {};
      for (const a of DemoStore.getLedgerAccounts()) names[a.code] = a.name;
      setAccountNames(names);
      // Site directory derived from the fleet (+ sites floats already use).
      const sites = DemoStore.getSiteOptions(floats.map((f) => f.siteName)).map((s) => s.siteName);
      setSiteOptions(sites);
      setSite((prev) => prev || sites[0] || "");
    };
    refresh();
    const unsub = DemoStore.subscribe(refresh);
    return () => unsub();
  }, []);

  const openEditFloat = (f: DemoCashFloat) => {
    setEditingFloat(f);
    setCustodian(f.custodianName);
    setSite(f.siteName);
    setAmount(String(f.issuedAmount));
    setIssueError("");
    setShowIssueModal(true);
  };

  const available = (f: DemoCashFloat) => f.issuedAmount - f.spentAmount - f.pendingAmount;

  const handleIssue = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingFloat) {
      // Custody labels only — the amount is posted in the journal and locked.
      const updated = DemoStore.updateCashFloat(editingFloat.id, {
        custodianName: custodian.trim(),
        siteName: site,
      });
      if (!updated) {
        setIssueError("Enter a custodian name and site.");
        return;
      }
      setIssueError("");
      setEditingFloat(null);
      setShowIssueModal(false);
      return;
    }
    const val = parseFloat(amount);
    if (!Number.isFinite(val) || val <= 0) {
      setIssueError("Enter a float amount greater than Rs. 0.");
      return;
    }
    const created = DemoStore.addCashFloat({
      custodianName: custodian.trim(),
      siteName: site,
      amount: val,
    });
    if (!created) {
      setIssueError("The float could not be issued. Please try again.");
      return;
    }
    setIssueError("");
    setShowIssueModal(false);
  };

  const columns = [
    {
      header: "Site & Custodian",
      accessor: (row: DemoCashFloat) => (
        <div>
          <div className="font-semibold text-[var(--ink)]">{row.siteName}</div>
          <div className="text-xs text-[var(--ink-3)]">{row.custodianName}</div>
        </div>
      ),
    },
    {
      header: "Account Code",
      accessor: (row: DemoCashFloat) => (
        <span className="font-mono text-xs text-[var(--ink-2)]">
          {row.accountCode} ({accountNames[row.accountCode] ?? "Petty Cash Float"})
        </span>
      ),
    },
    {
      header: "Issued",
      accessor: (row: DemoCashFloat) => (
        <span className="font-mono text-xs">{fmt(row.issuedAmount)}</span>
      ),
    },
    {
      header: "Spent (Approved)",
      accessor: (row: DemoCashFloat) => (
        <span className="font-mono text-xs text-[var(--danger)]">{fmt(row.spentAmount)}</span>
      ),
    },
    {
      header: "Derived Available Balance",
      accessor: (row: DemoCashFloat) => (
        <div>
          <div className="font-mono font-bold text-sm text-[var(--ok)]">{fmt(available(row))}</div>
          {row.pendingAmount > 0 && (
            <div className="text-[10px] text-[var(--warning)] font-mono">Pending: {fmt(row.pendingAmount)}</div>
          )}
        </div>
      ),
    },
    {
      header: "Status",
      accessor: (row: DemoCashFloat) => <StatusPill status={row.status} />,
    },
    {
      header: "Actions",
      accessor: (row: DemoCashFloat) => (
        <div className="flex items-center gap-2">
          <button
            onClick={() => openEditFloat(row)}
            className="flex items-center gap-1 px-3 min-h-[44px] rounded-full text-xs font-bold bg-white border border-gray-300 text-gray-700 hover:border-[#FF6600] hover:text-[#FF6600]"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
          <DeleteButton
            recordName={`petty cash float — "${row.siteName}, ${fmt(row.issuedAmount)}"`}
            onDelete={() => DemoStore.deleteCashFloat(row.id)}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)] font-[family-name:var(--font-display)]">
            Cash Floats & Custodian Balances
          </h1>
          <p className="text-sm text-[var(--ink-3)] mt-1">
            Petty cash issued to site supervisors. Available balance is derived from each float&apos;s issued, spent and pending amounts, and every float is shared live with all users.
          </p>
        </div>

        <Button
          variant="primary"
          onClick={() => { setEditingFloat(null); setIssueError(""); setShowIssueModal(true); }}
          className="flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          <span>Issue Cash Float</span>
        </Button>
      </div>

      <div className="p-3 bg-[var(--surface-sunk)] border border-[var(--line)] rounded-[var(--radius-control)] text-xs text-[var(--ink-2)] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[var(--ok)] shrink-0" />
          <span>
            <strong>How it posts:</strong> Issuing a float creates its own ledger account (next free 102x code) and posts <code>Dr Cash Float / Cr Operating Bank (1010)</code> to the General Journal — check Financial Ledgers to see the entry. Closing a float here removes the custody record; its ledger account and journal history always remain.
          </span>
        </div>
      </div>

      <Panel title={`Active Custodian Floats (${floatsList.length})`}>
        <DataTable
          columns={columns}
          data={floatsList}
          keyExtractor={(item) => item.id}
        />
        {floatsList.length === 0 && (
          <p className="text-sm text-gray-500 py-4 text-center">No cash floats yet. Issue the first float with the button above.</p>
        )}
      </Panel>

      {showIssueModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={(e) => { if (e.target === e.currentTarget) setShowIssueModal(false); }}>
          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)] max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
              <h2 className="text-base font-bold text-[var(--ink)] font-[family-name:var(--font-display)]">
                {editingFloat ? `Edit Float — A/C ${editingFloat.accountCode}` : "Issue Petty Cash Float"}
              </h2>
              <button
                onClick={() => setShowIssueModal(false)}
                className="text-xs text-[var(--ink-3)] hover:text-[var(--ink)]"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleIssue} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">Target Site</label>
                <select
                  value={site}
                  onChange={(e) => setSite(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-[var(--surface-sunk)] border border-[var(--line)] rounded-[var(--radius-control)] text-[var(--ink)]"
                >
                  {siteOptions.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <Input
                label="Custodian Employee"
                value={custodian}
                onChange={(e) => setCustodian(e.target.value)}
                required
              />

              {editingFloat ? (
                <p className="text-xs text-[var(--ink-2)] bg-[var(--surface-sunk)] border border-[var(--line)] rounded-[var(--radius-control)] px-3 py-2.5">
                  Float amount <strong className="text-[var(--ink)]">{fmt(editingFloat.issuedAmount)}</strong> is locked —
                  it is posted in the journal against account {editingFloat.accountCode}. To change the money,
                  close this float and issue a new one.
                </p>
              ) : (
                <Input
                  label="Float Amount (PKR / Rs.)"
                  type="number"
                  step="1"
                  min="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              )}

              {issueError && <p className="text-xs font-semibold text-red-600">{issueError}</p>}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--line)]">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowIssueModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  {editingFloat ? "Save Changes" : "Issue Float & Post Journal"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
