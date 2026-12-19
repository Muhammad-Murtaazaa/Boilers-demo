"use client";

// Shared kit for the foreman field app (/f/*): store subscription, the
// active-user/site context (foreman = fixed to his site, anyone else gets
// a site picker), formatting, status chips and the receipt-photo attach
// control with client-side downscaling. Built against CLIENTMODEL-SPEC.md.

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
    sites,
    site,
    siteId: site?.id ?? "",
    setPickedSiteId,
    enteredBy: user?.name ?? "Field App",
  };
}

/**
 * "My entries" scoping: a foreman sees what he entered; an admin viewing a
 * site sees everything entered for that site (whoever entered it).
 */
export function isMine(
  ctx: FieldContext,
  entry: { siteId: string; enteredBy: string }
): boolean {
  if (entry.siteId !== ctx.siteId) return false;
  if (ctx.isForeman) return entry.enteredBy === ctx.enteredBy;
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

/** Foreman: fixed site chip. Admin/others: big site picker. */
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
        Viewing site ({ctx.user?.role ?? "Admin"})
      </label>
      <select
        id="field-site-picker"
        value={ctx.siteId}
        onChange={(e) => ctx.setPickedSiteId(e.target.value)}
        className={inputCls}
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

// ---------------------------------------------------------------------------
// Photo attach — file input, canvas downscale to max 1200px, JPEG ~0.7,
// stepping quality/size down until the data URL is ~400KB or less.
// ---------------------------------------------------------------------------

const MAX_PHOTO_DIM = 1200;
const MAX_PHOTO_CHARS = 400 * 1024;

async function downscalePhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("That file is not a photo. Please choose an image.");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read that photo. Please try another."));
      el.src = objectUrl;
    });

    const steps: Array<{ dim: number; quality: number }> = [
      { dim: MAX_PHOTO_DIM, quality: 0.7 },
      { dim: MAX_PHOTO_DIM, quality: 0.55 },
      { dim: 1000, quality: 0.5 },
      { dim: 800, quality: 0.45 },
      { dim: 640, quality: 0.4 },
    ];

    let smallest = "";
    for (const step of steps) {
      const scale = Math.min(1, step.dim / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx2d = canvas.getContext("2d");
      if (!ctx2d) throw new Error("Photo processing is not available on this device.");
      ctx2d.fillStyle = "#FFFFFF";
      ctx2d.fillRect(0, 0, w, h);
      ctx2d.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL("image/jpeg", step.quality);
      if (!smallest || dataUrl.length < smallest.length) smallest = dataUrl;
      if (dataUrl.length <= MAX_PHOTO_CHARS) return dataUrl;
    }
    if (smallest && smallest.length <= MAX_PHOTO_CHARS * 1.25) return smallest;
    throw new Error("That photo is too large even after shrinking. Please take a smaller photo.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function PhotoAttach({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | null;
  onChange: (dataUrl: string | null) => void;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onChange(await downscalePhoto(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not attach that photo.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const approxKb = value ? Math.max(1, Math.round((value.length * 3) / 4 / 1024)) : 0;

  return (
    <div>
      <span className={labelCls}>{label}</span>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
      {value ? (
        <div className="relative rounded-2xl overflow-hidden border border-gray-200">
          {/* Data-URL preview of the foreman's own upload. */}
          <img src={value} alt="Attached receipt" className="w-full max-h-56 object-cover" />
          <div className="absolute inset-x-0 bottom-0 bg-black/55 text-white text-xs font-semibold px-3 py-2 flex items-center justify-between">
            <span>Photo attached · ~{approxKb} KB</span>
            <span className="flex gap-2">
              <label
                htmlFor={inputId}
                className="px-3 py-1.5 rounded-full bg-white/20 font-bold cursor-pointer"
              >
                Change
              </label>
              <button
                type="button"
                onClick={() => onChange(null)}
                className="px-3 py-1.5 rounded-full bg-red-500 font-bold flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Remove
              </button>
            </span>
          </div>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          className="flex items-center justify-center gap-2 min-h-[56px] rounded-2xl border-2 border-dashed border-gray-300 bg-[#F9FAFB] text-gray-600 font-bold text-sm cursor-pointer active:bg-orange-50 active:border-[#FF6600]"
        >
          {busy ? (
            <>
              <Hourglass className="w-5 h-5 animate-pulse" /> Shrinking photo…
            </>
          ) : (
            <>
              <Camera className="w-5 h-5 text-[#FF6600]" />
              <ImagePlus className="w-5 h-5 text-gray-400 -ml-1" />
              Take / choose photo
            </>
          )}
        </label>
      )}
      {error && <p className="mt-1.5 text-sm font-semibold text-red-600">{error}</p>}
    </div>
  );
}
