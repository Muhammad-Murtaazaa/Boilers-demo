"use client";

import { useState } from "react";
import { Building2, X } from "lucide-react";
import { DemoStore } from "../../demo-store";

// Add Site — creates a brand-new client site by registering its FIRST boiler
// through the same DemoStore.addBoiler path as Boilers Fleet → Register
// Boiler. Because Client Sites, the Dashboard, every site dropdown and the
// Reports site list all derive from the boiler fleet, the new site appears
// everywhere (and syncs to every user) the moment this form is submitted.
// The boiler starts Operational, per the fleet-wide rule.

const DEFAULT_BOILER_IMAGE = "/boilers/boiler_steammax.jpg";

// "5", "5 TPH" → "5,000 kg/hr"; "5000" → "5,000 kg/hr"; "5,000 kg/hr" stays;
// anything else is kept exactly as typed (capacity is a display string).
export function capacityToDisplay(raw: string): string {
  const t = raw.trim();
  if (!t) return "—";
  const m = t.match(/^([\d,]+(?:\.\d+)?)\s*(.*)$/);
  if (m) {
    const n = parseFloat(m[1]!.replace(/,/g, ""));
    const unit = (m[2] ?? "").toLowerCase();
    if (Number.isFinite(n) && n > 0) {
      if (unit.startsWith("tph") || unit.startsWith("t/h") || unit.includes("ton")) {
        return `${Math.round(n * 1000).toLocaleString("en-PK")} kg/hr`;
      }
      if (unit.includes("kg")) return `${n.toLocaleString("en-PK")} kg/hr`;
      if (unit === "") {
        return n <= 100
          ? `${Math.round(n * 1000).toLocaleString("en-PK")} kg/hr`
          : `${n.toLocaleString("en-PK")} kg/hr`;
      }
    }
  }
  return t;
}

const inputCls =
  "w-full px-3 py-2.5 text-sm bg-[#F3F4F7] rounded-xl border border-transparent focus:border-[#FF6600] focus:bg-white focus:outline-none placeholder:text-gray-400";
const labelCls = "block text-xs font-bold text-gray-700 mb-1";

export default function AddSiteModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [clientName, setClientName] = useState("");
  const [siteName, setSiteName] = useState("");
  const [cityLocation, setCityLocation] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [model, setModel] = useState("");
  const [capacity, setCapacity] = useState("");
  const [fuelType, setFuelType] = useState("Biomass Briquettes (Cotton Stalk)");
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (!open) return null;

  const fuelOptions = DemoStore.getFuelTypeOptions();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!clientName.trim()) next.clientName = "Client / company name is required.";
    if (!siteName.trim()) next.siteName = "Site name is required.";
    if (!model.trim()) next.model = "Boiler model is required — every site starts with its first boiler.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    DemoStore.addBoiler({
      model: model.trim(),
      clientName: clientName.trim(),
      siteName: siteName.trim(),
      siteLocation: cityLocation.trim() || "—",
      image: DEFAULT_BOILER_IMAGE,
      status: "operational",
      capacityKgPerHour: capacityToDisplay(capacity),
      fuelType,
      installationDate: new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
      operatingHours: "0 hrs",
      leadOperatorName: contactName.trim() || "—",
      siteContactName: contactName.trim() || undefined,
      siteContactPhone: contactPhone.trim() || undefined,
    });

    setClientName("");
    setSiteName("");
    setCityLocation("");
    setContactName("");
    setContactPhone("");
    setModel("");
    setCapacity("");
    setErrors({});
    onClose();
  };

  const err = (key: string) =>
    errors[key] ? <p className="text-xs font-semibold text-red-600 mt-1">{errors[key]}</p> : null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center px-3 py-6"
      role="dialog"
      aria-modal="true"
      aria-label="Add a new client site"
    >
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/50 backdrop-blur-[2px] cursor-default" />
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-gray-200 max-h-full overflow-y-auto">
        <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-orange-50 border border-orange-200 flex items-center justify-center text-[#FF6600]">
              <Building2 className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold tracking-tight font-[family-name:var(--font-display)] text-gray-900">
                Add a New Client Site
              </h2>
              <p className="text-xs text-gray-500">
                The site and its first boiler appear everywhere — Dashboard, dropdowns and Reports — for everyone, straight away.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4" noValidate>
          <div>
            <label className={labelCls} htmlFor="addsite-client">Client / Company Name *</label>
            <input
              id="addsite-client"
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g. Punjab Cotton Spinning Mills"
              className={inputCls}
            />
            {err("clientName")}
          </div>

          <div>
            <label className={labelCls} htmlFor="addsite-site">Site Name *</label>
            <input
              id="addsite-site"
              type="text"
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              placeholder="e.g. Punjab Cotton Mills — Lahore"
              className={inputCls}
            />
            {err("siteName")}
          </div>

          <div>
            <label className={labelCls} htmlFor="addsite-location">City &amp; Location</label>
            <input
              id="addsite-location"
              type="text"
              value={cityLocation}
              onChange={(e) => setCityLocation(e.target.value)}
              placeholder="e.g. Multan Road Industrial Area, Lahore"
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls} htmlFor="addsite-contact">Contact Person (optional)</label>
              <input
                id="addsite-contact"
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="e.g. Ahmed Raza"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="addsite-phone">Phone (optional)</label>
              <input
                id="addsite-phone"
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+92 300 0000000"
                className={inputCls}
              />
            </div>
          </div>

          <div className="pt-2 border-t border-gray-100">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">
              First boiler at this site
            </h3>
            <div className="space-y-4">
              <div>
                <label className={labelCls} htmlFor="addsite-model">Boiler Model *</label>
                <input
                  id="addsite-model"
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="e.g. Thermax SteamMax 5T"
                  className={inputCls}
                />
                {err("model")}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls} htmlFor="addsite-capacity">Capacity</label>
                  <input
                    id="addsite-capacity"
                    type="text"
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    placeholder="e.g. 5 TPH"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="addsite-fuel">Fuel Type</label>
                  <select
                    id="addsite-fuel"
                    value={fuelType}
                    onChange={(e) => setFuelType(e.target.value)}
                    className={inputCls}
                  >
                    {fuelOptions.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-gray-500 bg-gray-50 border border-gray-100 rounded-xl px-3 py-2.5">
            The new boiler starts <strong>Operational</strong>. Its site starts at Rs. 0 in Reports
            and fills in as expenses, steam and deliveries are logged against it.
          </p>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[44px] rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 min-h-[44px] rounded-full bg-[#FF6600] hover:bg-[#e55c00] text-white text-sm font-bold"
            >
              Add Site &amp; Boiler
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
