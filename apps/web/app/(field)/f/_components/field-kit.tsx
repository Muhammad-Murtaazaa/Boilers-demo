"use client";

// Shared kit for the foreman field app (/f/*): store subscription, the
// active-user/site context (foreman = fixed to his site and the only role
// that may submit; anyone else is a read-only preview — enforced by the
// disabled fieldset in f/layout.tsx, mirrored here as ctx.readOnly),
// formatting, status chips and the receipt-photo attach control with
// client-side downscaling. Built against CLIENTMODEL-SPEC.md.

import { useEffect, useId, useRef, useState } from "react";
import {
  Ban,
  Camera,
  CircleCheck,
  Hourglass,
  ImagePlus,
  MapPin,
  TriangleAlert,
  X,
} from "lucide-react";
import { DemoStore } from "../../../demo-store";
import type { AppUser, EntryStatus, Site } from "../../../demo-store";

// ---------------------------------------------------------------------------
// Store subscription + field context
// ---------------------------------------------------------------------------

/** Re-render the calling component whenever DemoStore notifies. */
export function useStoreTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => DemoStore.subscribe(() => setTick((t) => t + 1)), []);
  return tick;
}

const PICKED_SITE_KEY = "sb2_field_site_id_v1";

export interface FieldContext {
  user: AppUser | null;
  isForeman: boolean;
  /** True for every non-foreman role (Admin included): preview only,
   *  no submits. Enforced in f/layout.tsx; exposed here for screens. */
  readOnly: boolean;
  sites: Site[];
  /** Resolved site for this screen (foreman's own, or the admin pick). */
  site: Site | null;
  siteId: string;
  setPickedSiteId: (id: string) => void;
  enteredBy: string;
}

export function useFieldContext(): FieldContext {
  useStoreTick();
  const [pickedSiteId, setPickedSiteIdState] = useState<string>("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PICKED_SITE_KEY);
      if (saved) setPickedSiteIdState(saved);
    } catch {
      // localStorage unavailable — picker simply defaults to the first site.
    }
  }, []);

  const setPickedSiteId = (id: string) => {
    setPickedSiteIdState(id);
    try {
      window.localStorage.setItem(PICKED_SITE_KEY, id);
    } catch {
      // Non-fatal: selection still applies for this session.
    }
  };

  const user: AppUser | null = DemoStore.getActiveUser() ?? null;
  const sites = DemoStore.getSites();
  const isForeman = user?.role === "Foreman";

  let site: Site | null = null;
  if (isForeman && user?.siteId) {
    site = sites.find((s) => s.id === user.siteId) ?? null;
  }
  if (!site && !isForeman) {
    site =
      sites.find((s) => s.id === pickedSiteId) ??
      sites.find((s) => s.status === "active") ??
      sites[0] ??
      null;
  }

  return {
    user,
    isForeman,
    readOnly: !isForeman,
    sites,
    site,
    siteId: site?.id ?? "",
    setPickedSiteId,
    enteredBy: user?.name ?? "Field App",
  };
}

/**
 * "My entries" scoping: a foreman sees what he entered at his site; an
 * admin viewing a site sees everything entered for that site (whoever
 * entered it).
 *
 * NOTE (deferred, defect 16): matching is by enteredBy NAME + site, so two
 * foremen with the same name at the same site share one history, and
 * renaming a foreman orphans his old entries. The real fix is an
 * enteredById on fuel/steam/expense records (data-model change in
 * demo-store, owned elsewhere): add `enteredById: string | null`, stamp it
 * from the active user on every add*, backfill seed/existing rows by
 * name+site match, then match on id here with name+site as legacy fallback.
 * Name comparison is trimmed/case-insensitive so stray spaces or casing
 * edits do not silently empty a foreman's lists.
 */
export function isMine(
  ctx: FieldContext,
  entry: { siteId: string; enteredBy: string }
): boolean {
  if (entry.siteId !== ctx.siteId) return false;
  if (ctx.isForeman) {
    return (
      entry.enteredBy.trim().toLowerCase() ===
      ctx.enteredBy.trim().toLowerCase()
    );
  }
  return true;
}

// ---------------------------------------------------------------------------
// Formatting (Pakistan time; dd/mm/yyyy; Rs. with commas)
// ---------------------------------------------------------------------------

export function todayPKT(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function currentMonthPKT(): string {
  return todayPKT().slice(0, 7);
}

/** "2026-12" shifted by n months (n may be negative). */
export function shiftMonth(month: string, n: number): string {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return month;
  const total = Number(m[1]) * 12 + (Number(m[2]) - 1) + n;
  const year = Math.floor(total / 12);
  const mon = (total % 12) + 1;
  return `${year}-${String(mon).padStart(2, "0")}`;
}

/** Current month first, then the previous (count - 1) months. Never future. */
export function recentMonths(count = 12): string[] {
  const current = currentMonthPKT();
  return Array.from({ length: count }, (_, i) => shiftMonth(current, -i));
}

// ---------------------------------------------------------------------------
// Input sanity caps (UI-side; the store enforces its own caps too)
// ---------------------------------------------------------------------------

export const MAX_QTY_MONDS = 2000;
export const MAX_STEAM_TONS = 2000;
export const MAX_EXPENSE_AMOUNT = 10_000_000;
export const MAX_VEHICLE_LEN = 20;
export const MAX_DRIVER_LEN = 60;
export const MAX_NOTE_LEN = 200;

/**
 * Validate an entry date: real calendar date, not in the future (PKT).
 * Returns a user-facing error string, or null when the date is fine.
 */
export function entryDateError(date: string): string | null {
  if (!date) return "Date select karein.";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return "Date sahi select karein.";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (
    d.getUTCFullYear() !== Number(m[1]) ||
    d.getUTCMonth() !== Number(m[2]) - 1 ||
    d.getUTCDate() !== Number(m[3])
  ) {
    return "Ye date asal calendar mein nahi hai — sahi date select karein.";
  }
  if (date > todayPKT()) {
    return "Aane wali (future) date ki entry nahi ho sakti — aaj ya pehle ki date select karein.";
  }
  return null;
}

/**
 * Double-tap guard for submit handlers. `begin()` returns false when a
 * submit is already in flight (synchronous ref, so two submit events from
 * the same stale closure cannot both write). `end(lockMs)` releases after
 * a short lockout on success so the second tap of a double-tap — which can
 * arrive after the synchronous store write returns but before the cleared
 * form re-renders — is still swallowed. Release immediately (lockMs 0) on
 * validation errors so the user can fix and retry.
 */
export function useSubmitGuard(): {
  submitting: boolean;
  begin: () => boolean;
  end: (lockMs?: number) => void;
} {
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const begin = (): boolean => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setSubmitting(true);
    return true;
  };

  const end = (lockMs = 0) => {
    if (timer.current) clearTimeout(timer.current);
    if (lockMs <= 0) {
      inFlight.current = false;
      setSubmitting(false);
      return;
    }
    timer.current = setTimeout(() => {
      inFlight.current = false;
      setSubmitting(false);
    }, lockMs);
  };

  return { submitting, begin, end };
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function monthLabel(month: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return month;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1));
  return d.toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function fmtRs(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return "—";
  const rounded = Math.round(amount * 100) / 100;
  return `Rs. ${rounded.toLocaleString("en-US", {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function fmtQty(qty: number | null | undefined, dp = 1): string {
  if (qty === null || qty === undefined || !Number.isFinite(qty)) return "—";
  return qty.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: dp,
  });
}

/** Newest first by entry date, then creation time. */
export function byDateDesc<T extends { date: string; createdAt?: string }>(
  a: T,
  b: T
): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  const ca = a.createdAt ?? "";
  const cb = b.createdAt ?? "";
  return ca < cb ? 1 : ca > cb ? -1 : 0;
}

// ---------------------------------------------------------------------------
// Shared styles — mobile-first, big tap targets (inputs 52px, 16px text so
// iOS does not auto-zoom on focus)
// ---------------------------------------------------------------------------

export const cardCls =
  "bg-white border border-gray-200 rounded-3xl shadow-xs p-4";
export const labelCls =
  "text-xs font-bold text-gray-500 uppercase tracking-wider block mb-1.5";
export const inputCls =
  "w-full min-h-[52px] px-3.5 bg-[#F3F4F7] text-base font-semibold text-gray-900 rounded-2xl border border-transparent focus:border-[#FF6600] focus:bg-white focus:outline-none";
export const primaryBtnCls =
  "w-full min-h-[56px] bg-[#FF6600] hover:bg-orange-600 active:bg-orange-700 disabled:opacity-50 text-white font-bold text-base rounded-2xl shadow-[0_4px_14px_rgba(255,102,0,0.35)] transition-colors flex items-center justify-center gap-2";

// ---------------------------------------------------------------------------
// Small components
// ---------------------------------------------------------------------------

export function PageHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <div>
      <h1 className="text-xl font-extrabold tracking-tight text-gray-900">{title}</h1>
      <p className="text-sm text-gray-500">{subtitle}</p>
    </div>
  );
}

/** Foreman: fixed site chip. Others (read-only preview): site picker,
 *  disabled — previewing never changes the site or submits anything. */
export function SiteBar({ ctx }: { ctx: FieldContext }) {
  if (!ctx.site) {
    return (
      <div className="p-3.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl flex items-start gap-2 text-sm font-semibold">
        <TriangleAlert className="w-5 h-5 shrink-0" />
        <span>
          {ctx.isForeman
            ? "No site is assigned to your account yet. Please ask the office to set your site."
            : "No sites found. Add a site in the console first."}
        </span>
      </div>
    );
  }

  if (ctx.isForeman) {
    return (
      <div className="flex items-center gap-2 px-3.5 min-h-[48px] bg-orange-50 border border-orange-200 rounded-2xl">
        <MapPin className="w-5 h-5 text-[#FF6600] shrink-0" />
        <div className="min-w-0">
          <span className="text-sm font-bold text-gray-900 block truncate">
            {ctx.site.name}
          </span>
          <span className="text-xs text-gray-500 block truncate">
            Your site · {ctx.site.city}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div>
      <label htmlFor="field-site-picker" className={labelCls}>
        Viewing site ({ctx.user?.role ?? "Admin"} · read-only preview)
      </label>
      <select
        id="field-site-picker"
        value={ctx.siteId}
        disabled={ctx.readOnly}
        onChange={(e) => ctx.setPickedSiteId(e.target.value)}
        className={`${inputCls} disabled:opacity-70`}
      >
        {ctx.sites.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name} · {s.city}
            {s.status === "inactive" ? " (inactive)" : ""}
          </option>
        ))}
      </select>
    </div>
  );
}

export function StatusChip({ status }: { status: EntryStatus }) {
  if (status === "approved") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold shrink-0">
        <CircleCheck className="w-3.5 h-3.5" /> Approved
      </span>
    );
  }
  if (status === "rejected") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200 text-xs font-bold shrink-0">
        <Ban className="w-3.5 h-3.5" /> Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-xs font-bold shrink-0">
      <Hourglass className="w-3.5 h-3.5" /> Pending
    </span>
  );
}

export function Banner({
  kind,
  children,
}: {
  kind: "success" | "error" | "info";
  children: React.ReactNode;
}) {
  const styles =
    kind === "success"
      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
      : kind === "error"
        ? "bg-red-50 border-red-200 text-red-800"
        : "bg-sky-50 border-sky-200 text-sky-800";
  const Icon = kind === "success" ? CircleCheck : kind === "error" ? TriangleAlert : Hourglass;
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={`p-3.5 border rounded-2xl flex items-start gap-2 text-sm font-semibold ${styles}`}
    >
      <Icon className="w-5 h-5 shrink-0 mt-px" />
      <span>{children}</span>
    </div>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="py-8 text-center text-sm text-gray-400 font-medium px-4">
      {children}
    </div>
  );
}

/**
 * Photo in a my-entries list: small lazy thumbnail (long lists must not
 * decode every full-size data URL up front); tap to expand/collapse.
 */
export function EntryPhoto({ src, alt }: { src: string; alt: string }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <button
      type="button"
      onClick={() => setExpanded((v) => !v)}
      aria-expanded={expanded}
      aria-label={expanded ? "Photo chhoti karne ke liye dabayein" : "Photo bari karne ke liye dabayein"}
      className="block w-full text-left"
    >
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        className={`w-full object-cover rounded-2xl border border-gray-200 ${
          expanded ? "max-h-96" : "h-28"
        }`}
      />
      <span className="text-[11px] font-semibold text-gray-400">
        {expanded ? "Photo chhoti karne ke liye dabayein" : "Photo bari karne ke liye dabayein"}
      </span>
    </button>
  );
}

/** "Show more" pager button for long field lists. */
export function ShowMoreButton({
  shown,
  total,
  onMore,
  label = "entries",
}: {
  shown: number;
  total: number;
  onMore: () => void;
  label?: string;
}) {
  if (shown >= total) return null;
  return (
    <button
      type="button"
      onClick={onMore}
      className="w-full min-h-[52px] mt-2 bg-[#F3F4F7] active:bg-orange-50 text-gray-800 font-extrabold text-sm rounded-2xl border border-gray-200"
    >
      Aur {label} dikhayein ({total} mein se {shown} dikh rahi hain)
    </button>
  );
}

// ---------------------------------------------------------------------------
// Photo attach — file input, canvas downscale to max 1200px, JPEG ~0.7,
// stepping quality/size down until the data URL fits the HARD cap.
// Cap is on data-URL characters: 400K chars ≈ 300KB binary, safely under
// the ~400KB spec whichever way it is measured. Anything still over the
// cap after the smallest step is rejected — never attached oversized
// (oversized photos fill the phone's local storage and break sync).
// ---------------------------------------------------------------------------

const MAX_PHOTO_DIM = 1200;
export const MAX_PHOTO_CHARS = 400 * 1024;

const HEIC_ERROR =
  "Ye photo is phone par nahi khul rahi. Camera settings mein format 'Most Compatible' kar ke dobara photo lein.";

function isHeic(file: File): boolean {
  return (
    file.type === "image/heic" ||
    file.type === "image/heif" ||
    /\.(heic|heif)$/i.test(file.name)
  );
}

async function downscalePhoto(file: File): Promise<string> {
  if (isHeic(file)) {
    // Safari can decode HEIC; Chrome/Android usually cannot. Try anyway
    // below and surface the helpful message only if decoding fails.
  } else if (file.type && !file.type.startsWith("image/")) {
    throw new Error(
      "Ye file photo nahi hai — photo select karein."
    );
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(
          new Error(
            isHeic(file)
              ? HEIC_ERROR
              : "Ye photo nahi khul rahi — doosri photo try karein."
          )
        );
      el.src = objectUrl;
    });

    const steps: Array<{ dim: number; quality: number }> = [
      { dim: MAX_PHOTO_DIM, quality: 0.7 },
      { dim: MAX_PHOTO_DIM, quality: 0.55 },
      { dim: 1000, quality: 0.5 },
      { dim: 800, quality: 0.45 },
      { dim: 640, quality: 0.4 },
      { dim: 480, quality: 0.35 },
      { dim: 360, quality: 0.3 },
    ];

    for (const step of steps) {
      const scale = Math.min(1, step.dim / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx2d = canvas.getContext("2d");
      if (!ctx2d) throw new Error("Is phone par photo attach nahi ho sakti — office ko batayein.");
      ctx2d.fillStyle = "#FFFFFF";
      ctx2d.fillRect(0, 0, w, h);
      ctx2d.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL("image/jpeg", step.quality);
      if (dataUrl.length <= MAX_PHOTO_CHARS) return dataUrl;
    }
    throw new Error(
      "Ye photo bohat bari hai, attach nahi hui. Thori door se photo le kar try karein."
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function PhotoAttach({
  label,
  value,
  onChange,
  onBusyChange,
}: {
  label: string;
  value: string | null;
  onChange: (dataUrl: string | null) => void;
  /** Lets the parent disable submit while the photo is still shrinking. */
  onBusyChange?: (busy: boolean) => void;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only the most recently picked photo may land: if the user picks again
  // (or the form is submitted/reset) while an earlier photo is still
  // shrinking, the stale result must not attach itself to the next entry.
  const pickToken = useRef(0);

  const setBusyBoth = (next: boolean) => {
    setBusy(next);
    onBusyChange?.(next);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const token = ++pickToken.current;
    setBusyBoth(true);
    setError(null);
    try {
      const dataUrl = await downscalePhoto(file);
      if (pickToken.current !== token) return;
      // Defence in depth: never hand the parent an over-cap photo.
      if (dataUrl.length > MAX_PHOTO_CHARS) {
        setError(
          "Ye photo bohat bari hai, attach nahi hui — chhoti photo try karein."
        );
        return;
      }
      onChange(dataUrl);
    } catch (err) {
      if (pickToken.current !== token) return;
      setError(err instanceof Error ? err.message : "Photo attach nahi hui — dobara try karein.");
    } finally {
      if (pickToken.current === token) {
        setBusyBoth(false);
        if (inputRef.current) inputRef.current.value = "";
      }
    }
  };

  const handleRemove = () => {
    pickToken.current += 1;
    setBusyBoth(false);
    setError(null);
    onChange(null);
  };

  const approxKb = value ? Math.max(1, Math.round((value.length * 3) / 4 / 1024)) : 0;

  return (
    <div>
      <span className={labelCls}>{label}</span>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/*,.heic,.heif"
        className="peer sr-only"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
      {value ? (
        <div className="relative rounded-2xl overflow-hidden border border-gray-200 peer-focus-visible:ring-2 peer-focus-visible:ring-[#FF6600] peer-focus-visible:ring-offset-2">
          {/* Data-URL preview of the foreman's own upload. */}
          <img src={value} alt="Attached receipt" className="w-full max-h-56 object-cover" />
          {busy && (
            <div className="absolute inset-0 bg-black/45 text-white text-sm font-bold flex items-center justify-center gap-2">
              <Hourglass className="w-5 h-5 animate-pulse" /> Photo tayyar ho rahi hai…
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-black/55 text-white text-xs font-semibold px-3 py-2 flex items-center justify-between">
            <span>Photo lag gayi · ~{approxKb} KB</span>
            <span className="flex gap-2">
              <label
                htmlFor={inputId}
                className={`px-3 py-1.5 rounded-full bg-white/20 font-bold ${
                  busy ? "opacity-50 pointer-events-none" : "cursor-pointer"
                }`}
              >
                Change
              </label>
              <button
                type="button"
                onClick={handleRemove}
                disabled={busy}
                className="px-3 py-1.5 rounded-full bg-red-500 font-bold flex items-center gap-1 disabled:opacity-50"
              >
                <X className="w-3.5 h-3.5" /> Remove
              </button>
            </span>
          </div>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          className="flex items-center justify-center gap-2 min-h-[56px] rounded-2xl border-2 border-dashed border-gray-300 bg-[#F9FAFB] text-gray-600 font-bold text-sm cursor-pointer active:bg-orange-50 active:border-[#FF6600] peer-focus-visible:ring-2 peer-focus-visible:ring-[#FF6600] peer-focus-visible:ring-offset-2 peer-focus-visible:border-[#FF6600]"
        >
          {busy ? (
            <>
              <Hourglass className="w-5 h-5 animate-pulse" /> Photo tayyar ho rahi hai…
            </>
          ) : (
            <>
              <Camera className="w-5 h-5 text-[#FF6600]" />
              <ImagePlus className="w-5 h-5 text-gray-400 -ml-1" />
              Photo lein / select karein
            </>
          )}
        </label>
      )}
      {error && <p className="mt-1.5 text-sm font-semibold text-red-600">{error}</p>}
    </div>
  );
}
