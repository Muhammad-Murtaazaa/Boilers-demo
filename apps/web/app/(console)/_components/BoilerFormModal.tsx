"use client";

import { useEffect, useState } from "react";
import { Button, Input } from "@stoker/ui";
import { DemoStore, type DemoBoiler, type DemoSiteOption } from "../../demo-store";

// Register / Edit Boiler — the shared fleet form. Extracted verbatim from
// the Boilers Fleet registry page so the SAME form (fields, site picker,
// validation, store calls) can be opened from the Dashboard's Boilers List
// as well as from Boilers Fleet. Register mode creates via
// DemoStore.addBoiler with status "operational" (fleet-wide rule: every
// boiler is operational); edit mode saves via DemoStore.updateBoiler.

const BOILER_IMAGES = [
  "/boilers/boiler_steammax.jpg",
  "/boilers/boiler_watertube.jpg",
  "/boilers/boiler_biomass.jpg",
  "/boilers/boiler_ecopack.jpg",
];

export default function BoilerFormModal({
  open,
  onClose,
  initialBoiler = null,
}: {
  open: boolean;
  onClose: () => void;
  initialBoiler?: DemoBoiler | null;
}) {
  const [model, setModel] = useState("");
  const [clientName, setClientName] = useState("");
  const [siteName, setSiteName] = useState("");
  const [siteLocation, setSiteLocation] = useState("");
  const [capacity, setCapacity] = useState("3.0");
  const [fuelType, setFuelType] = useState("Biomass Briquettes (Cotton Stalk)");
  const [image, setImage] = useState<string>(BOILER_IMAGES[0]!);
  // Site quick-pick: "__new__" = type a brand-new site below; any other value
  // is an existing fleet site whose client/site/location fill the form.
  const [sitePick, setSitePick] = useState("__new__");
  const [siteOptions, setSiteOptions] = useState<DemoSiteOption[]>([]);
  const [formError, setFormError] = useState("");
  const [editingBoiler, setEditingBoiler] = useState<DemoBoiler | null>(null);
  const [status, setStatus] = useState<DemoBoiler["status"]>("operational");

  // (Re)initialise the form each time the modal opens — register mode starts
  // blank, edit mode starts from the boiler being edited. This replaces the
  // openRegister/openEdit state seeding the registry page used to do.
  useEffect(() => {
    if (!open) return;
    setSiteOptions(DemoStore.getSiteOptions());
    setFormError("");
    if (initialBoiler) {
      const b = initialBoiler;
      setEditingBoiler(b);
      setModel(b.model);
      setClientName(b.clientName);
      setSiteName(b.siteName);
      setSiteLocation(b.siteLocation);
      setCapacity(String(parseFloat(b.capacityKgPerHour.replace(/[^0-9.]/g, "")) / 1000 || 3));
      setFuelType(b.fuelType);
      setImage(b.image);
      setStatus(b.status);
      setSitePick(b.siteName);
    } else {
      setEditingBoiler(null);
      setModel("");
      setClientName("");
      setSiteName("");
      setSiteLocation("");
      setSitePick("__new__");
    }
  }, [open, initialBoiler ]);

  if (!open) return null;

  const handleSitePick = (value: string) => {
    setSitePick(value);
    if (value === "__new__") return;
    const site = siteOptions.find((s) => s.siteName === value);
    if (site) {
      setClientName(site.clientName);
      setSiteName(site.siteName);
      setSiteLocation(site.siteLocation);
    }
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!model.trim()) {
      setFormError("Boiler model is required.");
      return;
    }
    if (!siteName.trim()) {
      setFormError("Site name is required — pick an existing site above or type a new one.");
      return;
    }
    setFormError("");
    if (editingBoiler) {
      const updated = DemoStore.updateBoiler(editingBoiler.id, {
        model: model.trim(),
        clientName: clientName.trim() || "—",
        siteName: siteName.trim(),
        siteLocation: siteLocation.trim() || "—",
        image,
        status,
        capacityKgPerHour: `${(parseFloat(capacity) * 1000).toLocaleString("en-PK")} kg/hr`,
        fuelType,
      });
      if (!updated) {
        setFormError("This boiler could not be saved — check the model and site name.");
        return;
      }
      onClose();
      return;
    }
    DemoStore.addBoiler({
      model: model.trim(),
      clientName: clientName.trim() || "—",
      siteName: siteName.trim(),
      siteLocation: siteLocation.trim() || "—",
      image,
      status: "operational",
      capacityKgPerHour: `${(parseFloat(capacity) * 1000).toLocaleString("en-PK")} kg/hr`,
      fuelType,
      installationDate: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
      operatingHours: "0 hrs",
      leadOperatorName: "—",
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-[var(--surface)] border border-[var(--line)] rounded-[var(--radius-card)] max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
          <h2 className="text-base font-bold text-[var(--ink)] font-[family-name:var(--font-display)]">
            {editingBoiler ? `Edit Boiler — ${editingBoiler.code}` : "Register New Boiler Asset"}
          </h2>
          <button
            onClick={onClose}
            className="text-xs text-[var(--ink-3)] hover:text-[var(--ink)]"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleRegister} className="space-y-4">
          <Input
            label="Boiler Model"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="e.g. Thermax SteamMax 3T"
            required
          />
          <label className="block">
            <span className="text-xs font-semibold text-[var(--ink-2)]">Site for this boiler</span>
            <select
              value={sitePick}
              onChange={(e) => handleSitePick(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm"
            >
              <option value="__new__">＋ Add new site… (fill the site fields below)</option>
              {siteOptions.map((s) => (
                <option key={s.siteName} value={s.siteName}>
                  {s.siteName} — {s.clientName}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Client Name"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g. Chenab Textile Mills Ltd"
            />
            <Input
              label="Capacity (TPH Steam)"
              type="number"
              step="0.1"
              min="0.1"
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              required
            />
          </div>
          <Input
            label="Site Name"
            value={siteName}
            onChange={(e) => setSiteName(e.target.value)}
            placeholder="e.g. Chenab Textile Mills — Faisalabad"
            required
          />
          <Input
            label="Site Location"
            value={siteLocation}
            onChange={(e) => setSiteLocation(e.target.value)}
            placeholder="e.g. Faisalabad Industrial Area"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold text-[var(--ink-2)]">Fuel Type</span>
              <select value={fuelType} onChange={(e) => setFuelType(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm">
                {DemoStore.getFuelTypeOptions().map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[var(--ink-2)]">Photo</span>
              <select value={image} onChange={(e) => setImage(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm">
                <option value={BOILER_IMAGES[0]}>SteamMax (horizontal drum)</option>
                <option value={BOILER_IMAGES[1]}>Water Tube</option>
                <option value={BOILER_IMAGES[2]}>Biomass Furnace</option>
                <option value={BOILER_IMAGES[3]}>Eco Pack</option>
              </select>
            </label>
          </div>
          {editingBoiler && (
            <label className="block">
              <span className="text-xs font-semibold text-[var(--ink-2)]">Status</span>
              <select value={status} onChange={(e) => setStatus(e.target.value as DemoBoiler["status"])} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm">
                <option value="operational">Operational</option>
                <option value="maintenance">In Maintenance</option>
                <option value="standby">Standby</option>
                <option value="issue">Issue Detected</option>
              </select>
            </label>
          )}

          {formError && <p className="text-xs font-semibold text-red-600">{formError}</p>}

          <div className="p-3 bg-[var(--surface-sunk)] border border-[var(--line)] rounded-[var(--radius-control)] text-xs text-[var(--ink-2)]">
            <span className="font-semibold text-[var(--ink)]">Fleet Rule:</span> A registered boiler joins the shared fleet in <code>Operational</code> state and appears immediately on the Dashboard, Steam Records and Client Sites for every user. If its site is new, the site is created with it and shows up in every site dropdown across the app. Assign staff to it from the Dashboard or HR.
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--line)]">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {editingBoiler ? "Save Changes" : "Register Asset"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
