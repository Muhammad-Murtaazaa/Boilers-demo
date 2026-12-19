"use client";

import {
  X,
  Search,
  MousePointerClick,
  RotateCcw,
  LifeBuoy,
  Smartphone,
  ClipboardCheck,
  BookOpen,
  Warehouse,
  BarChart3,
  Users,
} from "lucide-react";

const ROLE_GUIDE: { role: string; pages: string }[] = [
  {
    role: "Foreman",
    pages:
      "Works in the Field App on his phone — fuel loads, steam, expenses, warehouse and his staff's salary. In this console he only sees the Dashboard.",
  },
  {
    role: "Accounts",
    pages:
      "Approvals, Fuel Deliveries, Ledgers, Expenses, Reports and Payroll — rates, payments, receipts and the books.",
  },
  {
    role: "Plant Manager",
    pages:
      "Dashboard, Fuel Deliveries, Warehouse, Steam Log, Boilers, Sites and Reports — the whole operation at a glance.",
  },
  {
    role: "Admin",
    pages: "Everything, plus Maintenance and Settings (vendors, sites, users, fuel items, accounts).",
  },
];

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">{title}</h3>
      <ul className="space-y-2">{children}</ul>
    </div>
  );
}

function Item({
  icon: Icon,
  children,
}: {
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-3 bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3">
      <Icon className="w-4 h-4 text-[#FF6600] shrink-0 mt-0.5" />
      <p className="text-sm text-gray-700">{children}</p>
    </li>
  );
}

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
              <p className="text-xs text-gray-500">How fuel, steam and money move through the system.</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close help"
            className="w-11 h-11 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-6">
          <p className="text-sm text-gray-600 leading-relaxed">
            Vendors send fuel by vehicle load to the factories where our boilers run. The foreman
            records each load from his phone, the office adds the rate and approves it, and the
            ledgers, warehouse stock and reports update by themselves. Steam sold to the factory
            works the same way. Everything is saved automatically and shared live — everyone sees
            the same data, so treat shared changes (and especially Reset) with care.
          </p>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">Your first steps</h3>
            <ol className="space-y-3">
              <li className="flex gap-3">
                <span className="w-7 h-7 rounded-full bg-[#FF6600] text-white text-xs font-extrabold flex items-center justify-center shrink-0">1</span>
                <p className="text-sm text-gray-700"><strong>Pick your role.</strong> Tap your name at the top right and choose the person whose job you want to try. The sidebar then shows just that job&apos;s pages.</p>
              </li>
              <li className="flex gap-3">
                <span className="w-7 h-7 rounded-full bg-[#FF6600] text-white text-xs font-extrabold flex items-center justify-center shrink-0">2</span>
                <p className="text-sm text-gray-700"><strong>Check Approvals.</strong> The number on the Approvals menu is how many entries are waiting. Nothing counts in any ledger or total until it is approved.</p>
              </li>
              <li className="flex gap-3">
                <span className="w-7 h-7 rounded-full bg-[#FF6600] text-white text-xs font-extrabold flex items-center justify-center shrink-0">3</span>
                <p className="text-sm text-gray-700 flex items-start gap-1.5">
                  <Search className="w-4 h-4 text-[#FF6600] shrink-0 mt-0.5" />
                  <span><strong>Search anything.</strong> Press <strong>Ctrl+K</strong> and type a vehicle number, a vendor, a factory, a person or a page.</span>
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

          <Section title="The foreman enters, the office approves">
            <Item icon={Smartphone}>
              <strong>Field App first.</strong> When a fuel vehicle arrives at the factory, the
              foreman opens the <strong>Field App</strong> and enters the vehicle number, vendor,
              fuel item and quantity in <strong>Monds</strong>, and attaches the receipt (parchi)
              photo. He never enters a rate. He does the same for steam by shift and for site
              expenses like Diesel and Food.
            </Item>
            <Item icon={ClipboardCheck}>
              <strong>Approvals + rate.</strong> Those entries wait in <strong>Approvals</strong> as
              Pending — not in stock, not in any ledger, not in any total. Open one, check the
              receipt photo, and the <strong>rate per Mond</strong> is already filled with the
              vendor&apos;s usual rate. Adjust it if needed, see the amount (Monds × rate), and
              approve — or reject with a reason the foreman can see. Steam is approved the same
              way with the factory&apos;s rate per ton.
            </Item>
            <Item icon={MousePointerClick}>
              <strong>What approval does.</strong> An approved fuel load credits the vendor&apos;s
              ledger (a PV voucher) and adds the Monds to that factory&apos;s warehouse stock.
              Approved steam debits the factory client&apos;s ledger (an SV voucher). Approved
              expenses come out of cash or bank. All of it happens on its own — there is no
              separate voucher or invoice step.
            </Item>
          </Section>

          <Section title="Ledgers and money">
            <Item icon={BookOpen}>
              <strong>Ledgers</strong> has three tabs. <strong>Vendor</strong>: every load we took
              from that vendor (vehicle, item, Monds, rate, amount), every payment, and the
              balance we still owe. <strong>Client</strong>: every steam sale to that factory,
              every receipt, and what they still owe us. <strong>Bank &amp; Cash</strong>: the
              Alfalah Bank BPT account and the Cash Account, line by line with cheque numbers.
            </Item>
            <Item icon={MousePointerClick}>
              <strong>Payments and receipts</strong> are recorded from Ledgers. Paying a vendor by
              cheque creates a CP voucher; a client&apos;s cheque received creates a CR voucher.
              Cash needs no cheque number. The party ledger and the bank/cash ledger both move
              together, so they always agree.
            </Item>
          </Section>

          <Section title="Warehouse, expenses and steam">
            <Item icon={Warehouse}>
              <strong>Warehouse</strong> shows fuel stock at each factory, item by item: received
              (approved loads) minus dispatched/consumed (the foreman&apos;s out-entries from the
              app) equals the balance on hand. You can also record a dispatch-out here.
            </Item>
            <Item icon={MousePointerClick}>
              <strong>Expenses</strong> lists every site expense by category — Diesel, Fuel, Food,
              Purchase, Salary, Entertainment, Misc — with category totals on top. Foreman
              expenses wait in Approvals; expenses you add here in the office can go straight in.
            </Item>
            <Item icon={MousePointerClick}>
              <strong>Steam Log</strong> is the shift-wise steam record per factory. Approved
              steam is what the client is billed for in their ledger.
            </Item>
          </Section>

          <Section title="Reports">
            <Item icon={BarChart3}>
              <strong>Reports</strong> is where the month-end answers live: Raw Items Received
              (vendor-wise or factory-wise, Monds and value), Vendor Report, Factory Report,
              Vendor × Factory, Expense Report, Warehouse Stock, Steam Report and the cheque
              register. Pick a date range, then print or download CSV. Only approved entries are
              counted — pending ones are shown as a separate note.
            </Item>
          </Section>

          <Section title="Payroll">
            <Item icon={Users}>
              <strong>Payroll</strong> keeps each foreman&apos;s staff per factory and their
              monthly salary. Mark a salary paid here, or the foreman disburses it from the Field
              App — paid salary comes out of the Cash Account automatically.
            </Item>
          </Section>

          <Section title="What should I use? (by job)">
            {ROLE_GUIDE.map((r) => (
              <Item key={r.role} icon={MousePointerClick}>
                <strong>{r.role}:</strong> {r.pages}
              </Item>
            ))}
          </Section>
        </div>

        <div className="px-6 py-4 border-t border-gray-100 flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={showWelcomeAgain}
            className="px-4 min-h-[44px] rounded-full bg-[#FF6600] hover:bg-[#e55c00] text-white text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600] focus-visible:ring-offset-2"
          >
            Show the welcome banner again
          </button>
          <button
            onClick={onClose}
            className="px-4 min-h-[44px] rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6600]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
