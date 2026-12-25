"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CircleCheck,
  Clock,
  HardDrive,
  Hourglass,
  RefreshCw,
  Wifi,
  WifiOff,
} from "lucide-react";
import { DemoStore } from "../../../demo-store";
import {
  forceSyncNow,
  getSyncDetail,
  subscribeSyncDetail,
  type SyncDetail,
} from "../../../demo-store-sync";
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
  const [detail, setDetail] = useState<SyncDetail>(() => getSyncDetail());
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    const unsub = subscribeSyncDetail(setDetail);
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

  const sync = detail.status;
  const live = online && sync === "live";
  // "Saved on this phone" and "reached the office" are different
  // states; only a clean live sync means the office has everything.
  const unsynced = detail.pendingCount > 0;
  const storageFull = sync === "storage-full" || detail.storageFull;

  const heading = !online
    ? "Offline — internet nahi"
    : storageFull
      ? "Phone storage full hai"
      : sync === "live"
        ? "Live — sab sync hai"
        : sync === "syncing"
          ? "Sync ho raha hai…"
          : unsynced
            ? "Entries phone par save hain"
            : "Server se rabta nahi";

  const subcopy = detail.memoryOnly && unsynced
    ? "Entry abhi sirf is phone mein hai, office tak nahi pohanchi — sync mukammal honay tak app band/delete na karein. Internet on karke dobara sync karein."
    : detail.payloadTooLarge
      ? "Photos/entries bohat bari hain, is liye sync ruk gaya hai. Entries phone par save hain; purani photo entries delete karein ya office se rabta karein. Nayi photo wali entry abhi na karein."
      : !online
        ? "Entries is phone par save hain, office tak abhi nahi pohanchi. Internet aate hi khud chali jayengi."
        : storageFull && unsynced
          ? "Storage full honay ki wajah se kuch entries office tak nahi pohanchi. Gallery/photos se jagah khali karein, phir dobara sync karein. Tab tak app delete na karein."
      : storageFull
        ? "Entries office pohanch gayi hain, lekin phone storage full hai — nayi photo wali entries ruk sakti hain. Jagah khali karein."
        : sync === "live"
          ? "Aapki entries office tak pohanch gayi hain, aur approvals yahan aa jate hain."
          : unsynced
            ? "Entries is phone par save hain, office tak abhi nahi pohanchi. Sync mukammal honay ka wait karein ya dobara check karein."
            : "Thora wait karein — data khud dobara sync ho jayega.";

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setOnline(navigator.onLine);
    try {
      // Actually force a push+pull cycle, not just a status re-read.
      const next = await forceSyncNow();
      setDetail(next);
    } finally {
      setRefreshing(false);
      setCheckedAt(
        new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Karachi" })
      );
    }
  };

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
              {storageFull ? (
                <HardDrive className="w-6 h-6" />
              ) : online ? (
                <Wifi className="w-6 h-6" />
              ) : (
                <WifiOff className="w-6 h-6" />
              )}
            </span>
            <div className="min-w-0">
              <div className="text-base font-extrabold text-gray-900">{heading}</div>
              <div className="text-xs text-gray-500 font-medium">{subcopy}</div>
              {unsynced && (
                <div className="text-xs text-amber-700 font-bold mt-1">
                  {detail.pendingCount} collection
                  {detail.pendingCount === 1 ? "" : "s"} sync baaki hai
                </div>
              )}
              {detail.lastError && !live && (
                <div className="text-xs text-red-600 font-medium mt-1">
                  {detail.lastError}
                </div>
              )}
              {detail.notice && (
                <div className="text-xs text-blue-700 font-medium mt-1">
                  {detail.notice}
                </div>
              )}
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-extrabold border shrink-0 ${
              live
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-amber-50 text-amber-700 border-amber-200"
            }`}
          >
            {live
              ? "LIVE — pohanch gaya"
              : storageFull
                ? "Storage full hai"
                : sync === "pending"
                  ? "Intezar — sync baaki"
                  : sync === "syncing"
                    ? "Sync ho raha hai"
                    : "Offline — phone par save"}
          </span>
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={() => {
            void refresh();
          }}
          className="w-full min-h-[52px] bg-gray-900 active:bg-black disabled:opacity-60 text-white font-extrabold text-sm rounded-2xl flex items-center justify-center gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Sync ho raha hai…" : "Abhi sync karein"}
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
            { href: "/f/fuel-entry", label: "Fuel loads — approval pending", count: pendingFuel },
            { href: "/f/expenses", label: "Expenses — approval pending", count: pendingExpenses },
            { href: "/f/steam", label: "Steam logs — approval pending", count: pendingSteam },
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
          {live
            ? "Pending ka matlab hai entry office tak pohanch gayi hai — rate/approval office lagayega. Approve hote hi status yahan badal jayega."
            : "Pending entries is phone par save hain. Office tak pohanchna sync par hai — upar wala status LIVE ho to samjhein pohanch gayi, phir rate/approval office lagayega."}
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
