"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CircleCheck,
  Clock,
  Hourglass,
  RefreshCw,
  Wifi,
  WifiOff,
} from "lucide-react";
import { DemoStore, getSyncStatus, subscribeSyncStatus } from "../../../demo-store";
import type { SyncStatus } from "../../../demo-store";
import {
  PageHeader,
  SiteBar,
  cardCls,
  isMine,
  useFieldContext,
} from "../_components/field-kit";

export default function FieldSyncPage() {
  const ctx = useFieldContext();
  const [online, setOnline] = useState(true);
  const [sync, setSync] = useState<SyncStatus>(() => getSyncStatus());
  const [checkedAt, setCheckedAt] = useState<string | null>(null);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    const unsub = subscribeSyncStatus(setSync);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      unsub();
    };
  }, []);

  const pendingFuel = DemoStore.getFuelEntries().filter(
    (e) => isMine(ctx, e) && e.status === "pending"
  ).length;
  const pendingExpenses = DemoStore.getExpenses().filter(
    (e) => isMine(ctx, e) && e.status === "pending"
  ).length;
  const pendingSteam = DemoStore.getSteamEntries().filter(
    (e) => isMine(ctx, e) && e.status === "pending"
  ).length;

  const live = online && sync === "live";

  return (
    <div className="space-y-4">
      <PageHeader
        title="Sync Status"
        subtitle="Entries office software ke saath khud sync hoti hain."
      />
      <SiteBar ctx={ctx} />

      <section className={`${cardCls} space-y-3`} aria-label="Connection status">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                live
                  ? "bg-emerald-50 text-emerald-600"
                  : sync === "syncing" && online
                    ? "bg-amber-50 text-amber-600"
                    : "bg-red-50 text-red-600"
              }`}
            >
              {online ? <Wifi className="w-6 h-6" /> : <WifiOff className="w-6 h-6" />}
            </span>
            <div className="min-w-0">
              <div className="text-base font-extrabold text-gray-900">
                {!online
                  ? "Offline — internet nahi"
                  : sync === "live"
                    ? "Live — sab sync hai"
                    : sync === "syncing"
                      ? "Sync ho raha hai…"
                      : "Server se rabta nahi"}
              </div>
              <div className="text-xs text-gray-500 font-medium">
                {!online
                  ? "Entries phone par save hain; internet aate hi office ko chali jayengi."
                  : sync === "live"
                    ? "Office ko aapki entries foran dikhti hain, aur approvals yahan aa jate hain."
                    : "Thora wait karein — data khud dobara sync ho jayega."}
              </div>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-extrabold border shrink-0 ${
              live
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-amber-50 text-amber-700 border-amber-200"
            }`}
          >
            {live ? "LIVE" : sync.toUpperCase()}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setOnline(navigator.onLine);
            setSync(getSyncStatus());
            setCheckedAt(
              new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Karachi" })
            );
          }}
          className="w-full min-h-[52px] bg-gray-900 active:bg-black text-white font-extrabold text-sm rounded-2xl flex items-center justify-center gap-2"
        >
          <RefreshCw className="w-4 h-4" /> Dobara check karein
        </button>
        {checkedAt && (
          <p className="text-xs text-gray-400 font-medium text-center">
            Last checked {checkedAt} (Pakistan time)
          </p>
        )}
      </section>

      <section className={cardCls} aria-label="Approval queue">
        <h2 className="text-sm font-extrabold text-gray-900 flex items-center gap-1.5 mb-2">
          <Hourglass className="w-4 h-4 text-[#FF6600]" /> Office approval queue
        </h2>
        <ul className="divide-y divide-gray-100 text-sm">
          {[
            { href: "/f/fuel-entry", label: "Fuel loads pending", count: pendingFuel },
            { href: "/f/expenses", label: "Expenses pending", count: pendingExpenses },
            { href: "/f/steam", label: "Steam logs pending", count: pendingSteam },
          ].map((row) => (
            <li key={row.href}>
              <Link
                href={row.href}
                className="py-3 flex items-center justify-between gap-3 font-semibold text-gray-700"
              >
                <span>{row.label}</span>
                <span
                  className={`min-w-8 h-8 px-2 rounded-full flex items-center justify-center font-extrabold tabular-nums ${
                    row.count > 0
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {row.count}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="text-xs text-gray-400 mt-2 flex items-start gap-1.5">
          <Clock className="w-3.5 h-3.5 mt-px shrink-0" />
          Pending ka matlab hai entry office tak pohanch gayi hai — rate/approval office
          lagayega. Approve hote hi status yahan badal jayega.
        </p>
      </section>

      <section className={cardCls} aria-label="Account">
        <h2 className="text-sm font-extrabold text-gray-900 flex items-center gap-1.5 mb-2">
          <CircleCheck className="w-4 h-4 text-emerald-600" /> Signed in
        </h2>
        <dl className="text-sm space-y-1.5">
          <div className="flex justify-between gap-3">
            <dt className="text-gray-400 font-medium">Name</dt>
            <dd className="font-bold text-gray-900">{ctx.enteredBy}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-gray-400 font-medium">Role</dt>
            <dd className="font-bold text-gray-900">{ctx.user?.role ?? "—"}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-gray-400 font-medium">Site</dt>
            <dd className="font-bold text-gray-900 text-right">{ctx.site?.name ?? "—"}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
