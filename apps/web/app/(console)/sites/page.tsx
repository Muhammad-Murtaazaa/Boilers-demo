"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Building2, Gauge, MapPin, Phone, Plus, Search } from "lucide-react";
import { DemoStore } from "../../demo-store";
import AddSiteModal from "../_components/AddSiteModal";

// Client Facility Sites — DERIVED from the shared fleet: one card per
// distinct boiler siteName, with real boiler/staff counts. Previously this
// page rendered a hard-coded list of 6 sites (two real sites were missing)
// with counts propped up by `|| 1` / `|| 3` fallbacks that invented
// boilers and staff, and it never subscribed, so even those counts froze.
interface DerivedSite {
  name: string;
  client: string;
  location: string;
  boilerModels: string[];
  fuelTypes: string[];
  boilerCount: number;
  staffCount: number;
  status: "Active" | "In Maintenance" | "Standby";
  supervisor: { name: string; phone: string; avatar: string } | null;
  foreman: { name: string; phone: string; avatar: string } | null;
  contact: { name: string; phone: string } | null;
}

export default function SitesPage() {
  const [search, setSearch] = useState("");
  const [showAddSite, setShowAddSite] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const unsub = DemoStore.subscribe(() => setTick((t) => t + 1));
    return () => unsub();
  }, []);

  const sites = useMemo<DerivedSite[]>(() => {
    void tick; // recompute whenever the store notifies
    const boilers = DemoStore.getBoilers();
    const staff = DemoStore.getStaff();
    const bySite = new Map<string, DerivedSite>();
    for (const b of boilers) {
      let site = bySite.get(b.siteName);
      if (!site) {
        site = {
          name: b.siteName,
          client: b.clientName,
          location: b.siteLocation,
          boilerModels: [],
          fuelTypes: [],
          boilerCount: 0,
          staffCount: 0,
          status: "Standby",
          supervisor: null,
          foreman: null,
          contact: null,
        };
        bySite.set(b.siteName, site);
      }
      site.boilerCount += 1;
      if (!site.boilerModels.includes(b.model)) site.boilerModels.push(b.model);
      if (!site.fuelTypes.includes(b.fuelType)) site.fuelTypes.push(b.fuelType);
    }
    for (const site of bySite.values()) {
      const siteBoilers = boilers.filter((b) => b.siteName === site.name);
      const siteStaff = staff.filter((s) => s.assignedSite === site.name);
      site.staffCount = siteStaff.length;
      site.status = siteBoilers.some((b) => b.status === "operational")
        ? "Active"
        : siteBoilers.some((b) => b.status === "maintenance")
          ? "In Maintenance"
          : "Standby";
      const sup = siteStaff.find((s) => s.role === "Shift Supervisor");
      site.supervisor = sup ? { name: sup.name, phone: sup.phone, avatar: sup.avatar } : null;
      const leadName = siteBoilers[0]?.leadOperatorName;
      const lead = leadName ? staff.find((s) => s.name === leadName) : undefined;
      site.foreman = leadName
        ? { name: leadName, phone: lead?.phone ?? "", avatar: lead?.avatar ?? "" }
        : null;
      const contactBoiler = siteBoilers.find((b) => b.siteContactName);
      site.contact = contactBoiler
        ? { name: contactBoiler.siteContactName!, phone: contactBoiler.siteContactPhone ?? "" }
        : null;
    }
    return Array.from(bySite.values());
  }, [tick]);

  return (
    <>
      <SitesGrid sites={sites} search={search} setSearch={setSearch} onAddSite={() => setShowAddSite(true)} />
      <AddSiteModal open={showAddSite} onClose={() => setShowAddSite(false)} />
    </>
  );
}

function SitesGrid({
  sites,
  search,
  setSearch,
  onAddSite,
}: {
  sites: DerivedSite[];
  search: string;
  setSearch: (v: string) => void;
  onAddSite: () => void;
}) {
  const filtered = sites.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [s.name, s.client, s.location, s.supervisor?.name ?? "", s.foreman?.name ?? ""]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });
  const activeCount = sites.filter((s) => s.status === "Active").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-100 text-[#FF6600] uppercase tracking-wider">
              Deployment Facilities
            </span>
            <span className="text-xs text-gray-500 font-medium">Stationed Personnel & Station Oversight</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111827] tracking-tight font-[family-name:var(--font-display)] mt-1">
            Client Facility Sites
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Every site with a Stoker boiler in the shared fleet — derived live from Boilers and HR data, so a new deployment appears here on its own.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="bg-white px-4 py-2.5 rounded-2xl border border-gray-200 shadow-sm">
            <span className="text-[10px] font-bold text-gray-400 block uppercase">Operational Footprint</span>
            <span className="text-base font-extrabold text-gray-900">
              {sites.length} Industrial Facilities · {activeCount} Active
            </span>
          </div>
          <button
            onClick={onAddSite}
            className="flex items-center gap-2 px-5 min-h-[48px] rounded-2xl bg-[#FF6600] hover:bg-[#e55c00] text-white text-sm font-extrabold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Site</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-5 sm:p-7 border border-gray-200/90 shadow-sm space-y-6">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-gray-100">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search facility sites, clients, supervisors, foremen..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-[#F3F4F7] text-xs rounded-xl border border-transparent focus:border-[#FF6600] focus:bg-white focus:outline-none placeholder:text-gray-400"
            />
          </div>

          <Link
            href="/steam"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-[#FF6600] bg-orange-50 hover:bg-orange-100 border border-orange-200"
          >
            <Gauge className="w-4 h-4" />
            <span>Steam Telemetry</span>
          </Link>
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-gray-500 py-8 text-center">
            No facility sites match your search. Clear the search to see all {sites.length} sites.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((s) => (
              <div
                key={s.name}
                className="p-5 rounded-2xl bg-[#F8F9FB] border border-gray-200/80 hover:border-orange-300 transition-all flex flex-col justify-between space-y-4 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#FF6600] flex items-center justify-center font-bold">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                      s.status === "Active"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : s.status === "Standby"
                          ? "bg-gray-100 text-gray-700 border-gray-300"
                          : "bg-amber-50 text-amber-700 border-amber-200"
                    }`}>
                      ● {s.status}
                    </span>
                  </div>

                  <h3 className="font-extrabold text-sm sm:text-base text-gray-900 mt-3 leading-snug">{s.name}</h3>
                  <span className="text-xs text-gray-500 font-semibold block mt-0.5">{s.client}</span>

                  <div className="flex items-center gap-1.5 mt-2 text-[11px] text-gray-600">
                    <MapPin className="w-3.5 h-3.5 text-[#FF6600] shrink-0" />
                    <span className="truncate">{s.location}</span>
                  </div>

                  {s.contact && (
                    <div className="flex items-center gap-1.5 mt-1.5 text-[11px] text-gray-600">
                      <Phone className="w-3.5 h-3.5 text-[#FF6600] shrink-0" />
                      <span className="truncate">
                        Site contact: {s.contact.name}
                        {s.contact.phone ? ` · ${s.contact.phone}` : ""}
                      </span>
                    </div>
                  )}

                  <div className="mt-3 p-2.5 rounded-xl bg-white border border-gray-200/70 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-gray-500">Boilers on site:</span>
                      <span className="font-bold text-gray-900">{s.boilerCount}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-gray-500">Staff stationed:</span>
                      <span className="font-bold text-gray-900">{s.staffCount}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-gray-500">Models:</span>
                      <span className="font-semibold text-gray-900 text-right">{s.boilerModels.join(", ")}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-gray-500">Fuel:</span>
                      <span className="font-semibold text-orange-600 text-right">{s.fuelTypes.join(", ")}</span>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-gray-200/60 space-y-2.5">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
                      Station Personnel Leadership
                    </div>

                    {s.supervisor ? (
                      <div className="flex items-center justify-between p-2 rounded-xl bg-amber-50/70 border border-amber-200/60">
                        <div className="flex items-center gap-2 min-w-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={s.supervisor.avatar}
                            alt={s.supervisor.name}
                            className="w-7 h-7 rounded-full object-cover shrink-0 ring-1 ring-amber-400"
                            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-gray-900 truncate">{s.supervisor.name}</div>
                            <div className="text-[9px] font-bold text-amber-800">Site Supervisor</div>
                          </div>
                        </div>
                        {s.supervisor.phone && (
                          <a href={`tel:${s.supervisor.phone}`} className="p-1 rounded-lg text-amber-700 hover:bg-amber-100" title={s.supervisor.phone}>
                            <Phone className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    ) : (
                      <div className="p-2 rounded-xl bg-gray-50 border border-gray-200 text-[11px] text-gray-500">
                        No Shift Supervisor assigned to this site in HR yet.
                      </div>
                    )}

                    {s.foreman ? (
                      <div className="flex items-center justify-between p-2 rounded-xl bg-blue-50/70 border border-blue-200/60">
                        <div className="flex items-center gap-2 min-w-0">
                          {s.foreman.avatar && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={s.foreman.avatar}
                              alt={s.foreman.name}
                              className="w-7 h-7 rounded-full object-cover shrink-0 ring-1 ring-blue-400"
                              onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                            />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-gray-900 truncate">{s.foreman.name}</div>
                            <div className="text-[9px] font-bold text-blue-800">Lead Operator (Boiler Foreman)</div>
                          </div>
                        </div>
                        {s.foreman.phone && (
                          <a href={`tel:${s.foreman.phone}`} className="p-1 rounded-lg text-blue-700 hover:bg-blue-100" title={s.foreman.phone}>
                            <Phone className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    ) : (
                      <div className="p-2 rounded-xl bg-gray-50 border border-gray-200 text-[11px] text-gray-500">
                        No lead operator recorded for this site&apos;s boilers yet.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
