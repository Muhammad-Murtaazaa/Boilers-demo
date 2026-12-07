"use client";

import { X, Search, MousePointerClick, RotateCcw, LifeBuoy } from "lucide-react";

const ROLE_GUIDE: { role: string; pages: string }[] = [
  { role: "Boiler Foreman", pages: "Steam Records and Maintenance — log steam, report faults." },
  { role: "Site Supervisor", pages: "Fuel Deliveries, Expenses & Vouchers and Petty Cash — keep your site running day to day." },
  { role: "Accounts & Finance", pages: "Invoicing, Financial Ledgers, Expenses and Reports — bills, payments, the books, and one-page summaries you can print or send on WhatsApp." },
  { role: "Plant Manager", pages: "Dashboard first — the whole fleet at a glance — and Reports for the full picture (costs, steam, stock) in plain words." },
  { role: "Super Admin", pages: "Everything, plus System Settings for users and permissions." },
];

export default function HelpModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  const showWelcomeAgain = () => {
    try {
      localStorage.removeItem("stoker-welcome-dismissed");
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event("stoker:show-welcome"));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center px-3 py-6" role="dialog" aria-modal="true" aria-label="Help and getting started">
      <button aria-label="Close help" onClick={onClose} className="absolute inset-0 bg-black/50 backdrop-blur-[2px] cursor-default" />
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-gray-200 overflow-hidden max-h-full flex flex-col">
        <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-gray-100 shrink-0">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-orange-50 border border-orange-200 flex items-center justify-center text-[#FF6600]">
              <LifeBuoy className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold tracking-tight font-[family-name:var(--font-display)] text-gray-900">
                Getting Started
              </h2>
              <p className="text-xs text-gray-500">Two minutes and you know the whole system.</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close help"
            className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-6">
          <p className="text-sm text-gray-600 leading-relaxed">
            Stoker Boilers keeps track of every boiler at every client site — who is running it,
            what it costs each day, and what steam it produces. Everything you change is saved
            automatically and shared live — everyone using the software sees the same data,
            so please treat shared changes (and especially Reset) with care.
          </p>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">Your first steps</h3>
            <ol className="space-y-3">
              <li className="flex gap-3">
                <span className="w-7 h-7 rounded-full bg-[#FF6600] text-white text-xs font-extrabold flex items-center justify-center shrink-0">1</span>
                <p className="text-sm text-gray-700"><strong>Pick your role.</strong> Tap your name at the top right and choose the person whose job you want to try. The sidebar then shows a simple view with just your pages.</p>
              </li>
              <li className="flex gap-3">
                <span className="w-7 h-7 rounded-full bg-[#FF6600] text-white text-xs font-extrabold flex items-center justify-center shrink-0">2</span>
                <p className="text-sm text-gray-700"><strong>Use the menu on the left.</strong> Every page you need is there — Dashboard is your home page with all boilers and quick actions.</p>
              </li>
              <li className="flex gap-3">
                <span className="w-7 h-7 rounded-full bg-[#FF6600] text-white text-xs font-extrabold flex items-center justify-center shrink-0">3</span>
                <p className="text-sm text-gray-700 flex items-start gap-1.5">
                  <Search className="w-4 h-4 text-[#FF6600] shrink-0 mt-0.5" />
                  <span><strong>Search anything.</strong> Press <strong>Ctrl+K</strong> (or tap Search) and type a boiler, a person, a site or a page — no need to remember where things live.</span>
                </p>
              </li>
              <li className="flex gap-3">
                <span className="w-7 h-7 rounded-full bg-[#FF6600] text-white text-xs font-extrabold flex items-center justify-center shrink-0">4</span>
                <p className="text-sm text-gray-700 flex items-start gap-1.5">
                  <RotateCcw className="w-4 h-4 text-[#FF6600] shrink-0 mt-0.5" />
                  <span><strong>Nothing can break.</strong> This is a demo — try everything. <strong>Reset Demo</strong> in the sidebar puts all the data back the way it was.</span>
                </p>
              </li>
            </ol>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">Adding a site or a boiler</h3>
            <ul className="space-y-2">
              <li className="flex gap-3 bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3">
                <MousePointerClick className="w-4 h-4 text-[#FF6600] shrink-0 mt-0.5" />
                <p className="text-sm text-gray-700"><strong>Add a site:</strong> Go to <strong>Client Sites</strong> and tap <strong>＋ Add Site</strong>. Enter the client, the site name and its first boiler — the site appears on the Dashboard, in every site dropdown and in Reports straight away, for everyone.</p>
              </li>
              <li className="flex gap-3 bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3">
                <MousePointerClick className="w-4 h-4 text-[#FF6600] shrink-0 mt-0.5" />
                <p className="text-sm text-gray-700"><strong>Add a boiler:</strong> Go to <strong>Boilers Fleet → Register Boiler</strong>. Pick the boiler&apos;s site from the list, or choose <strong>“＋ Add new site…”</strong> to set up a brand-new site in the same form.</p>
              </li>
              <li className="flex gap-3 bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3">
                <MousePointerClick className="w-4 h-4 text-[#FF6600] shrink-0 mt-0.5" />
                <p className="text-sm text-gray-700"><strong>Fix a mistake:</strong> Almost every list has an <strong>Edit</strong> (pencil) button on each row — it opens the same form, already filled in. Money records stay honest: editing an expense or an unpaid invoice re-posts its journal entry, and a paid invoice&apos;s amount is locked.</p>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">Verifying fuel entries</h3>
            <ul className="space-y-2">
              <li className="flex gap-3 bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3">
                <MousePointerClick className="w-4 h-4 text-[#FF6600] shrink-0 mt-0.5" />
                <p className="text-sm text-gray-700"><strong>Field first, office second.</strong> When a fuel truck arrives, the field team records it from the parchi — vehicle number, item, vendor, weight, driver — with <strong>no rate</strong>. The entry waits as <strong>Pending Verification</strong>: it is not in stock, not in the ledgers, not in any total.</p>
              </li>
              <li className="flex gap-3 bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3">
                <MousePointerClick className="w-4 h-4 text-[#FF6600] shrink-0 mt-0.5" />
                <p className="text-sm text-gray-700"><strong>The office approves.</strong> On <strong>Deliveries</strong>, the amber <strong>Pending Verification</strong> queue lists every waiting entry and how many days it has waited (the Dashboard and the menu badge show the same count). Check the parchi, <strong>set the rate</strong> — the vendor&apos;s usual rate is pre-filled — and approve, or reject with a reason the field team can see. Only after approval can the load be confirmed delivered, which stocks it in and posts it.</p>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">Vendor &amp; client ledgers</h3>
            <ul className="space-y-2">
              <li className="flex gap-3 bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3">
                <MousePointerClick className="w-4 h-4 text-[#FF6600] shrink-0 mt-0.5" />
                <p className="text-sm text-gray-700"><strong>Vendor Ledgers</strong> (in <strong>Financial Ledgers</strong>): pick a fuel vendor and see every load we took from them — vehicle, item, weight, rate, amount — every payment we made, and the running balance we still owe. <strong>Record Payment</strong> pays by cash or by bank cheque; the system refuses to pay more than the vendor is owed. You can also pay from the vendor&apos;s card in <strong>Procurement → Vendors</strong>, and print or download the statement to share with the vendor.</p>
              </li>
              <li className="flex gap-3 bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3">
                <MousePointerClick className="w-4 h-4 text-[#FF6600] shrink-0 mt-0.5" />
                <p className="text-sm text-gray-700"><strong>Client Ledgers</strong> (same place): pick a factory client and see every steam bill — tons, tariff, tax, total — every payment they made (with the cheque number), and what they still owe us. On <strong>Invoicing</strong>, <strong>Record Payment</strong> lets you choose cash or a bank account and enter the cheque number.</p>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">Bank statements</h3>
            <ul className="space-y-2">
              <li className="flex gap-3 bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3">
                <MousePointerClick className="w-4 h-4 text-[#FF6600] shrink-0 mt-0.5" />
                <p className="text-sm text-gray-700"><strong>Bank &amp; Cash Statements</strong> (in <strong>Financial Ledgers</strong>) reads like a real bank statement: pick an account — the main cash account, the Meezan Bank current account, or a petty-cash float — and see money in, money out, the cheque number and the party on each line, with a running balance. Vendor payments and client receipts flow here automatically.</p>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">Client rates &amp; tax</h3>
            <ul className="space-y-2">
              <li className="flex gap-3 bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3">
                <MousePointerClick className="w-4 h-4 text-[#FF6600] shrink-0 mt-0.5" />
                <p className="text-sm text-gray-700"><strong>Settings → Client Rates &amp; Tax</strong> holds each client&apos;s agreed steam tariff (Rs. per ton) and tax setup. Picking a client on a new invoice fills these in; you can still adjust them for that one bill. <strong>Tax borne by the client</strong> adds the tax on top of the bill. <strong>Tax borne by the company</strong> means the tariff already includes the tax — the client pays the plain subtotal and the tax portion inside it is shown on the bill as ours.</p>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">What should I use? (by job)</h3>
            <ul className="space-y-2">
              {ROLE_GUIDE.map((r) => (
                <li key={r.role} className="flex gap-3 bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3">
                  <MousePointerClick className="w-4 h-4 text-[#FF6600] shrink-0 mt-0.5" />
                  <p className="text-sm text-gray-700"><strong>{r.role}:</strong> {r.pages}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-gray-100 flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={showWelcomeAgain}
            className="px-4 py-2.5 min-h-[44px] rounded-full bg-[#FF6600] hover:bg-[#e55c00] text-white text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] focus-visible:ring-offset-2"
          >
            Show the welcome banner again
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2.5 min-h-[44px] rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
