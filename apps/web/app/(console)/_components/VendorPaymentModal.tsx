"use client";

import { useEffect, useState } from "react";
import { Button, Input } from "@stoker/ui";
import { DemoStore, type DemoSupplier } from "../../demo-store";

// Record a payment to a fuel vendor against their ledger balance.
// Used by the Vendor Ledger (Financial Ledgers) and the Suppliers list
// (Procurement) so both surfaces post identically: Dr Accounts Payable /
// Cr Cash (1010) or the chosen bank account, cheque number carried onto
// the journal entry for the bank statement. The store refuses payments
// above the vendor's outstanding balance.
export default function VendorPaymentModal({
  supplier,
  onClose,
}: {
  supplier: DemoSupplier | null;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"cash" | "bank">("bank");
  const [accountCode, setAccountCode] = useState("1030");
  const [chequeNo, setChequeNo] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [outstanding, setOutstanding] = useState(0);
  const [bankAccounts, setBankAccounts] = useState<Array<{ code: string; name: string }>>([]);

  useEffect(() => {
    if (!supplier) return;
    setAmount("");
    setMethod("bank");
    setAccountCode("1030");
    setChequeNo("");
    setNote("");
    setError("");
    setOutstanding(DemoStore.getVendorOutstanding(supplier.id));
    setBankAccounts(DemoStore.getBankAccounts().map((a) => ({ code: a.code, name: a.name })));
  }, [supplier]);

  if (!supplier) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError("Enter a payment amount above 0.");
      return;
    }
    if (amt > outstanding) {
      setError(`That is more than we owe ${supplier.name} — outstanding is Rs. ${outstanding.toLocaleString("en-PK")}.`);
      return;
    }
    if (method === "bank" && !chequeNo.trim()) {
      setError("Bank payments need the cheque number — it appears on the bank statement.");
      return;
    }
    const rec = DemoStore.addVendorPayment({
      supplierId: supplier.id,
      supplierName: supplier.name,
      amount: amt,
      method,
      bankAccountCode: method === "bank" ? accountCode : undefined,
      chequeNo: method === "bank" ? chequeNo.trim() : undefined,
      note: note.trim() || undefined,
      recordedBy: DemoStore.getActiveUser().name,
    });
    if (!rec) {
      setError("The payment was refused — check the amount against the outstanding balance.");
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)] max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
          <h2 className="text-base font-bold text-[var(--ink)]">
            Pay Vendor — {supplier.name}
          </h2>
          <button onClick={onClose} className="text-xs text-[var(--ink-3)] hover:text-[var(--ink)]" aria-label="Close">✕</button>
        </div>
        <p className="text-xs text-[var(--ink-2)]">
          We currently owe this vendor{" "}
          <strong className="text-[var(--ink)]">Rs. {outstanding.toLocaleString("en-PK")}</strong>{" "}
          for approved fuel loads. The payment posts Dr Accounts Payable / Cr {method === "bank" ? "Bank" : "Cash"} and appears on the vendor ledger and the bank statement.
        </p>
        <form onSubmit={submit} className="space-y-4">
          <Input label="Amount (Rs.)" type="number" step="1" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMethod("cash")}
              className={`rounded-xl border px-3 py-2.5 text-left ${method === "cash" ? "border-[#FF6600] bg-orange-50" : "border-[var(--line)]"}`}
            >
              <span className="block text-xs font-bold text-[var(--ink)]">Cash</span>
              <span className="block text-[11px] text-[var(--ink-3)] mt-0.5">Paid from the main cash account (1010)</span>
            </button>
            <button
              type="button"
              onClick={() => setMethod("bank")}
              className={`rounded-xl border px-3 py-2.5 text-left ${method === "bank" ? "border-[#FF6600] bg-orange-50" : "border-[var(--line)]"}`}
            >
              <span className="block text-xs font-bold text-[var(--ink)]">Bank / Cheque</span>
              <span className="block text-[11px] text-[var(--ink-3)] mt-0.5">Cheque number goes on the statement</span>
            </button>
          </div>
          {method === "bank" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-[var(--ink-2)]">Pay From Account</span>
                <select value={accountCode} onChange={(e) => setAccountCode(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm">
                  {bankAccounts.map((a) => (
                    <option key={a.code} value={a.code}>{a.code} — {a.name}</option>
                  ))}
                </select>
              </label>
              <Input label="Cheque Number" value={chequeNo} onChange={(e) => setChequeNo(e.target.value)} placeholder="e.g. MBL-778899" required />
            </div>
          )}
          <Input label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Against October loads" />
          {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--line)]">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary">Record Payment</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
