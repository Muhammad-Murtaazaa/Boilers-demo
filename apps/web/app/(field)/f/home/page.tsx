"use client";

import Link from "next/link";
import {
  ChevronRight,
  Factory,
  Fuel,
  MapPin,
  Package,
  Phone,
  ReceiptText,
  Users,
  Warehouse,
  Waves,
} from "lucide-react";
import { DemoStore } from "../../../demo-store";
import {
  SiteBar,
  cardCls,
  fmtQty,
  isMine,
  useFieldContext,
} from "../_components/field-kit";

const QUICK_ACTIONS = [
  {
    href: "/f/fuel-entry",
    label: "Fuel Entry",
    hint: "New vehicle load",
    icon: Fuel,
    tile: "bg-orange-50 border-orange-200 text-[#FF6600]",
  },
  {
    href: "/f/expenses",
    label: "Expense",
    hint: "Site kharcha",
    icon: ReceiptText,
    tile: "bg-emerald-50 border-emerald-200 text-emerald-600",
  },
  {
    href: "/f/steam",
    label: "Steam Log",
    hint: "Shift tons",
    icon: Waves,
    tile: "bg-sky-50 border-sky-200 text-sky-600",
  },
  {
    href: "/f/warehouse",
    label: "Warehouse",
    hint: "Stock in / out",
    icon: Warehouse,
    tile: "bg-violet-50 border-violet-200 text-violet-600",
  },
  {
    href: "/f/staff",
    label: "My Staff",
    hint: "Salary dena",
    icon: Users,
    tile: "bg-rose-50 border-rose-200 text-rose-600",
  },
];

export default function FieldHomePage() {
  const ctx = useFieldContext();
  const { site } = ctx;

  const fuelItems = DemoStore.getFuelItems();
  const boilers = DemoStore.getBoilers().filter((b) => b.siteId === ctx.siteId);
  const staffCount = DemoStore.getStaff().filter(
    (s) => s.siteId === ctx.siteId && s.status === "active"
  ).length;

  const pendingFuel = DemoStore.getFuelEntries().filter(
    (e) => isMine(ctx, e) && e.status === "pending"
  ).length;
  const pendingExpenses = DemoStore.getExpenses().filter(
    (e) => isMine(ctx, e) && e.status === "pending"
  ).length;
  const pendingSteam = DemoStore.getSteamEntries().filter(
    (e) => isMine(ctx, e) && e.status === "pending"
  ).length;
  const pendingTotal = pendingFuel + pendingExpenses + pendingSteam;

  const stock = fuelItems.map((item) => ({
    item,
    balance: site ? DemoStore.warehouseBalance(site.id, item.id) : 0,
  }));
  const totalStock = stock.reduce((sum, s) => sum + s.balance, 0);

  return (
    <div className="space-y-4">
      {/* Greeting */}
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-gray-900">
          Assalam-o-Alaikum, {ctx.enteredBy}
        </h1>
        <p className="text-sm text-gray-500">
          {ctx.isForeman
            ? "Your site, stock and entries — sab yahin se."
            : "You are viewing the field app as office staff."}
        </p>
      </div>

      <SiteBar ctx={ctx} />

      {/* Site card */}
      {site && (
        <section className={`${cardCls} space-y-3`} aria-label="My site">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#FF6600]">
                <Factory className="w-3.5 h-3.5" /> {ctx.isForeman ? "My Site" : "Site"}
              </div>
              <div className="text-lg font-extrabold text-gray-900 leading-snug">{site.name}</div>
              <div className="text-sm text-gray-500 flex items-center gap-1 mt-0.5">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {site.city} · Client: {site.clientName}
                </span>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 ${
                site.status === "active"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-gray-100 text-gray-500 border-gray-200"
              }`}
            >
              {site.status === "active" ? "Active" : "Inactive"}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-[#F3F4F7] rounded-2xl py-2.5 px-1">
              <div className="text-base font-extrabold text-gray-900 tabular-nums">
                {boilers.length}
              </div>
              <div className="text-[11px] font-semibold text-gray-500">Boilers</div>
            </div>
            <div className="bg-[#F3F4F7] rounded-2xl py-2.5 px-1">
              <div className="text-base font-extrabold text-gray-900 tabular-nums">
                {staffCount}
              </div>
              <div className="text-[11px] font-semibold text-gray-500">Staff</div>
            </div>
            <div className="bg-[#F3F4F7] rounded-2xl py-2.5 px-1">
              <div className="text-base font-extrabold text-gray-900 tabular-nums">
                {fmtQty(totalStock)}
              </div>
              <div className="text-[11px] font-semibold text-gray-500">Monds in stock</div>
            </div>
          </div>

          {!ctx.isForeman && site.foremanName && (
            <div className="flex items-center justify-between text-sm border-t border-gray-100 pt-3">
              <span className="text-gray-500 font-medium">
                Foreman: <span className="font-bold text-gray-900">{site.foremanName}</span>
              </span>
              {site.foremanPhone && (
                <a
                  href={`tel:${site.foremanPhone}`}
                  className="flex items-center gap-1 font-bold text-[#FF6600]"
                >
                  <Phone className="w-4 h-4" /> {site.foremanPhone}
                </a>
              )}
            </div>
          )}
        </section>
      )}

      {/* Pending approvals */}
      <section className={cardCls} aria-label="Pending approvals">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-extrabold text-gray-900">Office approval ka intezar</h2>
          <span
            className={`min-w-7 h-7 px-2 rounded-full text-sm font-extrabold flex items-center justify-center tabular-nums ${
              pendingTotal > 0 ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
            }`}
          >
            {pendingTotal}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            { href: "/f/fuel-entry", label: "Fuel loads", count: pendingFuel },
            { href: "/f/expenses", label: "Expenses", count: pendingExpenses },
            { href: "/f/steam", label: "Steam logs", count: pendingSteam },
          ].map((p) => (
            <Link
              key={p.href}
              href={p.href}
              className="bg-[#F3F4F7] active:bg-orange-50 rounded-2xl py-3 px-1 text-center"
            >
              <div
                className={`text-xl font-extrabold tabular-nums ${
                  p.count > 0 ? "text-amber-600" : "text-gray-900"
                }`}
              >
                {p.count}
              </div>
              <div className="text-[11px] font-semibold text-gray-500">{p.label}</div>
            </Link>
          ))}
        </div>
        <p className="text-xs text-gray-400 mt-2.5">
          {pendingTotal > 0
            ? "Office rate laga kar approve karega — aapko kuch aur nahi karna."
            : "Sab clear hai. Koi entry approval ke liye pending nahi."}
        </p>
      </section>

      {/* Quick actions */}
      <section aria-label="Jaldi wale kaam">
        <h2 className="text-sm font-extrabold text-gray-900 mb-2.5">Jaldi wale kaam</h2>
        <div className="grid grid-cols-2 gap-3">
          {QUICK_ACTIONS.map((action, i) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.href}
                href={action.href}
                className={`bg-white border border-gray-200 rounded-3xl shadow-xs p-4 min-h-[104px] flex flex-col justify-between active:border-[#FF6600] ${
                  i === 0 ? "col-span-2 min-h-[92px]" : ""
                }`}
              >
                <span
                  className={`w-11 h-11 rounded-2xl border flex items-center justify-center ${action.tile}`}
                >
                  <Icon className="w-6 h-6" />
                </span>
                <span className="mt-2">
                  <span className="text-base font-extrabold text-gray-900 flex items-center gap-1">
                    {action.label}
                    <ChevronRight className="w-4 h-4 text-gray-300" />
                  </span>
                  <span className="text-xs text-gray-500 font-medium">{action.hint}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Stock summary */}
      {site && (
        <section className={cardCls} aria-label="Stock summary">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-extrabold text-gray-900 flex items-center gap-1.5">
              <Package className="w-4 h-4 text-[#FF6600]" /> Warehouse stock
            </h2>
            <Link href="/f/warehouse" className="text-xs font-bold text-[#FF6600]">
              Open warehouse
            </Link>
          </div>
          <ul className="divide-y divide-gray-100">
            {stock.map(({ item, balance }) => (
              <li key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-gray-700">{item.name}</span>
                <span
                  className={`text-sm font-extrabold tabular-nums ${
                    balance > 0 ? "text-gray-900" : "text-gray-300"
                  }`}
                >
                  {fmtQty(balance)} <span className="text-xs font-semibold text-gray-400">Monds</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
