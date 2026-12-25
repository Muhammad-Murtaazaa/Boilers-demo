"use client";

import { useRef, useState } from "react";
import { BadgeCheck, Banknote, History, Info, Phone, UserX, Users } from "lucide-react";
import { DemoStore } from "../../../demo-store";
import type { SalaryRecord, StaffMember } from "../../../demo-store";
import {
  Banner,
  EmptyState,
  PageHeader,
  SiteBar,
  cardCls,
  currentMonthPKT,
  fmtDate,
  fmtRs,
  inputCls,
  labelCls,
  monthLabel,
  recentMonths,
  todayPKT,
  useFieldContext,
} from "../_components/field-kit";

/** One payable line: a person + a month (record may not exist yet). */
interface PayTarget {
  member: StaffMember;
  month: string;
  record: SalaryRecord | null;
  amount: number;
}

export default function FieldStaffPage() {
  const ctx = useFieldContext();
  const currentMonth = currentMonthPKT();

  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  // Confirm/pay state keyed by `${staffId}:${month}` so the same person can
  // appear in the month list, older-pending and left-staff sections without
  // the confirm panels colliding.
  const [confirmingKey, setConfirmingKey] = useState<string | null>(null);
  const [payingKey, setPayingKey] = useState<string | null>(null);
  const payingRef = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const siteStaff = DemoStore.getStaff().filter((s) => s.siteId === ctx.siteId);
  const activeStaff = siteStaff
    .filter((s) => s.status === "active")
    .sort((a, b) => a.name.localeCompare(b.name));
  const leftStaff = siteStaff
    .filter((s) => s.status === "left")
    .sort((a, b) => a.name.localeCompare(b.name));
  const salaryRecords = DemoStore.getSalaryRecords();
  const memberById = new Map(siteStaff.map((s) => [s.id, s]));

  const recordFor = (staffId: string, month: string): SalaryRecord | null =>
    salaryRecords.find((r) => r.staffId === staffId && r.month === month) ?? null;

  // Month selector: current + previous 11 months, plus any older month that
  // still has a pending record for this site (so nothing pending is ever
  // unreachable), newest first. Future months are never offered.
  const pendingRecords = salaryRecords
    .filter(
      (r) =>
        r.status === "pending" && r.month <= currentMonth && memberById.has(r.staffId)
    )
    .sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0));
  const monthOptions = Array.from(
    new Set([...recentMonths(12), ...pendingRecords.map((r) => r.month)])
  )
    .filter((m) => m <= currentMonth)
    .sort((a, b) => (a < b ? 1 : -1));

  const paidInSelected = activeStaff.filter(
    (s) => recordFor(s.id, selectedMonth)?.status === "paid"
  ).length;

  // Older/other-month pending for ACTIVE staff (selected month is covered
  // by the main list). Left staff get their own section below.
  const olderPending: PayTarget[] = pendingRecords
    .filter((r) => r.month !== selectedMonth)
    .flatMap((r) => {
      const member = memberById.get(r.staffId);
      if (!member || member.status !== "active") return [];
      return [{ member, month: r.month, record: r, amount: r.amount }];
    });

  // Left staff: only existing pending records are payable here — never
  // create a fresh record for someone who has left.
  const leftPending: PayTarget[] = pendingRecords.flatMap((r) => {
    const member = memberById.get(r.staffId);
    if (!member || member.status !== "left") return [];
    return [{ member, month: r.month, record: r, amount: r.amount }];
  });
  const leftWithPendingIds = new Set(leftPending.map((t) => t.member.id));

  const handlePay = (target: PayTarget) => {
    const key = `${target.member.id}:${target.month}`;
    if (payingRef.current) return; // double-tap: a pay is already in flight
    payingRef.current = key;
    setPayingKey(key);
    setError(null);
    setSuccess(null);
    try {
      // Create the month's record on demand (at the person's monthly
      // salary) so the current month can always be paid from the app,
      // even when the office has not generated payroll yet. ensure is
      // idempotent and returns the existing record when there is one.
      const record =
        target.record ?? DemoStore.ensureSalaryRecord(target.member.id, target.month);
      if (!record) {
        setError(
          `${target.member.name} ka ${monthLabel(target.month)} salary record nahi ban saka — office se check karwayein.`
        );
        return;
      }
      if (record.status === "paid") {
        setError(
          `${target.member.name} ko ${monthLabel(target.month)} ki salary pehle se paid hai${
            record.paidBy ? ` (${record.paidBy})` : ""
          } — dobara nahi di gayi.`
        );
        return;
      }
      // Store refuses already-paid records, so a double-pay cannot post
      // twice even if this handler somehow runs again.
      const updated = DemoStore.markSalaryPaid(record.id, ctx.enteredBy, todayPKT());
      if (!updated) {
        setError(
          `${target.member.name} ki salary mark nahi hui — shayad pehle se paid hai. Page refresh kar ke check karein.`
        );
        return;
      }
      setSuccess(
        `${target.member.name} ko ${monthLabel(target.month)} ki salary ${fmtRs(updated.amount)} de di gayi. Ye software payroll mein bhi paid dikhegi.`
      );
    } finally {
      payingRef.current = null;
      setPayingKey(null);
      setConfirmingKey(null);
    }
  };

  const renderPayControls = (target: PayTarget) => {
    const key = `${target.member.id}:${target.month}`;
    const confirming = confirmingKey === key;
    const paying = payingKey === key;
    const anyPaying = payingKey !== null;

    if (target.record?.status === "paid") {
      return (
        <div className="flex items-center gap-2 text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2.5">
          <BadgeCheck className="w-5 h-5 shrink-0" />
          <span>
            {monthLabel(target.month)} salary paid · {fmtRs(target.record.amount)}
            {target.record.paidDate ? ` · ${fmtDate(target.record.paidDate)}` : ""}
            {target.record.paidBy ? ` · by ${target.record.paidBy}` : ""}
          </span>
        </div>
      );
    }

    if (!confirming) {
      return (
        <button
          type="button"
          disabled={anyPaying}
          onClick={() => {
            setError(null);
            setSuccess(null);
            setConfirmingKey(key);
          }}
          className="w-full min-h-[56px] bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-50 text-white font-extrabold text-base rounded-2xl flex items-center justify-center gap-2 transition-colors"
        >
          <Banknote className="w-5 h-5" />
          Salary dein · {fmtRs(target.amount)} · {monthLabel(target.month)}
        </button>
      );
    }

    return (
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 space-y-2.5">
        <p className="text-sm font-bold text-amber-900">
          Confirm karein: {target.member.name} ko {monthLabel(target.month)} ki{" "}
          {fmtRs(target.amount)} salary de di hai?
          {!target.record
            ? " (Is mahine ka record abhi bana nahi — confirm karte hi record ban kar paid ho jayega.)"
            : ""}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={anyPaying}
            onClick={() => handlePay(target)}
            className="min-h-[52px] bg-emerald-600 active:bg-emerald-800 disabled:opacity-50 text-white font-extrabold rounded-xl"
          >
            {paying ? "De rahe hain…" : "Haan, de di"}
          </button>
          <button
            type="button"
            disabled={anyPaying}
            onClick={() => setConfirmingKey(null)}
            className="min-h-[52px] bg-white border border-gray-300 text-gray-700 font-extrabold rounded-xl disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  };

  const renderMemberHead = (member: StaffMember, amount: number, amountNote: string) => (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-base font-extrabold text-gray-900">{member.name}</div>
        <div className="text-xs text-gray-500 font-medium">
          {member.role}
          {member.phone ? (
            <>
              {" · "}
              <a href={`tel:${member.phone}`} className="font-bold text-[#FF6600]">
                <Phone className="w-3 h-3 inline -mt-0.5" /> {member.phone}
              </a>
            </>
          ) : null}
        </div>
        <div className="text-xs text-gray-400 font-medium">
          Joined {fmtDate(member.joinedDate)}
          {member.status === "left" ? " · Left" : ""}
        </div>
      </div>
      <div className="text-right shrink-0">
        <div className="text-base font-extrabold text-gray-900 tabular-nums">
          {fmtRs(amount)}
        </div>
        <div className="text-[11px] font-semibold text-gray-400">{amountNote}</div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="My Staff"
        subtitle="Tankhwah yahan se dein — payroll mein khud update hogi. Mahina select kar ke purani pending salary bhi de sakte hain."
      />
      <SiteBar ctx={ctx} />

      {success && <Banner kind="success">{success}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      <div>
        <label htmlFor="salary-month" className={labelCls}>
          Salary month
        </label>
        <select
          id="salary-month"
          value={selectedMonth}
          onChange={(e) => {
            setSelectedMonth(e.target.value);
            setConfirmingKey(null);
          }}
          className={inputCls}
        >
          {monthOptions.map((m) => (
            <option key={m} value={m}>
              {monthLabel(m)}
              {m === currentMonth ? " (is mahina)" : ""}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-2 px-3.5 py-3 bg-sky-50 border border-sky-200 rounded-2xl text-sm font-semibold text-sky-900">
        <Info className="w-5 h-5 shrink-0 text-sky-600" />
        <span>
          {activeStaff.length} staff · {monthLabel(selectedMonth)} mein {paidInSelected}{" "}
          ko salary mil chuki, {Math.max(0, activeStaff.length - paidInSelected)} baqi.
          {pendingRecords.length > 0
            ? ` Kul ${pendingRecords.length} pending salary record${pendingRecords.length === 1 ? "" : "s"} hain (sab mahine mila kar).`
            : ""}{" "}
          Salary yahan dein ya office software se — dono jagah ek hi payroll dikhta hai.
        </span>
      </div>

      <section className={cardCls} aria-label="Site staff">
        <h2 className="text-sm font-extrabold text-gray-900 flex items-center gap-1.5 mb-1">
          <Users className="w-4 h-4 text-[#FF6600]" /> Site staff — {monthLabel(selectedMonth)}
          <span className="text-gray-400 font-bold">({activeStaff.length})</span>
        </h2>

        {activeStaff.length === 0 ? (
          <EmptyState>Is site par koi staff register nahi. Office se staff add karwayein.</EmptyState>
        ) : (
          <ul className="divide-y divide-gray-100">
            {activeStaff.map((member) => {
              const record = recordFor(member.id, selectedMonth);
              const amount = record?.amount ?? member.monthlySalary;
              return (
                <li key={member.id} className="py-4 space-y-2.5">
                  {renderMemberHead(
                    member,
                    amount,
                    record
                      ? record.amount !== member.monthlySalary
                        ? `is mahine ki salary (monthly ${fmtRs(member.monthlySalary)})`
                        : "is mahine ki salary"
                      : "per month"
                  )}
                  {!record && (
                    <div className="text-sm font-semibold text-gray-500 bg-[#F3F4F7] rounded-xl px-3 py-2.5">
                      {monthLabel(selectedMonth)} ka salary record abhi nahi bana — Give
                      Salary dabane par {fmtRs(member.monthlySalary)} ka record ban kar
                      paid ho jayega. Amount ghalat hai to pehle office se theek karwayein.
                    </div>
                  )}
                  {renderPayControls({ member, month: selectedMonth, record, amount })}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {olderPending.length > 0 && (
        <section className={cardCls} aria-label="Older pending salaries">
          <h2 className="text-sm font-extrabold text-gray-900 flex items-center gap-1.5 mb-1">
            <History className="w-4 h-4 text-[#FF6600]" /> Doosre mahinon ki pending salary
            <span className="text-gray-400 font-bold">({olderPending.length})</span>
          </h2>
          <p className="text-xs text-gray-400 font-medium">
            Ye purani pending salaries hain — yahin se de sakte hain, mahina badalne ki
            zaroorat nahi.
          </p>
          <ul className="divide-y divide-gray-100">
            {olderPending.map((target) => (
              <li
                key={`${target.member.id}:${target.month}`}
                className="py-4 space-y-2.5"
              >
                {renderMemberHead(target.member, target.amount, monthLabel(target.month))}
                {renderPayControls(target)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {leftStaff.length > 0 && (
        <section className={cardCls} aria-label="Left staff">
          <h2 className="text-sm font-extrabold text-gray-900 flex items-center gap-1.5 mb-1">
            <UserX className="w-4 h-4 text-[#FF6600]" /> Chhor kar gaye staff
            <span className="text-gray-400 font-bold">({leftStaff.length})</span>
          </h2>
          {leftPending.length === 0 ? (
            <EmptyState>
              Chhor kar gaye staff ki koi pending salary nahi hai.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-gray-100">
              {leftPending.map((target) => (
                <li
                  key={`${target.member.id}:${target.month}`}
                  className="py-4 space-y-2.5"
                >
                  {renderMemberHead(
                    target.member,
                    target.amount,
                    `pending · ${monthLabel(target.month)}`
                  )}
                  {renderPayControls(target)}
                </li>
              ))}
            </ul>
          )}
          {leftStaff.some((s) => !leftWithPendingIds.has(s.id)) && (
            <p className="text-xs text-gray-400 font-medium mt-2">
              Pending salary ke baghair left staff:{" "}
              {leftStaff
                .filter((s) => !leftWithPendingIds.has(s.id))
                .map((s) => s.name)
                .join(", ")}
              .
            </p>
          )}
        </section>
      )}
    </div>
  );
}
