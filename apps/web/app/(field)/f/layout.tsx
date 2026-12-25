"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Eye,
  Flame,
  Fuel,
  Home,
  LayoutDashboard,
  ReceiptText,
  Users,
  Warehouse,
  Waves,
  Wifi,
  WifiOff,
} from "lucide-react";
import { DemoStore, getSyncStatus, subscribeSyncStatus } from "../../demo-store";
import type { SyncStatus } from "../../demo-store";
import { useStoreTick } from "./_components/field-kit";

const NAV = [
  { href: "/f/home", label: "Home", icon: Home },
  { href: "/f/fuel-entry", label: "Fuel", icon: Fuel },
  { href: "/f/expenses", label: "Expenses", icon: ReceiptText },
  { href: "/f/steam", label: "Steam", icon: Waves },
  { href: "/f/warehouse", label: "Warehouse", icon: Warehouse },
  { href: "/f/staff", label: "Staff", icon: Users },
];

export default function FieldLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  useStoreTick();
  const [sync, setSync] = useState<SyncStatus>(() => getSyncStatus());

  useEffect(() => subscribeSyncStatus(setSync), []);

  const user = DemoStore.getActiveUser() ?? null;

  // The Field App is foreman-first: only a Foreman may enter anything
  // here. Every other role (Admin included — office entries belong in
  // the console, enteredVia "admin", not disguised as app entries) gets
  // a read-only preview: screens and navigation work, but the disabled
  // fieldset below makes every form control inert — no fuel/expense/
  // steam/warehouse submits, no Give Salary, no site-picker changes.
  // No user at all also fails closed to read-only.
  const readOnly = user?.role !== "Foreman";

  return (
    <div className="min-h-screen max-w-md mx-auto bg-[#F3F4F7] flex flex-col border-x border-gray-200 shadow-2xl relative">
      {/* Mobile top app bar */}
      <header className="min-h-16 border-b border-gray-200 bg-white/95 backdrop-blur-md flex items-center justify-between gap-2 px-4 py-2 sticky top-0 z-20">
        <Link href="/f/home" className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#FF6600] flex items-center justify-center text-white shadow-[0_2px_8px_rgba(255,102,0,0.3)] shrink-0">
            <Flame className="w-5 h-5 fill-white text-white" />
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-sm tracking-tight text-gray-900 leading-tight">
              STOKER FIELD
            </div>
            <div className="text-[11px] text-gray-500 font-medium truncate">
              {user ? `${user.name} · ${user.role}` : "Foreman App"}
            </div>
          </div>
        </Link>

        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            href="/f/sync"
            aria-label="Sync status"
            className={`flex items-center gap-1 px-2.5 min-h-[36px] rounded-full border text-[11px] font-bold ${
              sync === "live"
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : sync === "syncing"
                  ? "bg-amber-50 border-amber-200 text-amber-700"
                  : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {sync === "offline" ? (
              <WifiOff className="w-3.5 h-3.5" />
            ) : (
              <Wifi className="w-3.5 h-3.5" />
            )}
            <span>{sync === "live" ? "Live — pohanch gaya" : sync === "syncing" ? "Sync ho raha hai" : "Offline — phone par save"}</span>
          </Link>
          <Link
            href="/dashboard"
            className="flex items-center gap-1.5 px-3 min-h-[36px] rounded-full bg-gray-100 border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-200 transition-colors"
          >
            <LayoutDashboard className="w-3.5 h-3.5 text-[#FF6600]" />
            <span>Office console</span>
          </Link>
        </div>
      </header>

      {/* Main touch canvas */}
      <main className="flex-1 p-4 pb-28 overflow-y-auto">
        {readOnly && (
          <div
            role="status"
            className="mb-4 p-4 bg-sky-50 border border-sky-200 text-sky-900 rounded-3xl flex items-start gap-3"
          >
            <Eye className="w-5 h-5 shrink-0 mt-0.5 text-sky-600" />
            <div className="min-w-0 text-sm">
              <p className="font-extrabold">Read-only preview</p>
              <p className="font-medium leading-relaxed">
                The Field App is for foremen — entries and salary are entered
                by the foreman at his site.
                {user
                  ? ` You are signed in as ${user.name} (${user.role}), so nothing here can be submitted.`
                  : " No active user is selected, so nothing here can be submitted."}{" "}
                {user?.role === "Admin"
                  ? "Office entries are made in the console."
                  : "Your work is in the console."}
              </p>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 mt-2.5 min-h-[40px] px-4 rounded-full bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold transition-colors"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                Office console kholein
              </Link>
            </div>
          </div>
        )}
        {/* Disabled fieldset = every input/select/button inside is inert
            for non-foremen, while links still allow preview navigation. */}
        <fieldset disabled={readOnly} className="min-w-0 border-0 p-0 m-0">
          {children}
        </fieldset>
      </main>

      {/* Bottom navigation — six big tap targets */}
      <nav
        aria-label="Field app"
        className="border-t border-gray-200 bg-white fixed bottom-0 max-w-md w-full grid grid-cols-6 z-20 shadow-lg pb-[env(safe-area-inset-bottom)]"
      >
        {NAV.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[64px] px-0.5 transition-colors ${
                active ? "text-[#FF6600]" : "text-gray-400 active:text-gray-900"
              }`}
            >
              <span
                className={`flex items-center justify-center w-11 h-7 rounded-full ${
                  active ? "bg-orange-100" : ""
                }`}
              >
                <Icon className="w-5 h-5" />
              </span>
              <span className={`text-[10px] leading-tight ${active ? "font-extrabold" : "font-semibold"}`}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
