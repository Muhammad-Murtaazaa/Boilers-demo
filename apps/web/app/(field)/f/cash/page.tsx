"use client";

import { useEffect, useState } from "react";
import { Button, Input } from "@stoker/ui";
import { enqueueFieldCommand, drainOutbox } from "@stoker/field-sync";
import { ArrowRightLeft, CheckCircle2, History } from "lucide-react";
import { DemoStore, DemoCashFloat } from "../../../demo-store";

// Petty Cash (field) — reads the SAME shared cash floats as the console
// Petty Cash page. Previously this page showed a hard-coded Rs. 127,500
// balance, the recipient <select> was never read (every transfer went
// from float …0001 to …0002 regardless of the choice), and a blank or
// invalid amount threw inside BigInt() with only a console.error.
export default function FieldCashPage() {
  const [floats, setFloats] = useState<DemoCashFloat[]>([]);
  const [transferAmount, setTransferAmount] = useState<string>("");
  const [recipientFloatId, setRecipientFloatId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const refresh = () => setFloats(DemoStore.getCashFloats());
    refresh();
    const unsub = DemoStore.subscribe(refresh);
    return () => unsub();
  }, []);

  const activeUser = DemoStore.getActiveUser();
  const myFloat =
    floats.find((f) => f.custodianName === activeUser?.name && f.status === "active") ??
    floats.find((f) => f.status === "active") ??
    floats[0];
  const recipients = floats.filter((f) => myFloat && f.id !== myFloat.id);
  const available = myFloat ? myFloat.issuedAmount - myFloat.spentAmount - myFloat.pendingAmount : 0;

  // Recent activity: the journal postings that created these floats.
  const floatTxns = DemoStore.getJournalEntries().filter((je) => je.sourceType === "Petty Cash Float");

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(transferAmount);
    if (!myFloat) {
      setError("No cash float is assigned yet — ask Accounts to issue one from the Petty Cash page.");
      return;
    }
    if (!recipientFloatId) {
      setError("Choose which float receives this cash.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a transfer amount above Rs. 0.");
      return;
    }
    if (amount > available) {
      setError(`That is more than this float holds — Rs. ${available.toLocaleString("en-PK")} is available.`);
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const amountMinor = BigInt(Math.round(amount * 100));
      await enqueueFieldCommand({
        name: "cash.transfer",
        payload: {
          fromFloatId: myFloat.id,
          toFloatId: recipientFloatId,
          amountMinor: amountMinor.toString(),
          currency: "PKR",
        },
      });

      await drainOutbox().catch(() => {});
      setSubmitted(true);
      setTimeout(() => setSubmitted(false), 3000);
    } catch (err) {
      console.error(err);
      setError("The transfer could not be queued — please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Balance Card — from the shared float record */}
      <div className="p-4 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)]">
        <div className="text-xs text-[var(--ink-3)] font-medium">
          Your Custody Float{myFloat ? ` — ${myFloat.custodianName} (${myFloat.siteName})` : ""}
        </div>
        <div className="text-3xl font-extrabold mt-1 text-[var(--ink)] font-[family-name:var(--font-display)]">
          Rs. {available.toLocaleString("en-PK")}
        </div>
        {myFloat ? (
          <div className="flex items-center justify-between text-xs text-[var(--ink-2)] mt-2 pt-2 border-t border-[var(--line)]">
            <span>Issued: Rs. {myFloat.issuedAmount.toLocaleString("en-PK")}</span>
            <span>Spent: Rs. {myFloat.spentAmount.toLocaleString("en-PK")}</span>
            <span>Pending: Rs. {myFloat.pendingAmount.toLocaleString("en-PK")}</span>
          </div>
        ) : (
          <div className="text-xs text-[var(--ink-2)] mt-2 pt-2 border-t border-[var(--line)]">
            No float has been issued yet.
          </div>
        )}
      </div>

      {submitted && (
        <div className="p-3 bg-[var(--ok-sunk)] border border-[var(--ok-line)] text-[var(--ok)] rounded-[var(--radius-control)] flex items-center gap-2 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4" />
          <span>Handover transfer logged & queued to outbox!</span>
        </div>
      )}

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-[var(--radius-control)] text-xs font-medium">
          {error}
        </div>
      )}

      {/* Transfer Cash Form */}
      <form onSubmit={handleTransfer} className="p-4 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)] space-y-4">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="w-4 h-4 text-[var(--primary)]" />
          <h2 className="text-sm font-semibold text-[var(--ink)]">Hand Over Cash to Another Float</h2>
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">Recipient Float</label>
          <select
            value={recipientFloatId}
            onChange={(e) => setRecipientFloatId(e.target.value)}
            className="w-full h-10 px-3 text-sm bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-control)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
          >
            <option value="">Select a float…</option>
            {recipients.map((f) => (
              <option key={f.id} value={f.id}>
                {f.custodianName} — {f.siteName} (A/C {f.accountCode})
              </option>
            ))}
          </select>
        </div>

        <Input
          label="Transfer Amount (PKR / Rs.)"
          type="number"
          step="1"
          min="1"
          placeholder="e.g. 5000"
          value={transferAmount}
          onChange={(e) => setTransferAmount(e.target.value)}
          required
        />

        <Button
          type="submit"
          variant="primary"
          className="w-full h-11"
          disabled={submitting}
        >
          {submitting ? "Processing..." : "Confirm Cash Handover"}
        </Button>
      </form>

      {/* Recent Activity — real float postings from the shared journal */}
      <div className="p-4 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)]">
        <div className="flex items-center gap-2 mb-2 text-xs font-semibold text-[var(--ink-2)]">
          <History className="w-4 h-4" />
          <span>Recent Float Postings (from Ledgers)</span>
        </div>
        {floatTxns.length === 0 ? (
          <p className="text-xs text-[var(--ink-3)] py-2">
            No float postings yet. Issuing a float on the console Petty Cash page posts here automatically.
          </p>
        ) : (
          <div className="divide-y divide-[var(--line)] text-xs">
            {floatTxns.slice(0, 5).map((je) => (
              <div key={je.id} className="py-2 flex items-center justify-between">
                <div>
                  <div className="font-medium text-[var(--ink)]">{je.narration}</div>
                  <div className="text-[10px] text-[var(--ink-3)]">{je.entryNo} • {je.date}</div>
                </div>
                <span className="font-semibold text-[var(--ok)]">+Rs. {je.debitAmount.toLocaleString("en-PK")}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
