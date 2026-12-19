"use client";

import { useState } from "react";
import { BadgeCheck, Banknote, Info, Phone, Users } from "lucide-react";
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
  monthLabel,
  todayPKT,
  useFieldContext,
} from "../_components/field-kit";

export default function FieldStaffPage() {
  const ctx = useFieldContext();
  const month = currentMonthPKT();

  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const staff = DemoStore.getStaff()
    .filter((s) => s.siteId === ctx.siteId && s.status === "active")
    .sort((a, b) => a.name.localeCompare(b.name));
  const salaryRecords = DemoStore.getSalaryRecords();

  /** Current month's record, else the most recent one for this person. */
  const recordFor = (member: StaffMember): SalaryRecord | null => {
    const mine = salaryRecords
      .filter((r) => r.staffId === member.id)
      .sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0));
    return mine.find((r) => r.month === month) ?? mine[0] ?? null;
  };

  const paidThisMonth = staff.filter((s) => {
    const r = recordFor(s);
    return r?.month === month && r.status === "paid";
  }).length;

  const handlePay = (member: StaffMember, record: SalaryRecord) => {
    setError(null);
    setSuccess(null);
    const updated = DemoStore.markSalaryPaid(record.id, ctx.enteredBy, todayPKT());
    setConfirmingId(null);
    if (!updated) {
      setError(
        `${member.name} ki salary mark nahi hui — shayad pehle se paid hai. Page refresh kar ke check karein.`
      );
      return;
    }
    setSuccess(
      `${member.name} ko ${monthLabel(record.month)} ki salary ${fmtRs(record.amount)} de di gayi. Ye software payroll mein bhi paid dikhegi.`
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="My Staff"
        subtitle={`${monthLabel(month)} ki tankhwah — yahan se dein, payroll mein khud update hogi.`}
      />
      <SiteBar ctx={ctx} />

      {success && <Banner kind="success">{success}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      <div className="flex items-center gap-2 px-3.5 py-3 bg-sky-50 border border-sky-200 rounded-2xl text-sm font-semibold text-sky-900">
        <Info className="w-5 h-5 shrink-0 text-sky-600" />
        <span>
          {staff.length} staff · is mahine {paidThisMonth} ko salary mil chuki,{" "}
          {Math.max(0, staff.length - paidThisMonth)} baqi. Salary yahan dein ya office
          software se — dono jagah ek hi payroll dikhta hai.
        </span>
      </div>

      <section className={cardCls} aria-label="Site staff">
        <h2 className="text-sm font-extrabold text-gray-900 flex items-center gap-1.5 mb-1">
          <Users className="w-4 h-4 text-[#FF6600]" /> Site staff
          <span className="text-gray-400 font-bold">({staff.length})</span>
        </h2>

        {staff.length === 0 ? (
          <EmptyState>Is site par koi staff register nahi. Office se staff add karwayein.</EmptyState>
        ) : (
          <ul className="divide-y divide-gray-100">
            {staff.map((member) => {
              const record = recordFor(member);
              const isCurrentMonth = record?.month === month;
              const confirming = confirmingId === member.id;
              return (
                <li key={member.id} className="py-4 space-y-2.5">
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
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-base font-extrabold text-gray-900 tabular-nums">
                        {fmtRs(member.monthlySalary)}
                      </div>
                      <div className="text-[11px] font-semibold text-gray-400">per month</div>
                    </div>
                  </div>

                  {!record && (
                    <div className="text-sm font-semibold text-gray-500 bg-[#F3F4F7] rounded-xl px-3 py-2.5">
                      {monthLabel(month)} ka salary record abhi nahi bana — office se
                      payroll mein record banwayein, phir yahan se de sakenge.
                    </div>
                  )}

                  {record && record.status === "paid" && (
                    <div className="flex items-center gap-2 text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2.5">
                      <BadgeCheck className="w-5 h-5 shrink-0" />
                      <span>
                        {monthLabel(record.month)} salary paid · {fmtRs(record.amount)}
                        {record.paidDate ? ` · ${fmtDate(record.paidDate)}` : ""}
                        {record.paidBy ? ` · by ${record.paidBy}` : ""}
                        {!isCurrentMonth ? " (latest record)" : ""}
                      </span>
                    </div>
                  )}

                  {record && record.status === "pending" && !confirming && (
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setSuccess(null);
                        setConfirmingId(member.id);
                      }}
                      className="w-full min-h-[56px] bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-extrabold text-base rounded-2xl flex items-center justify-center gap-2 transition-colors"
                    >
                      <Banknote className="w-5 h-5" />
                      Give Salary · {fmtRs(record.amount)}
                      {!isCurrentMonth ? ` (${monthLabel(record.month)})` : ""}
                    </button>
                  )}

                  {record && record.status === "pending" && confirming && (
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 space-y-2.5">
                      <p className="text-sm font-bold text-amber-900">
                        Confirm karein: {member.name} ko {monthLabel(record.month)} ki{" "}
                        {fmtRs(record.amount)} salary de di hai?
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handlePay(member, record)}
                          className="min-h-[52px] bg-emerald-600 active:bg-emerald-800 text-white font-extrabold rounded-xl"
                        >
                          Haan, de di
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingId(null)}
                          className="min-h-[52px] bg-white border border-gray-300 text-gray-700 font-extrabold rounded-xl"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
