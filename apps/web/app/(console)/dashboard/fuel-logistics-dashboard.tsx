"use client";

import { useState, useEffect } from "react";
import {
  Truck,
  Building2,
  Boxes,
  TrendingUp,
  Flame,
  Scale,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
  Filter,
  DollarSign,
  Fuel,
  MapPin,
  ChevronRight,
  User,
  ShieldCheck,
  Search,
  ExternalLink,
} from "lucide-react";
import {
  DemoStore,
  dispatchVerification,
  DemoSupplier,
  DemoFuelDispatch,
  DemoBoiler,
  DemoMonthEndReconciliation,
} from "../../demo-store";
import DeleteButton from "../_components/DeleteButton";

export function FuelLogisticsDashboard() {
  const [suppliers, setSuppliers] = useState<DemoSupplier[]>([]);
  const [dispatches, setDispatches] = useState<DemoFuelDispatch[]>([]);
  const [boilers, setBoilers] = useState<DemoBoiler[]>([]);
  const [monthEndList, setMonthEndList] = useState<DemoMonthEndReconciliation[]>([]);
  const [steamFuelRatio, setSteamFuelRatio] = useState<number | null>(null);
  const [selectedSiteFilter, setSelectedSiteFilter] = useState<string>("All");
  const [selectedVendorFilter, setSelectedVendorFilter] = useState<string>("All");

  const refreshData = () => {
    setSuppliers(DemoStore.getSuppliers());
    // Only office-approved loads feed these KPIs, vendor shares and lists:
    // pending field entries (and rejected ones) count for nothing until
    // the office verifies them on the Deliveries page.
    setDispatches(DemoStore.getFuelDispatches().filter((d) => dispatchVerification(d) === "approved"));
    setBoilers(DemoStore.getBoilers());
    setMonthEndList(DemoStore.getMonthEndReconciliations());
    const steam = DemoStore.getSteamRecords();
    const steamTons = steam.reduce((s, r) => s + r.steamGeneratedTons, 0);
    const fuelTons = steam.reduce((s, r) => s + r.fuelConsumedTons, 0);
    setSteamFuelRatio(fuelTons > 0 ? steamTons / fuelTons : null);
  };

  useEffect(() => {
    refreshData();
    const unsub = DemoStore.subscribe(refreshData);
    return () => unsub();
  }, []);

  // Filtered Dispatches
  const filteredDispatches = dispatches.filter((d) => {
    const matchesSite = selectedSiteFilter === "All" || d.targetSite.includes(selectedSiteFilter);
    const matchesVendor = selectedVendorFilter === "All" || d.vendorName === selectedVendorFilter;
    return matchesSite && matchesVendor;
  });

  // KPI Calculations — dispatch figures follow the site/vendor filters below;
  // spend and shortfall are computed over DELIVERED loads only (an in-transit
  // load has received 0 t, so pricing it as "spent" or counting its full
  // tonnage as shortfall — the old code did both — fabricates the numbers).
  const totalDispatchedTons = filteredDispatches.reduce((acc, curr) => acc + curr.dispatchedTons, 0);
  const deliveredDispatches = filteredDispatches.filter((d) => d.status !== "In Transit" && d.status !== "Dispatched");
  const totalReceivedTons = deliveredDispatches.reduce((acc, curr) => acc + curr.receivedTons, 0);
  const totalFuelSpendPkr = deliveredDispatches.reduce((acc, curr) => acc + curr.totalCostPkr, 0);
  const inTransitSpendPkr = filteredDispatches
    .filter((d) => d.status === "In Transit" || d.status === "Dispatched")
    .reduce((acc, curr) => acc + curr.totalCostPkr, 0);
  const deliveredDispatchedTons = deliveredDispatches.reduce((acc, curr) => acc + curr.dispatchedTons, 0);
  const totalVarianceTons = deliveredDispatches.reduce((acc, curr) => acc + curr.varianceTons, 0);
  const avgShortfallPct = deliveredDispatchedTons > 0 ? ((Math.abs(totalVarianceTons) / deliveredDispatchedTons) * 100).toFixed(2) : "0.00";
  const distinctTargetSites = new Set(dispatches.map((d) => d.targetSite)).size;

  // Month-end figures use ONE audit period: the month with the most site
  // reconciliations. Summing every record mixed two periods and counted
  // Chenab Textile twice, which produced a negative "computed closing stock".
  const monthCounts = new Map<string, number>();
  for (const m of monthEndList) monthCounts.set(m.month, (monthCounts.get(m.month) ?? 0) + 1);
  const auditMonth = Array.from(monthCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  const periodRecords = monthEndList.filter((m) => m.month === auditMonth);
  const totalClosingStockTons = periodRecords.reduce((acc, curr) => acc + curr.physicalDipStock, 0);
  const totalOpeningStockTons = periodRecords.reduce((acc, curr) => acc + curr.openingStock, 0);
  const totalMonthEndReceivedTons = periodRecords.reduce((acc, curr) => acc + curr.receivedStock, 0);
  const totalBurnedTons = periodRecords.reduce((acc, curr) => acc + curr.consumedStock, 0);
  const totalBookClosingTons = periodRecords.reduce((acc, curr) => acc + curr.bookClosingStock, 0);
  const totalVarianceQty = periodRecords.reduce((acc, curr) => acc + curr.varianceQuantity, 0);
  const overallVariancePct = totalBookClosingTons > 0 ? ((totalVarianceQty / totalBookClosingTons) * 100).toFixed(2) : "0.00";
  const autonomyDaysFleet = totalBurnedTons > 0 ? totalClosingStockTons / (totalBurnedTons / 30) : 0;

  // Group Dispatches by Vendor
  const vendorBreakdown = suppliers.map((sup) => {
    const vendorDispatches = dispatches.filter((d) => d.vendorName === sup.name);
    const tons = vendorDispatches.reduce((s, d) => s + d.dispatchedTons, 0);
    const delivered = vendorDispatches.filter((d) => d.status !== "In Transit" && d.status !== "Dispatched");
    const receivedTons = delivered.reduce((s, d) => s + d.receivedTons, 0);
    const spend = delivered.reduce((s, d) => s + d.totalCostPkr, 0);
    const avgRate = receivedTons > 0 ? Math.round(spend / receivedTons) : 0;
    const sharePct = totalDispatchedTons > 0 ? ((tons / totalDispatchedTons) * 100).toFixed(1) : "0";
    return {
      supplier: sup,
      tons,
      spend,
      avgRate,
      sharePct,
      dispatchesCount: vendorDispatches.length,
    };
  });

  // Site breakdown — derived from the audit month's reconciliation records
  // joined to the real fleet/staff. The old version hard-coded 4 legacy
  // depot names with fabricated fallbacks (35.0 t stock, burned = received
  // x 0.92, autonomy = stock / 3.2) for any site without a record.
  const staffList = DemoStore.getStaff();
  const siteBreakdown = periodRecords.map((me) => {
    const boiler = boilers.find((b) => b.siteName === me.siteName);
    const supervisor = staffList.find((s) => s.assignedSite === me.siteName && s.role === "Shift Supervisor");
    const autonomyDays = me.consumedStock > 0 ? me.physicalDipStock / (me.consumedStock / 30) : 0;
    return {
      name: me.siteName,
      boilerModel: me.boilerModel,
      supervisor: supervisor?.name ?? "Not assigned in HR",
      foreman: boiler?.leadOperatorName ?? "—",
      received: me.receivedStock,
      burned: me.consumedStock,
      currentStock: me.physicalDipStock,
      autonomyDays: autonomyDays.toFixed(1),
      primaryFuel: me.fuelType,
    };
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Top 4 KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Fuel Procured */}
        <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
              Total Fuel Sourced
            </div>
            <div className="text-2xl font-black text-gray-900 font-mono tracking-tight mt-1">
              {totalDispatchedTons.toFixed(1)} <span className="text-sm font-semibold text-gray-500">Tonnes</span>
            </div>
            <div className="text-[11px] font-mono text-emerald-700 font-bold mt-0.5">
              Rs. {totalFuelSpendPkr.toLocaleString("en-PK")} for delivered fuel{inTransitSpendPkr > 0 ? ` · Rs. ${inTransitSpendPkr.toLocaleString("en-PK")} in transit` : ""}
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center text-[#FF6600]">
            <Truck className="w-5 h-5" />
          </div>
        </div>

        {/* Total Fuel Dispatched to Sites */}
        <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
              Delivered to Sites
            </div>
            <div className="text-2xl font-black text-gray-900 font-mono tracking-tight mt-1">
              {totalReceivedTons.toFixed(1)} <span className="text-sm font-semibold text-gray-500">Tonnes</span>
            </div>
            <div className="text-[11px] text-gray-500 mt-0.5">
              Across {distinctTargetSites} delivery destinations · {avgShortfallPct}% avg shortfall on delivered loads
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        {/* Total Fuel Burned in Boilers */}
        <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
              Total Fuel Burned ({auditMonth} Reconciliation)
            </div>
            <div className="text-2xl font-black text-gray-900 font-mono tracking-tight mt-1">
              {totalBurnedTons.toFixed(1)} <span className="text-sm font-semibold text-gray-500">Tonnes</span>
            </div>
            <div className="text-[11px] text-orange-600 font-bold mt-0.5 flex items-center gap-1">
              <Flame className="w-3.5 h-3.5" />
              <span>{steamFuelRatio !== null ? `${steamFuelRatio.toFixed(2)} kg Steam / kg Fuel (from steam logs)` : "Efficiency unavailable — no steam logs"}</span>
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
            <Flame className="w-5 h-5" />
          </div>
        </div>

        {/* Month-Ending Silo Reserves */}
        <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
              Month-End Silo Reserves
            </div>
            <div className="text-2xl font-black text-gray-900 font-mono tracking-tight mt-1">
              {totalClosingStockTons.toFixed(1)} <span className="text-sm font-semibold text-gray-500">Tonnes</span>
            </div>
            <div className="text-[11px] text-emerald-700 font-bold mt-0.5 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{autonomyDaysFleet.toFixed(1)} Days Autonomy at {auditMonth}&apos;s average burn</span>
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
            <Boxes className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* SECTION 1: FUEL BOUGHT BY VENDOR BREAKDOWN */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-100 gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-orange-100 text-[#FF6600]">
                <Truck className="w-4 h-4" />
              </span>
              <h2 className="text-base font-extrabold text-gray-900">
                Fuel Purchased by Vendor (All Fuel Suppliers)
              </h2>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Comprehensive breakdown of total biomass fuel bought from each contracted Pakistani supplier
            </p>
          </div>

          <span className="text-xs font-bold text-gray-400">
            {suppliers.length} Certified Biomass & Fuel Vendors
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {vendorBreakdown.map((vb) => (
            <div
              key={vb.supplier.id}
              className="bg-gray-50/70 hover:bg-white rounded-2xl border border-gray-200/90 p-4 transition-all hover:shadow-md flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-orange-100 text-[#FF6600]">
                      {vb.supplier.code}
                    </span>
                    <h3 className="font-bold text-gray-900 text-sm mt-1 line-clamp-1">
                      {vb.supplier.name}
                    </h3>
                    <span className="text-[11px] font-semibold text-gray-500 block">
                      {vb.supplier.category}
                    </span>
                  </div>

                  <span className="font-bold text-xs text-amber-500 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200 shrink-0">
                    ★ {vb.supplier.rating.toFixed(1)}
                  </span>
                </div>

                <div className="flex items-center gap-1 text-[11px] text-gray-500">
                  <MapPin className="w-3 h-3 text-[#FF6600] shrink-0" />
                  <span className="truncate">{vb.supplier.address}, {vb.supplier.city}</span>
                </div>

                {/* Sourcing Stats */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-200/60 font-mono text-xs">
                  <div className="bg-white p-2 rounded-xl border border-gray-100">
                    <span className="text-[10px] font-sans font-medium text-gray-400 block">Total Supplied</span>
                    <span className="font-black text-gray-900 text-sm">{vb.tons.toFixed(1)} t</span>
                  </div>

                  <div className="bg-white p-2 rounded-xl border border-gray-100">
                    <span className="text-[10px] font-sans font-medium text-gray-400 block">Total Spend</span>
                    <span className="font-black text-[#FF6600] text-xs">Rs. {vb.spend.toLocaleString("en-PK")}</span>
                  </div>
                </div>

                {/* Sourcing Share Bar */}
                <div className="space-y-1 pt-1">
                  <div className="flex justify-between text-[10px] text-gray-500 font-semibold">
                    <span>Share of Total Fleet Fuel:</span>
                    <span className="font-mono text-gray-900">{vb.sharePct}%</span>
                  </div>
                  <div className="w-full bg-gray-200 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-[#FF6600] h-full rounded-full transition-all duration-500"
                      style={{ width: `${vb.sharePct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Vendor Footer */}
              <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-[10px] text-gray-400">
                <span>Avg Rate: <strong className="text-gray-700 font-mono">Rs. {vb.avgRate.toLocaleString("en-PK")}/t</strong></span>
                <span>{vb.dispatchesCount} Shipments Logged</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 2: FUEL SENT TO EACH SITE BREAKDOWN */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-100 gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-blue-100 text-blue-600">
                <Building2 className="w-4 h-4" />
              </span>
              <h2 className="text-base font-extrabold text-gray-900">
                Fuel Sent to Each Site & Station Consumption
              </h2>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Per the {auditMonth} month-end reconciliation: tonnage received at each site, burned in its boilers, and the physical silo dip at period end
            </p>
          </div>

          <span className="text-xs font-bold text-gray-400">
            {siteBreakdown.length} Sites Reconciled · {auditMonth}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {siteBreakdown.map((sb) => (
            <div
              key={sb.name}
              className="bg-gray-50/70 rounded-2xl border border-gray-200/90 p-5 space-y-4 hover:shadow-sm transition-all"
            >
              {/* Site Header */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-gray-900 text-base">{sb.name}</h3>
                  <span className="text-xs font-semibold text-[#FF6600] block mt-0.5">
                    {sb.boilerModel}
                  </span>
                </div>

                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                  {sb.autonomyDays} Days Autonomy
                </span>
              </div>

              {/* Station Staff Info */}
              <div className="p-2.5 bg-white rounded-xl border border-gray-200/70 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[10px] text-gray-400 font-bold block uppercase">Site Supervisor:</span>
                  <span className="font-bold text-gray-800">{sb.supervisor}</span>
                </div>
                <div>
                  <span className="text-[10px] text-gray-400 font-bold block uppercase">Boiler Foreman:</span>
                  <span className="font-bold text-gray-800">{sb.foreman}</span>
                </div>
              </div>

              {/* Metric Pills — all from the site's reconciliation record */}
              <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs">
                <div className="bg-white p-2.5 rounded-xl border border-gray-200/70">
                  <span className="text-[10px] font-sans font-medium text-gray-400 block">Received ({auditMonth})</span>
                  <span className="font-black text-emerald-700 text-sm mt-0.5 block">{sb.received.toFixed(1)} t</span>
                </div>

                <div className="bg-white p-2.5 rounded-xl border border-gray-200/70">
                  <span className="text-[10px] font-sans font-medium text-gray-400 block">Total Burned</span>
                  <span className="font-black text-orange-600 text-sm mt-0.5 block">{sb.burned.toFixed(1)} t</span>
                </div>

                <div className="bg-white p-2.5 rounded-xl border border-gray-200/70">
                  <span className="text-[10px] font-sans font-medium text-gray-400 block">Silo Dip (Physical)</span>
                  <span className="font-black text-blue-700 text-sm mt-0.5 block">{sb.currentStock.toFixed(1)} t</span>
                </div>
              </div>

              {/* Silo Capacity Progress */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500 font-medium">Site Silo Reserve Level:</span>
                  <span className="font-mono font-bold text-gray-900">{sb.currentStock.toFixed(1)} Tonnes</span>
                </div>
                <div className="w-full bg-gray-200 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full rounded-full"
                    style={{ width: `${Math.min(100, (sb.currentStock / 50) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-gray-400 pt-1">
                <span>Primary Fuel: <strong className="text-gray-700 font-medium">{sb.primaryFuel}</strong></span>
                <span>Per month-end reconciliation</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 3: MONTH-ENDING HOW MUCH FUEL (RECONCILIATION & VARIANCE AUDIT) */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-100 gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-emerald-100 text-emerald-600">
                <Boxes className="w-4 h-4" />
              </span>
              <h2 className="text-base font-extrabold text-gray-900">
                Month-Ending Fuel Stock & Silo Autonomy
              </h2>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Opening balance + Received from Vendors - Burned in Boilers = Book Ending vs Physical Silo Dip Soundings
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold px-3 py-1 bg-emerald-50 text-emerald-700 rounded-full border border-emerald-200">
              Audit Period: {auditMonth}
            </span>
          </div>
        </div>

        <div className="border border-gray-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8F9FB] border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Site & Silo Location</th>
                  <th className="py-3 px-4">Fuel Type</th>
                  <th className="py-3 px-4 text-center">Opening Stock (1st)</th>
                  <th className="py-3 px-4 text-center">Received</th>
                  <th className="py-3 px-4 text-center">Burned / Consumed</th>
                  <th className="py-3 px-4 text-center">Book Ending Stock</th>
                  <th className="py-3 px-4 text-center">Physical Silo Dip</th>
                  <th className="py-3 px-4 text-center">Variance (Tonnes / %)</th>
                  <th className="py-3 px-4 text-center">Reserve Runway</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-mono text-[11px]">
                {periodRecords.map((me) => (
                  <tr key={me.id} className="hover:bg-gray-50/80 transition-colors">
                    <td className="py-3 px-4 font-sans">
                      <div className="font-bold text-gray-900">{me.siteName}</div>
                      <div className="text-[10px] text-gray-400 font-mono">{me.boilerModel}</div>
                    </td>

                    <td className="py-3 px-4 font-sans font-medium text-gray-700">
                      {me.fuelType}
                    </td>

                    <td className="py-3 px-4 text-center font-bold text-gray-700">
                      {me.openingStock.toFixed(1)} {me.unit}
                    </td>

                    <td className="py-3 px-4 text-center font-bold text-emerald-700">
                      +{me.receivedStock.toFixed(1)} {me.unit}
                    </td>

                    <td className="py-3 px-4 text-center font-bold text-orange-600">
                      -{me.consumedStock.toFixed(1)} {me.unit}
                    </td>

                    <td className="py-3 px-4 text-center font-black text-gray-900 bg-gray-50/50">
                      {me.bookClosingStock.toFixed(1)} {me.unit}
                    </td>

                    <td className="py-3 px-4 text-center font-black text-blue-700 bg-blue-50/30">
                      {me.physicalDipStock.toFixed(1)} {me.unit}
                    </td>

                    <td className="py-3 px-4 text-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        Math.abs(me.variancePercentage) <= 2.0
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-amber-50 text-amber-700 border border-amber-200"
                      }`}>
                        {me.varianceQuantity > 0 ? `+${me.varianceQuantity}` : me.varianceQuantity} t ({me.variancePercentage}%)
                      </span>
                    </td>

                    <td className="py-3 px-4 text-center font-sans font-bold text-emerald-700">
                      {me.consumedStock > 0 ? (me.physicalDipStock / (me.consumedStock / 30)).toFixed(1) : "—"} Days
                    </td>

                    <td className="py-3 px-4 text-right font-sans">
                      <DeleteButton
                        recordName={`month-end reconciliation — "${me.code}" (${me.month}, ${me.siteName})`}
                        onDelete={() => DemoStore.deleteMonthEndReconciliation(me.id)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#F8F9FB] border-t border-gray-200 font-mono font-black text-xs">
                <tr>
                  <td colSpan={2} className="py-3 px-4 font-sans uppercase text-gray-800">Fleet Totals:</td>
                  <td className="py-3 px-4 text-center">{totalOpeningStockTons.toFixed(1)} Tonnes</td>
                  <td className="py-3 px-4 text-center text-emerald-700">+{totalMonthEndReceivedTons.toFixed(1)} Tonnes</td>
                  <td className="py-3 px-4 text-center text-orange-600">-{totalBurnedTons.toFixed(1)} Tonnes</td>
                  <td className="py-3 px-4 text-center bg-gray-100 text-gray-900">
                    {(totalOpeningStockTons + totalMonthEndReceivedTons - totalBurnedTons).toFixed(1)} Tonnes
                  </td>
                  <td className="py-3 px-4 text-center bg-blue-100 text-blue-900">
                    {totalClosingStockTons.toFixed(1)} Tonnes
                  </td>
                  <td className="py-3 px-4 text-center text-emerald-700">
                    {overallVariancePct}% Overall
                  </td>
                  <td className="py-3 px-4 text-center font-sans text-emerald-700">
                    {autonomyDaysFleet.toFixed(1)} Days Runway
                  </td>
                  <td className="py-3 px-4"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      {/* SECTION 4: RECENT FUEL DELIVERIES & WEIGHBRIDGE AUDIT FEED */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-100 gap-3">
          <div>
            <h2 className="text-base font-extrabold text-gray-900 flex items-center gap-2">
              <Scale className="w-4 h-4 text-[#FF6600]" />
              Recent Fuel Dispatches & Weighbridge Audit Trail
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Dispatched tonnage, weighbridge received tonnage, driver phone, vehicle plate, and proof slips
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-gray-400">Filter Site:</span>
            <select
              value={selectedSiteFilter}
              onChange={(e) => setSelectedSiteFilter(e.target.value)}
              className="px-2.5 py-1 text-xs font-semibold border border-gray-200 rounded-xl bg-white focus:outline-none"
            >
              <option value="All">All Sites</option>
              {Array.from(new Set(dispatches.map((d) => d.targetSite))).map((site) => {
                const token = site.split(" ")[0] ?? site;
                return (
                  <option key={site} value={token}>
                    {site.split("(")[0]?.trim()}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        <div className="divide-y divide-gray-100">
          {filteredDispatches.length === 0 && (
            <p className="text-sm text-gray-500 py-6 text-center">No fuel dispatches match the current filters.</p>
          )}
          {filteredDispatches.map((disp) => (
            <div
              key={disp.id}
              className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-gray-50/60 transition-colors rounded-xl px-2"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#FF6600] flex items-center justify-center shrink-0 border border-orange-100">
                  <Truck className="w-5 h-5" />
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-gray-900">{disp.dispatchNo}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                      {disp.targetSite.split("(")[0]}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      disp.status === "Delivered & Verified"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-amber-50 text-amber-700 border border-amber-200"
                    }`}>
                      {disp.status}
                    </span>
                  </div>

                  <div className="text-xs font-bold text-gray-800 mt-0.5">
                    {disp.fuelType} • <span className="font-medium text-gray-500">{disp.vendorName}</span>
                  </div>

                  <div className="flex items-center gap-3 text-[10px] text-gray-400 mt-1">
                    <span>Vehicle: <strong className="text-gray-600">{disp.vehicleNo}</strong></span>
                    <span>Driver: <strong className="text-gray-600">{disp.driverName} ({disp.driverPhone})</strong></span>
                    <span>Date: <strong className="text-gray-600 font-mono">{disp.deliveryDate}</strong></span>
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="font-mono font-black text-sm text-gray-900">
                  {disp.receivedTons > 0 ? `${disp.receivedTons} t` : `${disp.dispatchedTons} t (In Transit)`}
                </div>
                <div className="text-[11px] font-mono text-[#FF6600] font-bold">
                  Rs. {disp.totalCostPkr.toLocaleString("en-PK")}
                </div>
                {disp.varianceTons !== 0 && (
                  <div className="text-[10px] font-mono text-gray-400">
                    Variance: {disp.varianceTons} t ({disp.variancePct}%)
                  </div>
                )}
                <DeleteButton
                  recordName={`fuel dispatch — "${disp.dispatchNo}" (${disp.vendorName}, ${disp.targetSite})`}
                  onDelete={() => DemoStore.deleteFuelDispatch(disp.id)}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
