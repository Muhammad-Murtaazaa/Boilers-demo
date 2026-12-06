"use client";

import { startSharedSync } from "./demo-store-sync";

export interface DemoWorker {
  id: string;
  name: string;
  code: string;
  role: "Lead Boiler Operator" | "Biomass Fuel Feeder" | "Maintenance Specialist" | "Water Treatment Tech" | "Shift Supervisor";
  assignedBoilerId: string;
  assignedSite: string;
  shift: "Morning (06:00 - 14:00)" | "Evening (14:00 - 22:00)" | "Night (22:00 - 06:00)";
  status: "active" | "off_duty" | "on_leave";
  phone: string;
  avatar: string;
  dailyWage: string;
}

export interface DemoExpense {
  id: string;
  boilerId: string;
  boilerModel: string;
  siteName: string;
  amount: number;
  category: "Biomass Fuel" | "Water Treatment" | "Lubricants & Oils" | "Spare Parts" | "Crew Allowance" | "General Running";
  description: string;
  loggedBy: string;
  date: string;
  timestamp: string;
  // When set, this expense was paid out of a petty-cash float: its journal
  // posting credits the float's own ledger account (102x) instead of the
  // main operating account (1010), and the float's spent total moves.
  floatId?: string;
}

export interface DemoBoiler {
  id: string;
  code: string;
  model: string;
  clientName: string;
  siteName: string;
  siteLocation: string;
  image: string;
  status: "operational" | "maintenance" | "standby" | "issue";
  statusLabel: string;
  capacityKgPerHour: string;
  fuelType: string;
  installationDate: string;
  operatingHours: string;
  dailyRunningCost: number;
  // Statutory inspection certificate data (shown by Maintenance → Certificates)
  designPressureBar?: number;
  hydroTestPressureBar?: number;
  inspectorateSeal?: string;
  lastHydroTestDate?: string;
  nextInspectionDue?: string;
  leadOperatorName: string;
  lastUpdateMins: number;
  assignedWorkerIds: string[];
  // Optional site contact captured by the Add Site form (the first boiler
  // at a new site carries the site's contact person until staff are assigned).
  siteContactName?: string;
  siteContactPhone?: string;
}

// One row of the site directory: a distinct client site in the fleet.
export interface DemoSiteOption {
  siteName: string;
  clientName: string;
  siteLocation: string;
}

export interface DemoWorkOrder {
  id: string;
  code: string;
  boilerId: string;
  boilerModel: string;
  siteName: string;
  title: string;
  category: "Preventive" | "Corrective" | "Emergency Breakdown" | "Statutory Inspection";
  priority: "Emergency" | "High" | "Medium" | "Low";
  status: "Open" | "In Progress" | "Completed" | "Pending Parts";
  assignedTech: string;
  reportedDate: string;
  targetCompletionDate: string;
  completedDate?: string;
  description: string;
  downtimeHours: number;
  estimatedCost: number;
  partsUsed?: string;
}

export interface DemoPMSchedule {
  id: string;
  code: string;
  boilerId: string;
  boilerModel: string;
  siteName: string;
  taskName: string;
  frequencyDays: number;
  nextDueDate: string;
  lastDoneDate: string;
  criticality: "Critical" | "High" | "Medium";
  assignedRole: string;
  status: "Due Soon" | "Optimal" | "Overdue";
}

export interface DemoSupplier {
  id: string;
  code: string;
  name: string;
  category: string;
  contactPerson: string;
  phone: string;
  email: string;
  address?: string;
  city?: string;
  rating: number;
  leadTimeDays: number;
  status: "Approved" | "Audited" | "Preferred" | "Inactive";
  paymentTerms: string;
  // The rate this vendor usually charges per ton (from their delivery
  // history) — pre-filled when the office verifies a field fuel entry.
  defaultRatePerTon?: number;
}

export interface DemoPurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  siteName: string;
  boilerId: string;
  boilerModel: string;
  issueDate: string;
  deliveryDate: string;
  items: Array<{ description: string; qty: number; uom: string; unitPrice: number; total: number; stockItemId?: string; category?: string }>;
  totalAmount: number;
  status: "Draft" | "Approved" | "In Transit" | "Received & Verified" | "Closed";
  paymentTerms: string;
}

export interface DemoSteamInvoice {
  id: string;
  invoiceNumber: string;
  clientName: string;
  siteName: string;
  boilerId: string;
  boilerModel: string;
  billingPeriod: string;
  steamTonnage: number;
  tariffPerTon: number;
  fuelSurcharge: number;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  status: "Paid" | "Pending" | "Overdue";
  dueDate: string;
  paidDate?: string;
  // Per-client tax setup captured on the invoice (from client_settings at
  // issue time). Absent on older records = 16% borne by the client.
  taxPercent?: number;
  taxBearer?: "client" | "company";
  // How the payment was actually received (set by recordInvoicePayment).
  paymentMethod?: "Cash" | "Bank";
  paymentAccountCode?: string;
  paymentChequeNo?: string;
}

export interface DemoWaterTest {
  id: string;
  sampleNumber: string;
  boilerId: string;
  boilerModel: string;
  siteName: string;
  testedAt: string;
  analyst: string;
  samplePoint: "Boiler Feed Water" | "Drum Water" | "Condensate Return" | "Softener Effluent";
  pH: number;
  tdsPpm: number;
  hardnessPpm: number;
  phosphatePpm: number;
  dissolvedOxygenPpb: number;
  status: "Compliant" | "Out of Spec" | "Action Required";
  correctiveAction?: string;
}

export interface DemoInventoryItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  location: string;
  quantity: number;
  unit: string;
  reorderLevel: number;
  unitCost: number;
  totalValue: number;
  status: "Optimal" | "Low Stock" | "Critical";
}

// ===== USER REQUIREMENTS (PKR EDITIONS) =====

export interface DemoStockCategory {
  id: string;
  name: string;
  code: string;
  description: string;
  isPredefined?: boolean;
}

export interface DemoStockUnit {
  id: string;
  name: string;
  abbreviation: string;
  type: "Weight" | "Volume" | "Count" | "Length";
  isPredefined?: boolean;
}

export interface DemoStockMovement {
  id: string;
  movementNumber: string;
  type: "STOCK_IN" | "STOCK_OUT";
  itemId: string;
  itemSku: string;
  itemName: string;
  category: string;
  quantity: number;
  unit: string;
  siteName: string;
  boilerId?: string;
  boilerModel?: string;
  reference: string;
  vendorName?: string;
  issuedTo?: string;
  performedBy: string;
  date: string;
  timestamp: string;
  balanceAfter: number;
  notes?: string;
}

export interface DemoSteamRecord {
  id: string;
  recordNumber: string;
  date: string;
  shift: "Morning (06:00 - 14:00)" | "Evening (14:00 - 22:00)" | "Night (22:00 - 06:00)";
  boilerId: string;
  boilerModel: string;
  siteName: string;
  meterReadingInitial: number;
  meterReadingFinal: number;
  steamGeneratedTons: number;
  steamPressureBar: number;
  steamTemperatureC: number;
  fuelConsumedTons: number;
  fuelType: string;
  meterPhotoUrl: string;
  steamPhotoUrl: string;
  supervisorName: string;
  foremanName: string;
  notes?: string;
  timestamp: string;
}

export interface DemoVoucher {
  id: string;
  voucherNumber: string;
  date: string;
  month: string;
  type: "Payment Voucher" | "Cash Voucher" | "Salary Voucher" | "Fuel Purchase Voucher" | "Journal Voucher";
  payee: string;
  amount: number;
  category: string;
  siteName: string;
  boilerId?: string;
  boilerModel?: string;
  paymentMode: "Bank Transfer" | "Petty Cash Float" | "Cheque";
  referenceDoc: string;
  description: string;
  status: "Paid" | "Approved" | "Pending";
  approvedBy: string;
  preparedBy: string;
  timestamp: string;
}

export interface DemoStaffSalary {
  id: string;
  month: string;
  workerId: string;
  workerName: string;
  workerCode: string;
  role: string;
  siteName: string;
  boilerModel: string;
  dailyWageAmount: number;
  shiftsWorked: number;
  baseAmount: number;
  overtimeBonus: number;
  deductions: number;
  netPayable: number;
  status: "Disbursed" | "Approved" | "Pending";
  voucherNumber?: string;
  disbursedDate?: string;
}

export interface DemoMonthEndReconciliation {
  id: string;
  code: string;
  month: string;
  date: string;
  siteName: string;
  boilerModel: string;
  fuelType: string;
  unit: string;
  openingStock: number;
  receivedStock: number;
  consumedStock: number;
  bookClosingStock: number;
  physicalDipStock: number;
  varianceQuantity: number;
  variancePercentage: number;
  varianceReason: string;
  supervisorName: string;
  foremanName: string;
  status: "Reconciled" | "Discrepancy Under Audit" | "Pending Sign-off";
  signedOffDate: string;
}


export interface DemoFuelDispatch {
  id: string;
  dispatchNo: string;
  vendorId: string;
  vendorName: string;
  fuelType: string;
  targetSite: string;
  boilerId: string;
  boilerModel: string;
  vehicleNo: string;
  driverName: string;
  driverPhone: string;
  dispatchedTons: number;
  receivedTons: number;
  varianceTons: number;
  variancePct: number;
  ratePerTon: number;
  totalCostPkr: number;
  dispatchDate: string;
  deliveryDate: string;
  status: "Delivered & Verified" | "In Transit" | "Shortfall Under Dispute" | "Dispatched";
  weighbridgeSlipPhotoUrl: string;
  moisturePct: number;
  gcvKcalPerKg: number;
  // Office verification lifecycle (mirrors the client's Excel workflow):
  // field entries start "pending" with no rate; the office sets the rate
  // and approves before anything can be delivered, stocked or posted.
  // Records created before this field existed count as "approved".
  verificationStatus?: "pending" | "approved" | "rejected";
  enteredBy?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  rejectionReason?: string;
}

export interface DemoLedgerAccount {
  code: string;
  name: string;
  type: "Asset" | "Liability" | "Equity" | "Revenue" | "Expense";
  category: "Current Assets" | "Fixed Assets" | "Current Liabilities" | "Equity" | "Operating Revenue" | "Direct Operating Cost" | "Operating Expense";
  balance: number;
  normalBalance: "Debit" | "Credit";
  description: string;
}

export interface DemoJournalEntry {
  id: string;
  entryNo: string;
  date: string;
  sourceDoc: string;
  sourceType: "Fuel Delivery" | "Payroll Disbursement" | "Steam Invoice" | "Maintenance PO" | "Petty Cash Float" | "General Voucher" | "Running Expense" | "Invoice Payment" | "Vendor Payment";
  narration: string;
  debitAccountCode: string;
  debitAccountName: string;
  debitAmount: number;
  creditAccountCode: string;
  creditAccountName: string;
  creditAmount: number;
  postedBy: string;
  approvedBy: string;
  status: "Posted & Balanced" | "Audited";
  timestamp: string;
  // Set on bank payments/receipts so the Bank & Cash statement can show
  // the cheque number and the party, like a real bank statement.
  chequeNo?: string;
  partyName?: string;
}

export interface DemoReportSnapshot {
  id: string;
  reportId: string;
  title: string;
  period: string;
  takenAt: string;
  takenBy: string;
  summary: string;
  kpis: Array<{ label: string; value: string }>;
  rows: Array<Record<string, string>>;
}

export interface DemoCashFloat {
  id: string;
  custodianName: string;
  siteName: string;
  accountCode: string; // linked ledger account (102x)
  issuedAmount: number;
  spentAmount: number;
  pendingAmount: number;
  status: "active" | "settling";
  lastSettlement: string;
}

export interface DemoOperationalSettings {
  currency: string;
  tolerancePct: number; // weighbridge shortfall tolerance, % (consumed by field deliveries)
  supervisorThreshold: number;
  autoApproveLimit: number;
}

// A payment the office made to a fuel vendor against their ledger
// balance. Posting: Dr 2010 Accounts Payable / Cr 1010 (cash) or the
// chosen bank account. Overpayment beyond the vendor's outstanding
// balance (approved loads − payments) is refused by the store.
export interface DemoVendorPayment {
  id: string;
  paymentNo: string;
  supplierId: string;
  supplierName: string;
  date: string;
  amount: number;
  method: "cash" | "bank";
  bankAccountCode?: string;
  chequeNo?: string;
  note?: string;
  recordedBy: string;
  timestamp: string;
}

// Per-client steam billing setup: the tariff and tax treatment agreed
// with each client. Picking the client on the invoice form pre-fills
// these; each invoice keeps its own copy so later edits here never
// rewrite old bills.
export interface DemoClientSetting {
  clientName: string;
  steamTariff: number; // Rs. per ton of steam
  taxPercent: number;
  taxBearer: "client" | "company"; // client = tax added on top; company = tariff already includes tax
}

export interface DemoUserAccount {
  id: string;
  name: string;
  email: string;
  role: "Super Admin" | "Plant Manager" | "Site Supervisor" | "Boiler Foreman" | "Accounts & Finance";
  assignedSite: string;
  assignedBoilerId?: string;
  assignedBoilerModel?: string;
  phone: string;
  avatar: string;
  status: "Active" | "Inactive";
}

export interface DemoRolePermissions {
  boilers: { view: boolean; manage: boolean };
  steam: { view: boolean; log: boolean; approve: boolean };
  inventory: { view: boolean; stockInOut: boolean; manageItems: boolean };
  procurement: { view: boolean; createPO: boolean; manageVendors: boolean };
  expenses: { view: boolean; logExpense: boolean; manageVouchers: boolean };
  salaries: { view: boolean; processPayroll: boolean };
  settings: { view: boolean; editSettings: boolean; manageUsers: boolean };
}

// ===== INITIAL DATA (ALL IN PKR / RS.) =====

import { INITIAL_BOILERS, INITIAL_STAFF, INITIAL_EXPENSES, INITIAL_WORK_ORDERS, INITIAL_PM_SCHEDULES, INITIAL_SUPPLIERS, INITIAL_PURCHASE_ORDERS, INITIAL_INVOICES, INITIAL_WATER_TESTS, INITIAL_INVENTORY, INITIAL_STOCK_CATEGORIES, INITIAL_STOCK_UNITS, INITIAL_STOCK_MOVEMENTS, INITIAL_STEAM_RECORDS, INITIAL_VOUCHERS, INITIAL_SALARIES, INITIAL_MONTH_END, INITIAL_USERS, INITIAL_ROLE_PERMISSIONS, INITIAL_FUEL_DISPATCHES, INITIAL_LEDGER_ACCOUNTS, INITIAL_JOURNAL_ENTRIES, INITIAL_REPORT_SNAPSHOTS, INITIAL_CASH_FLOATS, INITIAL_OPERATIONAL_SETTINGS, INITIAL_VENDOR_PAYMENTS, INITIAL_CLIENT_SETTINGS } from "./demo-store-seed";
export { INITIAL_BOILERS, INITIAL_STAFF, INITIAL_EXPENSES, INITIAL_WORK_ORDERS, INITIAL_PM_SCHEDULES, INITIAL_SUPPLIERS, INITIAL_PURCHASE_ORDERS, INITIAL_INVOICES, INITIAL_WATER_TESTS, INITIAL_INVENTORY, INITIAL_STOCK_CATEGORIES, INITIAL_STOCK_UNITS, INITIAL_STOCK_MOVEMENTS, INITIAL_STEAM_RECORDS, INITIAL_VOUCHERS, INITIAL_SALARIES, INITIAL_MONTH_END, INITIAL_USERS, INITIAL_ROLE_PERMISSIONS, INITIAL_FUEL_DISPATCHES, INITIAL_LEDGER_ACCOUNTS, INITIAL_JOURNAL_ENTRIES, INITIAL_REPORT_SNAPSHOTS, INITIAL_CASH_FLOATS, INITIAL_OPERATIONAL_SETTINGS, INITIAL_VENDOR_PAYMENTS, INITIAL_CLIENT_SETTINGS } from "./demo-store-seed";

export const STORAGE_KEYS = {
  BOILERS: "stoker_demo_boilers_pkr_v1",
  STAFF: "stoker_demo_staff_pkr_v1",
  EXPENSES: "stoker_demo_expenses_pkr_v1",
  WORK_ORDERS: "stoker_demo_work_orders_pkr_v1",
  PM_SCHEDULES: "stoker_demo_pm_schedules_pkr_v1",
  SUPPLIERS: "stoker_demo_suppliers_pkr_v1",
  PURCHASE_ORDERS: "stoker_demo_purchase_orders_pkr_v1",
  INVOICES: "stoker_demo_invoices_pkr_v1",
  WATER_TESTS: "stoker_demo_water_tests_pkr_v1",
  INVENTORY: "stoker_demo_inventory_pkr_v1",
  STOCK_CATEGORIES: "stoker_demo_stock_categories_pkr_v1",
  STOCK_UNITS: "stoker_demo_stock_units_pkr_v1",
  STOCK_MOVEMENTS: "stoker_demo_stock_movements_pkr_v1",
  STEAM_RECORDS: "stoker_demo_steam_records_pkr_v1",
  VOUCHERS: "stoker_demo_vouchers_pkr_v1",
  SALARIES: "stoker_demo_salaries_pkr_v1",
  MONTH_END: "stoker_demo_month_end_pkr_v1",
  USERS: "stoker_demo_users_pkr_v1",
  ACTIVE_USER_ID: "stoker_demo_active_user_id_pkr_v1",
  PERMISSIONS: "stoker_demo_permissions_pkr_v1",
  FUEL_DISPATCHES: "stoker_demo_fuel_dispatches_pkr_v2",
  JOURNAL_ENTRIES: "stoker_demo_journal_entries_pkr_v2",
  LEDGER_ACCOUNTS: "stoker_demo_ledger_accounts_pkr_v2",
  REPORT_SNAPSHOTS: "stoker_demo_report_snapshots_pkr_v1",
  CASH_FLOATS: "stoker_demo_cash_floats_pkr_v1",
  OPERATIONAL_SETTINGS: "stoker_demo_operational_settings_pkr_v1",
  VENDOR_PAYMENTS: "stoker_demo_vendor_payments_pkr_v1",
  CLIENT_SETTINGS: "stoker_demo_client_settings_pkr_v1",
};

// Set by the shared-sync engine (./demo-store-sync.ts) so resetStore()
// can also reset the server-shared state for everyone, not just here.
let sharedResetHandler: (() => void) | null = null;

export function __setSharedResetHandler(fn: (() => void) | null): void {
  sharedResetHandler = fn;
}

// Expense category → ledger expense account (shared by addExpense and
// updateExpense so an edit re-posts to the same account the create used).
const EXPENSE_ACCOUNT_BY_CATEGORY: Record<string, string> = {
  "Biomass Fuel": "5010",
  "Crew Allowance": "5020",
  "Water Treatment": "5030",
  "Spare Parts": "5040",
  "Lubricants & Oils": "5040",
  "General Running": "5040",
};

// Journal edit helpers: a posted entry stops being "effective" once a
// reversal entry exists for it (reversals carry sourceDoc
// "Reversal of <entryNo>"). Edit/delete flows must only ever reverse the
// EFFECTIVE entry — reversing an already-reversed entry would double-count.
function reversedEntryNos(entries: DemoJournalEntry[]): Set<string> {
  const out = new Set<string>();
  for (const je of entries) {
    if (je.sourceDoc.startsWith("Reversal of ")) out.add(je.sourceDoc.slice("Reversal of ".length));
  }
  return out;
}

function effectiveJournalEntries(
  entries: DemoJournalEntry[],
  pred: (je: DemoJournalEntry) => boolean
): DemoJournalEntry[] {
  const reversed = reversedEntryNos(entries);
  return entries.filter(
    (je) => pred(je) && !reversed.has(je.entryNo) && !je.sourceDoc.startsWith("Reversal of ")
  );
}

// Invoice money maths, shared by the store (create/edit recompute) and
// the invoicing form's live summary so they can never disagree.
// taxBearer "client": tax is added on top of the subtotal (the factory
// default). taxBearer "company": the tariff already includes tax — the
// client pays the subtotal, and taxAmount is the tax portion inside it.
export function computeInvoiceTotals(
  steamTonnage: number,
  tariffPerTon: number,
  fuelSurcharge: number,
  taxPercent: number,
  taxBearer: "client" | "company"
): { subtotal: number; taxAmount: number; totalAmount: number } {
  const subtotal = Number((steamTonnage * tariffPerTon + fuelSurcharge).toFixed(2));
  const pct = Number.isFinite(taxPercent) && taxPercent >= 0 ? taxPercent : 16;
  if (taxBearer === "company") {
    const taxAmount = Number((subtotal - subtotal / (1 + pct / 100)).toFixed(2));
    return { subtotal, taxAmount, totalAmount: subtotal };
  }
  const taxAmount = Number((subtotal * (pct / 100)).toFixed(2));
  return { subtotal, taxAmount, totalAmount: Number((subtotal + taxAmount).toFixed(2)) };
}

// Steam records store the full shift label ("Morning (06:00 - 14:00)");
// reports and filters use the short name.
export function steamShiftShort(shift: string): "Morning" | "Evening" | "Night" {
  if (shift.startsWith("Evening")) return "Evening";
  if (shift.startsWith("Night")) return "Night";
  return "Morning";
}

// A dispatch's verification state. Records created before the field
// existed (all seed + older live data) count as approved — the office
// workflow only gates NEW field entries.
export function dispatchVerification(d: DemoFuelDispatch): "pending" | "approved" | "rejected" {
  return d.verificationStatus ?? "approved";
}

export const DemoStore = {
  // ===== Boilers =====
  getBoilers(): DemoBoiler[] {
    if (typeof window === "undefined") return INITIAL_BOILERS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.BOILERS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.BOILERS, JSON.stringify(INITIAL_BOILERS));
        return INITIAL_BOILERS;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_BOILERS;
    }
  },

  getBoilerById(id: string): DemoBoiler | undefined {
    return this.getBoilers().find((b) => b.id === id);
  },

  updateBoilerStatus(id: string, status: DemoBoiler["status"]): void {
    if (typeof window === "undefined") return;
    const boilers = this.getBoilers();
    const updated = boilers.map((b) => {
      if (b.id === id) {
        let statusLabel = "Operational";
        if (status === "maintenance") statusLabel = "In Maintenance";
        if (status === "standby") statusLabel = "Standby";
        if (status === "issue") statusLabel = "Issue Detected";
        return { ...b, status, statusLabel, lastUpdateMins: 0 };
      }
      return b;
    });
    localStorage.setItem(STORAGE_KEYS.BOILERS, JSON.stringify(updated));
    this.notify();
  },

  // ===== Staff =====
  addBoiler(boiler: Omit<DemoBoiler, "id" | "code" | "assignedWorkerIds" | "dailyRunningCost" | "lastUpdateMins" | "statusLabel">): DemoBoiler {
    const current = this.getBoilers();
    const statusLabel =
      boiler.status === "operational" ? "Operational" : boiler.status === "maintenance" ? "Maintenance" : boiler.status === "standby" ? "Standby" : "Issue Detected";
    const newBoiler: DemoBoiler = {
      ...boiler,
      id: `blr-${Date.now()}`,
      code: `BLR-${(1000 + Math.floor(Math.random() * 9000)).toString()}-NEW`,
      statusLabel,
      dailyRunningCost: 0,
      lastUpdateMins: 0,
      assignedWorkerIds: [],
    };
    const updated = [newBoiler, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.BOILERS, JSON.stringify(updated));
      this.notify();
    }
    return newBoiler;
  },

  deleteBoiler(id: string): void {
    if (typeof window === "undefined") return;
    const updated = this.getBoilers().filter((b) => b.id !== id);
    localStorage.setItem(STORAGE_KEYS.BOILERS, JSON.stringify(updated));
    this.notify();
  },

  // Edit a boiler's registry details. Editing the site fields of a site's
  // only boiler effectively renames/moves that site everywhere sites are
  // derived (Sites page, dropdowns, dashboard). Code stays immutable.
  updateBoiler(
    id: string,
    updates: Partial<Omit<DemoBoiler, "id" | "code" | "statusLabel">>
  ): DemoBoiler | null {
    if (typeof window === "undefined") return null;
    const current = this.getBoilers();
    const target = current.find((b) => b.id === id);
    if (!target) return null;
    if (updates.model !== undefined && !updates.model.trim()) return null;
    if (updates.siteName !== undefined && !updates.siteName.trim()) return null;
    if (updates.clientName !== undefined && !updates.clientName.trim()) return null;
    const next: DemoBoiler = { ...target, ...updates };
    if (updates.status) {
      next.statusLabel =
        updates.status === "operational"
          ? "Operational"
          : updates.status === "maintenance"
            ? "In Maintenance"
            : updates.status === "standby"
              ? "Standby"
              : "Issue Detected";
    }
    localStorage.setItem(
      STORAGE_KEYS.BOILERS,
      JSON.stringify(current.map((b) => (b.id === id ? next : b)))
    );
    this.notify();
    return next;
  },

  // ===== Site directory =====
  // The single source of truth for every site dropdown/picker in the app:
  // distinct sites derived LIVE from the boiler fleet, so a site created via
  // Add Site / Register Boiler appears in all dropdowns with no code change.
  // `extraSiteNames` merges in site names that exist only in a page's own
  // records (e.g. a user account assigned to Head Office, or a month-end row
  // for a site whose boiler was removed) so old entries never vanish from a
  // filter or picker.
  getSiteOptions(extraSiteNames: string[] = []): DemoSiteOption[] {
    const byName = new Map<string, DemoSiteOption>();
    for (const b of this.getBoilers()) {
      if (!byName.has(b.siteName)) {
        byName.set(b.siteName, {
          siteName: b.siteName,
          clientName: b.clientName,
          siteLocation: b.siteLocation,
        });
      }
    }
    for (const raw of extraSiteNames) {
      const name = (raw ?? "").trim();
      if (name && !byName.has(name)) {
        byName.set(name, { siteName: name, clientName: "", siteLocation: "" });
      }
    }
    return Array.from(byName.values());
  },

  // Fuel types offered by the Add Site / Register Boiler forms: every fuel
  // type the live fleet actually burns, plus the generic biomass options.
  getFuelTypeOptions(): string[] {
    const base = [
      "Biomass Briquettes (Cotton Stalk)",
      "Rice Husk",
      "Wood Pellets",
      "Bagasse",
      "Mixed Biomass",
    ];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const f of [...this.getBoilers().map((b) => b.fuelType), ...base]) {
      if (f && !seen.has(f)) {
        seen.add(f);
        out.push(f);
      }
    }
    return out;
  },

  getStaff(): DemoWorker[] {
    if (typeof window === "undefined") return INITIAL_STAFF;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.STAFF);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.STAFF, JSON.stringify(INITIAL_STAFF));
        return INITIAL_STAFF;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_STAFF;
    }
  },

  getStaffForBoiler(boilerId: string): DemoWorker[] {
    return this.getStaff().filter((s) => s.assignedBoilerId === boilerId);
  },

  addStaff(worker: Omit<DemoWorker, "id" | "code">): DemoWorker {
    const current = this.getStaff();
    const nextCode = `EMP-${(current.length + 101).toString()}`;
    const newWorker: DemoWorker = {
      ...worker,
      id: `emp-${Date.now()}`,
      code: nextCode,
    };
    const updated = [newWorker, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.STAFF, JSON.stringify(updated));
      // New staff must appear in payroll: create their salary row (zero shifts
      // until the office records attendance — visible, never silently missing).
      const salaries = this.getStaffSalaries();
      if (!salaries.some((s) => s.workerId === newWorker.id)) {
        const boiler = this.getBoilerById(worker.assignedBoilerId);
        const wageDigits = parseInt(String(worker.dailyWage).replace(/[^0-9]/g, ""), 10);
        const newSalary: DemoStaffSalary = {
          id: `sal-${Date.now()}`,
          month: salaries[0]?.month || "October 2026",
          workerId: newWorker.id,
          workerName: newWorker.name,
          workerCode: newWorker.code,
          role: newWorker.role,
          siteName: newWorker.assignedSite,
          boilerModel: boiler?.model || "",
          dailyWageAmount: Number.isFinite(wageDigits) ? wageDigits : 0,
          shiftsWorked: 0,
          baseAmount: 0,
          overtimeBonus: 0,
          deductions: 0,
          netPayable: 0,
          status: "Pending",
        };
        localStorage.setItem(STORAGE_KEYS.SALARIES, JSON.stringify([newSalary, ...salaries]));
      }
      const boilers = this.getBoilers();
      const updatedBoilers = boilers.map((b) => {
        if (b.id === worker.assignedBoilerId) {
          return {
            ...b,
            assignedWorkerIds: Array.from(new Set([...b.assignedWorkerIds, newWorker.id])),
          };
        }
        return b;
      });
      localStorage.setItem(STORAGE_KEYS.BOILERS, JSON.stringify(updatedBoilers));
      this.notify();
    }
    return newWorker;
  },

  updateStaff(id: string, updates: Partial<DemoWorker>): void {
    if (typeof window === "undefined") return;
    const staff = this.getStaff();
    const before = staff.find((s) => s.id === id);
    const updated = staff.map((s) => (s.id === id ? { ...s, ...updates } : s));
    localStorage.setItem(STORAGE_KEYS.STAFF, JSON.stringify(updated));
    // Keep boiler.assignedWorkerIds in step with staff.assignedBoilerId —
    // the two assignment records must never diverge on a reassignment.
    if (before && updates.assignedBoilerId && updates.assignedBoilerId !== before.assignedBoilerId) {
      const boilers = this.getBoilers().map((b) => {
        let ids = b.assignedWorkerIds.filter((wid) => wid !== id);
        if (b.id === updates.assignedBoilerId) ids = Array.from(new Set([...ids, id]));
        return { ...b, assignedWorkerIds: ids };
      });
      localStorage.setItem(STORAGE_KEYS.BOILERS, JSON.stringify(boilers));
    }
    this.notify();
  },

  deleteStaff(id: string): void {
    if (typeof window === "undefined") return;
    const staff = this.getStaff().filter((s) => s.id !== id);
    localStorage.setItem(STORAGE_KEYS.STAFF, JSON.stringify(staff));
    const boilers = this.getBoilers().map((b) => ({
      ...b,
      assignedWorkerIds: b.assignedWorkerIds.filter((wid) => wid !== id),
    }));
    localStorage.setItem(STORAGE_KEYS.BOILERS, JSON.stringify(boilers));
    this.notify();
  },

  // ===== Expenses =====
  getExpenses(): DemoExpense[] {
    if (typeof window === "undefined") return INITIAL_EXPENSES;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.EXPENSES);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(INITIAL_EXPENSES));
        return INITIAL_EXPENSES;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_EXPENSES;
    }
  },

  getExpensesForBoiler(boilerId: string): DemoExpense[] {
    return this.getExpenses().filter((e) => e.boilerId === boilerId);
  },

  addExpense(expense: Omit<DemoExpense, "id" | "date" | "timestamp">): DemoExpense {
    const current = this.getExpenses();
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const newExpense: DemoExpense = {
      ...expense,
      id: `exp-${Date.now()}`,
      date: `Today, ${timeStr}`,
      timestamp: now.toISOString(),
    };
    // Root-cause validation: a zero/negative/NaN expense is never persisted
    // (previously every caller could create Rs. 0 or negative records).
    if (!Number.isFinite(expense.amount) || expense.amount <= 0) {
      return newExpense;
    }
    const updated = [newExpense, ...current];

    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(updated));
      const boilers = this.getBoilers();
      const updatedBoilers = boilers.map((b) => {
        if (b.id === expense.boilerId) {
          return {
            ...b,
            dailyRunningCost: Number((b.dailyRunningCost + expense.amount).toFixed(2)),
            lastUpdateMins: 0,
          };
        }
        return b;
      });
      localStorage.setItem(STORAGE_KEYS.BOILERS, JSON.stringify(updatedBoilers));
      this.notify();
      // End-to-end: a running expense also posts to the general journal
      // (Dr category expense account / Cr operating bank), so Ledgers and
      // the Trial Balance move with the Expenses page. An expense recorded
      // against a petty-cash float credits the FLOAT's own ledger account
      // instead of 1010, and the float's spent total rises with it.
      const debitCode = EXPENSE_ACCOUNT_BY_CATEGORY[expense.category] || "5040";
      const float = expense.floatId ? this.getCashFloats().find((f) => f.id === expense.floatId) : undefined;
      const creditCode = float?.accountCode || "1010";
      const accounts = this.getLedgerAccounts();
      const accName = (code: string) => accounts.find((a) => a.code === code)?.name ?? code;
      this.addJournalEntry({
        date: now.toISOString().slice(0, 10),
        sourceDoc: `Expense ${newExpense.id}`,
        sourceType: "Running Expense",
        narration: `${expense.category} — ${expense.description} (${expense.boilerModel}, ${expense.siteName})`,
        debitAccountCode: debitCode,
        debitAccountName: accName(debitCode),
        debitAmount: expense.amount,
        creditAccountCode: creditCode,
        creditAccountName: accName(creditCode),
        creditAmount: expense.amount,
        postedBy: expense.loggedBy || "Operations Staff",
        approvedBy: "System (auto-posted)",
      });
      if (float) {
        const floats = this.getCashFloats().map((f) =>
          f.id === float.id ? { ...f, spentAmount: Number(((f.spentAmount || 0) + expense.amount).toFixed(2)) } : f
        );
        localStorage.setItem(STORAGE_KEYS.CASH_FLOATS, JSON.stringify(floats));
        this.notify();
      }
    }
    return newExpense;
  },


  deleteExpense(id: string): void {
    if (typeof window === "undefined") return;
    const target = this.getExpenses().find((e) => e.id === id);
    const updated = this.getExpenses().filter((e) => e.id !== id);
    localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(updated));
    if (target) {
      const boilers = this.getBoilers().map((b) =>
        b.id === target.boilerId
          ? { ...b, dailyRunningCost: Number(Math.max(0, b.dailyRunningCost - target.amount).toFixed(2)) }
          : b
      );
      localStorage.setItem(STORAGE_KEYS.BOILERS, JSON.stringify(boilers));
      if (target.floatId) {
        const floats = this.getCashFloats().map((f) =>
          f.id === target.floatId
            ? { ...f, spentAmount: Number(Math.max(0, (f.spentAmount || 0) - target.amount).toFixed(2)) }
            : f
        );
        localStorage.setItem(STORAGE_KEYS.CASH_FLOATS, JSON.stringify(floats));
      }
      // Reverse the auto-posted journal entry, if this expense created one
      // (seed expenses predate auto-posting and have none — leave them be).
      // Only the EFFECTIVE entry is reversed: after an edit there is also an
      // older, already-reversed posting for the same expense.
      const posted = effectiveJournalEntries(
        this.getJournalEntries(),
        (je) => je.sourceDoc === `Expense ${target.id}` && je.sourceType === "Running Expense"
      )[0];
      if (posted) {
        this.addJournalEntry({
          date: new Date().toISOString().slice(0, 10),
          sourceDoc: `Reversal of ${posted.entryNo}`,
          sourceType: "Running Expense",
          narration: `Reversal — expense deleted: ${target.description} (${target.boilerModel})`,
          debitAccountCode: posted.creditAccountCode,
          debitAccountName: posted.creditAccountName,
          debitAmount: posted.creditAmount,
          creditAccountCode: posted.debitAccountCode,
          creditAccountName: posted.debitAccountName,
          creditAmount: posted.debitAmount,
          postedBy: "System (auto-reversal)",
          approvedBy: "System (auto-posted)",
        });
      }
    }
    this.notify();
  },

  // Edit an expense end-to-end: the record, the boiler's daily running cost
  // (delta, across boilers if reassigned) and — when amount/category/boiler
  // changed and the expense had auto-posted — a journal reversal of the old
  // posting plus a fresh posting of the new values, so the trial balance
  // stays exact. Returns null (nothing written) on invalid input.
  updateExpense(
    id: string,
    updates: Partial<Omit<DemoExpense, "id" | "date" | "timestamp">>
  ): DemoExpense | null {
    if (typeof window === "undefined") return null;
    const target = this.getExpenses().find((e) => e.id === id);
    if (!target) return null;
    if (updates.amount !== undefined && (!Number.isFinite(updates.amount) || updates.amount <= 0)) return null;
    if (updates.description !== undefined && !updates.description.trim()) return null;

    const next: DemoExpense = { ...target, ...updates };
    localStorage.setItem(
      STORAGE_KEYS.EXPENSES,
      JSON.stringify(this.getExpenses().map((e) => (e.id === id ? next : e)))
    );

    if (next.boilerId !== target.boilerId || next.amount !== target.amount) {
      const boilers = this.getBoilers().map((b) => {
        let cost = b.dailyRunningCost;
        if (b.id === target.boilerId) cost -= target.amount;
        if (b.id === next.boilerId) cost += next.amount;
        return cost !== b.dailyRunningCost
          ? { ...b, dailyRunningCost: Number(Math.max(0, cost).toFixed(2)), lastUpdateMins: 0 }
          : b;
      });
      localStorage.setItem(STORAGE_KEYS.BOILERS, JSON.stringify(boilers));
    }
    this.notify();

    const moneyChanged =
      next.amount !== target.amount || next.category !== target.category || next.boilerId !== target.boilerId || next.floatId !== target.floatId;
    // Float spent totals follow the expense when it moves floats or amounts.
    if (next.floatId !== target.floatId || next.amount !== target.amount) {
      const floats = this.getCashFloats().map((f) => {
        let spent = f.spentAmount || 0;
        if (f.id === target.floatId) spent -= target.amount;
        if (f.id === next.floatId) spent += next.amount;
        return spent !== (f.spentAmount || 0)
          ? { ...f, spentAmount: Number(Math.max(0, spent).toFixed(2)) }
          : f;
      });
      localStorage.setItem(STORAGE_KEYS.CASH_FLOATS, JSON.stringify(floats));
    }
    if (moneyChanged) {
      const posted = effectiveJournalEntries(
        this.getJournalEntries(),
        (je) => je.sourceDoc === `Expense ${target.id}` && je.sourceType === "Running Expense"
      )[0];
      if (posted) {
        const today = new Date().toISOString().slice(0, 10);
        this.addJournalEntry({
          date: today,
          sourceDoc: `Reversal of ${posted.entryNo}`,
          sourceType: "Running Expense",
          narration: `Reversal — expense edited: ${target.description} (${target.boilerModel})`,
          debitAccountCode: posted.creditAccountCode,
          debitAccountName: posted.creditAccountName,
          debitAmount: posted.creditAmount,
          creditAccountCode: posted.debitAccountCode,
          creditAccountName: posted.debitAccountName,
          creditAmount: posted.debitAmount,
          postedBy: "System (auto-reversal)",
          approvedBy: "System (auto-posted)",
        });
        const debitCode = EXPENSE_ACCOUNT_BY_CATEGORY[next.category] || "5040";
        const nextFloat = next.floatId ? this.getCashFloats().find((f) => f.id === next.floatId) : undefined;
        const nextCreditCode = nextFloat?.accountCode || "1010";
        const accounts = this.getLedgerAccounts();
        const accName = (code: string) => accounts.find((a) => a.code === code)?.name ?? code;
        this.addJournalEntry({
          date: today,
          sourceDoc: `Expense ${next.id}`,
          sourceType: "Running Expense",
          narration: `${next.category} — ${next.description} (${next.boilerModel}, ${next.siteName})`,
          debitAccountCode: debitCode,
          debitAccountName: accName(debitCode),
          debitAmount: next.amount,
          creditAccountCode: nextCreditCode,
          creditAccountName: accName(nextCreditCode),
          creditAmount: next.amount,
          postedBy: next.loggedBy || "Operations Staff",
          approvedBy: "System (auto-posted)",
        });
      }
    }
    return next;
  },

  // ===== Plant Maintenance (CMMS) =====
  getWorkOrders(): DemoWorkOrder[] {
    if (typeof window === "undefined") return INITIAL_WORK_ORDERS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.WORK_ORDERS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.WORK_ORDERS, JSON.stringify(INITIAL_WORK_ORDERS));
        return INITIAL_WORK_ORDERS;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_WORK_ORDERS;
    }
  },

  addWorkOrder(wo: Omit<DemoWorkOrder, "id" | "code">): DemoWorkOrder {
    const current = this.getWorkOrders();
    const nextCode = `WO-2026-${(current.length + 42).toString().padStart(3, "0")}`;
    const newWo: DemoWorkOrder = {
      ...wo,
      id: `wo-${Date.now()}`,
      code: nextCode,
    };
    const updated = [newWo, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.WORK_ORDERS, JSON.stringify(updated));
      this.notify();
    }
    return newWo;
  },

  updateWorkOrderStatus(id: string, status: DemoWorkOrder["status"]): void {
    if (typeof window === "undefined") return;
    const list = this.getWorkOrders();
    const updated = list.map((item) =>
      item.id === id
        ? {
            ...item,
            status,
            completedDate: status === "Completed" ? new Date().toISOString().slice(0, 10) : item.completedDate,
          }
        : item
    );
    localStorage.setItem(STORAGE_KEYS.WORK_ORDERS, JSON.stringify(updated));
    this.notify();
  },

  getPMSchedules(): DemoPMSchedule[] {
    if (typeof window === "undefined") return INITIAL_PM_SCHEDULES;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PM_SCHEDULES);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.PM_SCHEDULES, JSON.stringify(INITIAL_PM_SCHEDULES));
        return INITIAL_PM_SCHEDULES;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_PM_SCHEDULES;
    }
  },

  addPMSchedule(pm: Omit<DemoPMSchedule, "id" | "code">): DemoPMSchedule {
    const current = this.getPMSchedules();
    const nextCode = `PMS-${(current.length + 5).toString().padStart(3, "0")}`;
    const newPm: DemoPMSchedule = {
      ...pm,
      id: `pm-${Date.now()}`,
      code: nextCode,
    };
    const updated = [newPm, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.PM_SCHEDULES, JSON.stringify(updated));
      this.notify();
    }
    return newPm;
  },


  deleteWorkOrder(id: string): void {
    if (typeof window === "undefined") return;
    const updated = this.getWorkOrders().filter((r) => r.id !== id);
    localStorage.setItem(STORAGE_KEYS.WORK_ORDERS, JSON.stringify(updated));
    this.notify();
  },
  deletePMSchedule(id: string): void {
    if (typeof window === "undefined") return;
    const updated = this.getPMSchedules().filter((r) => r.id !== id);
    localStorage.setItem(STORAGE_KEYS.PM_SCHEDULES, JSON.stringify(updated));
    this.notify();
  },

  updateWorkOrder(
    id: string,
    updates: Partial<Omit<DemoWorkOrder, "id" | "code">>
  ): DemoWorkOrder | null {
    if (typeof window === "undefined") return null;
    const target = this.getWorkOrders().find((w) => w.id === id);
    if (!target) return null;
    if (updates.title !== undefined && !updates.title.trim()) return null;
    if (updates.estimatedCost !== undefined && (!Number.isFinite(updates.estimatedCost) || updates.estimatedCost < 0)) return null;
    if (updates.downtimeHours !== undefined && (!Number.isFinite(updates.downtimeHours) || updates.downtimeHours < 0)) return null;
    const next: DemoWorkOrder = { ...target, ...updates };
    // Keep the completion date honest when the status moves.
    if (updates.status === "Completed" && !next.completedDate) {
      next.completedDate = new Date().toISOString().slice(0, 10);
    }
    if (updates.status && updates.status !== "Completed") next.completedDate = undefined;
    localStorage.setItem(
      STORAGE_KEYS.WORK_ORDERS,
      JSON.stringify(this.getWorkOrders().map((w) => (w.id === id ? next : w)))
    );
    this.notify();
    return next;
  },

  updatePMSchedule(
    id: string,
    updates: Partial<Omit<DemoPMSchedule, "id" | "code">>
  ): DemoPMSchedule | null {
    if (typeof window === "undefined") return null;
    const target = this.getPMSchedules().find((p) => p.id === id);
    if (!target) return null;
    if (updates.taskName !== undefined && !updates.taskName.trim()) return null;
    if (updates.frequencyDays !== undefined && (!Number.isFinite(updates.frequencyDays) || updates.frequencyDays <= 0)) return null;
    const next: DemoPMSchedule = { ...target, ...updates };
    localStorage.setItem(
      STORAGE_KEYS.PM_SCHEDULES,
      JSON.stringify(this.getPMSchedules().map((p) => (p.id === id ? next : p)))
    );
    this.notify();
    return next;
  },

  // ===== Suppliers & Vendors =====
  getSuppliers(): DemoSupplier[] {
    if (typeof window === "undefined") return INITIAL_SUPPLIERS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SUPPLIERS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(INITIAL_SUPPLIERS));
        return INITIAL_SUPPLIERS;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_SUPPLIERS;
    }
  },

  addSupplier(supplier: Omit<DemoSupplier, "id" | "code">): DemoSupplier {
    const current = this.getSuppliers();
    const nextCode = `VEN-${(current.length + 5).toString().padStart(3, "0")}`;
    const newSup: DemoSupplier = {
      ...supplier,
      id: `sup-${Date.now()}`,
      code: nextCode,
    };
    const updated = [newSup, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(updated));
      this.notify();
    }
    return newSup;
  },

  updateSupplier(id: string, updates: Partial<DemoSupplier>): void {
    if (typeof window === "undefined") return;
    const current = this.getSuppliers();
    const updated = current.map((s) => (s.id === id ? { ...s, ...updates } : s));
    localStorage.setItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(updated));
    this.notify();
  },

  deleteSupplier(id: string): void {
    if (typeof window === "undefined") return;
    const current = this.getSuppliers().filter((s) => s.id !== id);
    localStorage.setItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(current));
    this.notify();
  },

  // ===== Purchase Orders =====
  getPurchaseOrders(): DemoPurchaseOrder[] {
    if (typeof window === "undefined") return INITIAL_PURCHASE_ORDERS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PURCHASE_ORDERS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.PURCHASE_ORDERS, JSON.stringify(INITIAL_PURCHASE_ORDERS));
        return INITIAL_PURCHASE_ORDERS;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_PURCHASE_ORDERS;
    }
  },

  addPurchaseOrder(po: Omit<DemoPurchaseOrder, "id" | "poNumber">): DemoPurchaseOrder {
    const current = this.getPurchaseOrders();
    const nextPoNum = `PO-2026-${(current.length + 111).toString()}`;
    const newPo: DemoPurchaseOrder = {
      ...po,
      id: `po-${Date.now()}`,
      poNumber: nextPoNum,
    };
    const updated = [newPo, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.PURCHASE_ORDERS, JSON.stringify(updated));
      this.notify();
    }
    return newPo;
  },

  updatePOStatus(id: string, status: DemoPurchaseOrder["status"]): void {
    if (typeof window === "undefined") return;
    const list = this.getPurchaseOrders();
    const updated = list.map((item) => (item.id === id ? { ...item, status } : item));
    localStorage.setItem(STORAGE_KEYS.PURCHASE_ORDERS, JSON.stringify(updated));
    this.notify();
  },

  // Edit a PO: line totals and the PO total are always recomputed from
  // qty × unit price, so an edit can never leave the total out of step.
  updatePurchaseOrder(
    id: string,
    updates: Partial<Omit<DemoPurchaseOrder, "id" | "poNumber">>
  ): DemoPurchaseOrder | null {
    if (typeof window === "undefined") return null;
    const target = this.getPurchaseOrders().find((p) => p.id === id);
    if (!target) return null;
    const next: DemoPurchaseOrder = { ...target, ...updates };
    if (updates.items) {
      next.items = updates.items.map((it) => ({
        ...it,
        total: Number((it.qty * it.unitPrice).toFixed(2)),
      }));
      next.totalAmount = Number(next.items.reduce((s, it) => s + it.total, 0).toFixed(2));
    }
    if (!Number.isFinite(next.totalAmount) || next.totalAmount < 0) return null;
    localStorage.setItem(
      STORAGE_KEYS.PURCHASE_ORDERS,
      JSON.stringify(this.getPurchaseOrders().map((p) => (p.id === id ? next : p)))
    );
    this.notify();
    return next;
  },


  deletePurchaseOrder(id: string): void {
    if (typeof window === "undefined") return;
    const updated = this.getPurchaseOrders().filter((r) => r.id !== id);
    localStorage.setItem(STORAGE_KEYS.PURCHASE_ORDERS, JSON.stringify(updated));
    this.notify();
  },

  // ===== Invoices =====
  getInvoices(): DemoSteamInvoice[] {
    if (typeof window === "undefined") return INITIAL_INVOICES;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.INVOICES);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(INITIAL_INVOICES));
        return INITIAL_INVOICES;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_INVOICES;
    }
  },

  // Ensures the Accounts Receivable ledger account (1040) exists — older
  // shared datasets predate it. Returns the account list including it.
  ensureReceivableAccount(): DemoLedgerAccount[] {
    const accounts = this.getLedgerAccounts();
    if (accounts.some((a) => a.code === "1040")) return accounts;
    const ar: DemoLedgerAccount = {
      code: "1040",
      name: "Accounts Receivable - Steam Clients",
      type: "Asset",
      category: "Current Assets",
      balance: 0,
      normalBalance: "Debit",
      description: "Unpaid steam invoices owed by industrial clients",
    };
    const updated = [...accounts, ar];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.LEDGER_ACCOUNTS, JSON.stringify(updated));
    }
    return updated;
  },

  addInvoice(inv: Omit<DemoSteamInvoice, "id" | "invoiceNumber">): DemoSteamInvoice {
    const current = this.getInvoices();
    const nextInv = `INV-STM-2026-${(current.length + 95).toString().padStart(3, "0")}`;
    const newInv: DemoSteamInvoice = {
      ...inv,
      id: `inv-${Date.now()}`,
      invoiceNumber: nextInv,
    };
    const updated = [newInv, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(updated));
      this.notify();
      // End-to-end: billing posts Dr Accounts Receivable / Cr Steam Revenue.
      if (Number.isFinite(newInv.totalAmount) && newInv.totalAmount > 0) {
        const accounts = this.ensureReceivableAccount();
        const accName = (code: string) => accounts.find((a) => a.code === code)?.name ?? code;
        this.addJournalEntry({
          date: new Date().toISOString().slice(0, 10),
          sourceDoc: newInv.invoiceNumber,
          sourceType: "Steam Invoice",
          narration: `Steam invoice ${newInv.invoiceNumber} billed to ${newInv.clientName} (${newInv.steamTonnage} t @ Rs. ${newInv.tariffPerTon}/t)`,
          debitAccountCode: "1040",
          debitAccountName: accName("1040"),
          debitAmount: newInv.totalAmount,
          creditAccountCode: "4010",
          creditAccountName: accName("4010"),
          creditAmount: newInv.totalAmount,
          postedBy: "System (auto-posted)",
          approvedBy: "System (auto-posted)",
        });
      }
    }
    return newInv;
  },

  // Record a client's payment against an invoice. The office chooses
  // Cash (posts to 1010) or a bank account (cheque number required), and
  // the journal entry carries the cheque + party so the Bank & Cash
  // statement reads like a real bank statement. Refuses double payment.
  recordInvoicePayment(
    id: string,
    payment: { method: "Cash" | "Bank"; accountCode?: string; chequeNo?: string }
  ): DemoSteamInvoice | null {
    if (typeof window === "undefined") return null;
    const list = this.getInvoices();
    const target = list.find((item) => item.id === id);
    if (!target || target.status === "Paid") return null;
    const method: "Cash" | "Bank" = payment.method === "Bank" ? "Bank" : "Cash";
    const chequeNo = (payment.chequeNo || "").trim();
    if (method === "Bank" && !chequeNo) return null;
    const accountCode = method === "Cash" ? "1010" : payment.accountCode || "1030";
    const paidDate = new Date().toISOString().slice(0, 10);
    const updated = list.map((item) =>
      item.id === id
        ? {
            ...item,
            status: "Paid" as const,
            paidDate,
            paymentMethod: method,
            paymentAccountCode: accountCode,
            paymentChequeNo: method === "Bank" ? chequeNo : undefined,
          }
        : item
    );
    localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(updated));
    this.notify();
    // End-to-end: collecting payment posts Dr Cash/Bank / Cr Receivable.
    if (target.totalAmount > 0) {
      const accounts = this.ensureReceivableAccount();
      const accName = (code: string) => accounts.find((a) => a.code === code)?.name ?? code;
      this.addJournalEntry({
        date: paidDate,
        sourceDoc: target.invoiceNumber,
        sourceType: "Invoice Payment",
        narration:
          method === "Bank"
            ? `Payment received for ${target.invoiceNumber} from ${target.clientName} by cheque ${chequeNo}`
            : `Cash payment received for ${target.invoiceNumber} from ${target.clientName}`,
        debitAccountCode: accountCode,
        debitAccountName: accName(accountCode),
        debitAmount: target.totalAmount,
        creditAccountCode: "1040",
        creditAccountName: accName("1040"),
        creditAmount: target.totalAmount,
        postedBy: "System (auto-posted)",
        approvedBy: "System (auto-posted)",
        chequeNo: method === "Bank" ? chequeNo : undefined,
        partyName: target.clientName,
      });
    }
    return updated.find((item) => item.id === id) ?? null;
  },

  // Kept for existing callers: a plain cash receipt.
  markInvoicePaid(id: string): void {
    this.recordInvoicePayment(id, { method: "Cash" });
  },


  // Edit an invoice end-to-end. Money is recomputed with the same formula
  // as create (subtotal = tonnage × tariff + surcharge; tax 16%). When the
  // total changes, the auto-posted billing entry (Dr Receivable / Cr Steam
  // Revenue) is reversed and re-posted at the new amount. A PAID invoice's
  // money is LOCKED (returns null): its payment entry was posted against
  // the old total, so changing it would desync Receivable — correct it via
  // delete + re-issue instead. Status/paidDate are not editable here;
  // payment goes through markInvoicePaid so its journal entry posts.
  updateInvoice(
    id: string,
    updates: Partial<Omit<DemoSteamInvoice, "id" | "invoiceNumber" | "status" | "paidDate">>
  ): DemoSteamInvoice | null {
    if (typeof window === "undefined") return null;
    const target = this.getInvoices().find((r) => r.id === id);
    if (!target) return null;
    const next: DemoSteamInvoice = { ...target, ...updates };
    if (
      updates.steamTonnage !== undefined ||
      updates.tariffPerTon !== undefined ||
      updates.fuelSurcharge !== undefined ||
      updates.taxPercent !== undefined ||
      updates.taxBearer !== undefined
    ) {
      const totals = computeInvoiceTotals(
        next.steamTonnage,
        next.tariffPerTon,
        next.fuelSurcharge,
        next.taxPercent ?? 16,
        next.taxBearer ?? "client"
      );
      next.subtotal = totals.subtotal;
      next.taxAmount = totals.taxAmount;
      next.totalAmount = totals.totalAmount;
    }
    if (next.clientName !== undefined && !next.clientName.trim()) return null;
    if (!Number.isFinite(next.totalAmount) || next.totalAmount <= 0) return null;

    const moneyChanged = next.totalAmount !== target.totalAmount;
    if (moneyChanged && target.status === "Paid") return null;

    localStorage.setItem(
      STORAGE_KEYS.INVOICES,
      JSON.stringify(this.getInvoices().map((r) => (r.id === id ? next : r)))
    );
    this.notify();

    if (moneyChanged) {
      const posted = effectiveJournalEntries(
        this.getJournalEntries(),
        (je) => je.sourceDoc === target.invoiceNumber && je.sourceType === "Steam Invoice"
      )[0];
      if (posted) {
        const today = new Date().toISOString().slice(0, 10);
        this.addJournalEntry({
          date: today,
          sourceDoc: `Reversal of ${posted.entryNo}`,
          sourceType: "Steam Invoice",
          narration: `Reversal — invoice edited: ${target.invoiceNumber} (${target.clientName})`,
          debitAccountCode: posted.creditAccountCode,
          debitAccountName: posted.creditAccountName,
          debitAmount: posted.creditAmount,
          creditAccountCode: posted.debitAccountCode,
          creditAccountName: posted.debitAccountName,
          creditAmount: posted.debitAmount,
          postedBy: "System (auto-reversal)",
          approvedBy: "System (auto-posted)",
        });
        const accounts = this.ensureReceivableAccount();
        const accName = (code: string) => accounts.find((a) => a.code === code)?.name ?? code;
        this.addJournalEntry({
          date: today,
          sourceDoc: next.invoiceNumber,
          sourceType: "Steam Invoice",
          narration: `Steam invoice ${next.invoiceNumber} billed to ${next.clientName} (${next.steamTonnage} t @ Rs. ${next.tariffPerTon}/t)`,
          debitAccountCode: "1040",
          debitAccountName: accName("1040"),
          debitAmount: next.totalAmount,
          creditAccountCode: "4010",
          creditAccountName: accName("4010"),
          creditAmount: next.totalAmount,
          postedBy: "System (auto-posted)",
          approvedBy: "System (auto-posted)",
        });
      }
    }
    return next;
  },

  deleteInvoice(id: string): void {
    if (typeof window === "undefined") return;
    const target = this.getInvoices().find((r) => r.id === id);
    const updated = this.getInvoices().filter((r) => r.id !== id);
    localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(updated));
    this.notify();
    // Reverse any journal entries this invoice auto-posted (billing/payment).
    // Only EFFECTIVE entries: after an edit, the superseded billing entry is
    // already reversed and must not be reversed a second time.
    if (target) {
      const posted = effectiveJournalEntries(
        this.getJournalEntries(),
        (je) => je.sourceDoc === target.invoiceNumber
      );
      for (const je of posted) {
        this.addJournalEntry({
          date: new Date().toISOString().slice(0, 10),
          sourceDoc: `Reversal of ${je.entryNo}`,
          sourceType: je.sourceType,
          narration: `Reversal — invoice deleted: ${target.invoiceNumber} (${target.clientName})`,
          debitAccountCode: je.creditAccountCode,
          debitAccountName: je.creditAccountName,
          debitAmount: je.creditAmount,
          creditAccountCode: je.debitAccountCode,
          creditAccountName: je.debitAccountName,
          creditAmount: je.debitAmount,
          postedBy: "System (auto-reversal)",
          approvedBy: "System (auto-posted)",
        });
      }
    }
  },

  // ===== Water Chemistry & Lab =====
  getWaterTests(): DemoWaterTest[] {
    if (typeof window === "undefined") return INITIAL_WATER_TESTS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.WATER_TESTS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.WATER_TESTS, JSON.stringify(INITIAL_WATER_TESTS));
        return INITIAL_WATER_TESTS;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_WATER_TESTS;
    }
  },

  addWaterTest(test: Omit<DemoWaterTest, "id" | "sampleNumber" | "testedAt">): DemoWaterTest {
    const current = this.getWaterTests();
    const nextNum = `LAB-2026-${(current.length + 91).toString().padStart(3, "0")}`;
    const nowStr = `Today, ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    const newTest: DemoWaterTest = {
      ...test,
      id: `lab-${Date.now()}`,
      sampleNumber: nextNum,
      testedAt: nowStr,
    };
    const updated = [newTest, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.WATER_TESTS, JSON.stringify(updated));
      this.notify();
    }
    return newTest;
  },


  deleteWaterTest(id: string): void {
    if (typeof window === "undefined") return;
    const updated = this.getWaterTests().filter((r) => r.id !== id);
    localStorage.setItem(STORAGE_KEYS.WATER_TESTS, JSON.stringify(updated));
    this.notify();
  },

  // ===== Stock Categories (Settings) =====
  getStockCategories(): DemoStockCategory[] {
    if (typeof window === "undefined") return INITIAL_STOCK_CATEGORIES;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.STOCK_CATEGORIES);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.STOCK_CATEGORIES, JSON.stringify(INITIAL_STOCK_CATEGORIES));
        return INITIAL_STOCK_CATEGORIES;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_STOCK_CATEGORIES;
    }
  },

  addStockCategory(cat: Omit<DemoStockCategory, "id">): DemoStockCategory {
    const current = this.getStockCategories();
    const newCat: DemoStockCategory = {
      ...cat,
      id: `cat-${Date.now()}`,
      code: cat.code.toUpperCase().replace(/\s+/g, "-"),
    };
    const updated = [...current, newCat];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.STOCK_CATEGORIES, JSON.stringify(updated));
      this.notify();
    }
    return newCat;
  },

  deleteStockCategory(id: string): void {
    if (typeof window === "undefined") return;
    const current = this.getStockCategories().filter((c) => c.id !== id);
    localStorage.setItem(STORAGE_KEYS.STOCK_CATEGORIES, JSON.stringify(current));
    this.notify();
  },

  // ===== Stock Units (Settings) =====
  getStockUnits(): DemoStockUnit[] {
    if (typeof window === "undefined") return INITIAL_STOCK_UNITS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.STOCK_UNITS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.STOCK_UNITS, JSON.stringify(INITIAL_STOCK_UNITS));
        return INITIAL_STOCK_UNITS;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_STOCK_UNITS;
    }
  },

  addStockUnit(unit: Omit<DemoStockUnit, "id">): DemoStockUnit {
    const current = this.getStockUnits();
    const newUnit: DemoStockUnit = {
      ...unit,
      id: `unit-${Date.now()}`,
    };
    const updated = [...current, newUnit];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.STOCK_UNITS, JSON.stringify(updated));
      this.notify();
    }
    return newUnit;
  },

  deleteStockUnit(id: string): void {
    if (typeof window === "undefined") return;
    const current = this.getStockUnits().filter((u) => u.id !== id);
    localStorage.setItem(STORAGE_KEYS.STOCK_UNITS, JSON.stringify(current));
    this.notify();
  },

  // ===== Inventory =====
  getInventory(): DemoInventoryItem[] {
    if (typeof window === "undefined") return INITIAL_INVENTORY;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.INVENTORY);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(INITIAL_INVENTORY));
        return INITIAL_INVENTORY;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_INVENTORY;
    }
  },

  getInventoryItemById(id: string): DemoInventoryItem | undefined {
    return this.getInventory().find((item) => item.id === id);
  },

  addInventoryItem(item: Omit<DemoInventoryItem, "id" | "totalValue" | "status">): DemoInventoryItem {
    const current = this.getInventory();
    const totalVal = Number((item.quantity * item.unitCost).toFixed(2));
    let status: DemoInventoryItem["status"] = "Optimal";
    if (item.quantity <= item.reorderLevel * 0.5) status = "Critical";
    else if (item.quantity <= item.reorderLevel) status = "Low Stock";

    const newItem: DemoInventoryItem = {
      ...item,
      id: `inv-${Date.now()}`,
      totalValue: totalVal,
      status,
    };
    const updated = [newItem, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(updated));
      this.notify();
    }
    return newItem;
  },

  updateInventoryItem(id: string, updates: Partial<DemoInventoryItem>): void {
    if (typeof window === "undefined") return;
    const current = this.getInventory();
    const updated = current.map((item) => {
      if (item.id === id) {
        const next = { ...item, ...updates };
        next.totalValue = Number((next.quantity * next.unitCost).toFixed(2));
        if (next.quantity <= next.reorderLevel * 0.5) next.status = "Critical";
        else if (next.quantity <= next.reorderLevel) next.status = "Low Stock";
        else next.status = "Optimal";
        return next;
      }
      return item;
    });
    localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(updated));
    this.notify();
  },


  deleteInventoryItem(id: string): void {
    if (typeof window === "undefined") return;
    const updated = this.getInventory().filter((r) => r.id !== id);
    localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(updated));
    this.notify();
  },

  // ===== Stock Movements (Stock In & Stock Out) =====
  getStockMovements(): DemoStockMovement[] {
    if (typeof window === "undefined") return INITIAL_STOCK_MOVEMENTS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.STOCK_MOVEMENTS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.STOCK_MOVEMENTS, JSON.stringify(INITIAL_STOCK_MOVEMENTS));
        return INITIAL_STOCK_MOVEMENTS;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_STOCK_MOVEMENTS;
    }
  },

  recordStockIn(data: {
    itemId: string;
    quantity: number;
    reference: string;
    vendorName?: string;
    siteName: string;
    performedBy: string;
    notes?: string;
  }): DemoStockMovement | null {
    if (typeof window === "undefined") return null;
    const inventory = this.getInventory();
    const item = inventory.find((i) => i.id === data.itemId);
    if (!item) return null;
    if (!Number.isFinite(data.quantity) || data.quantity <= 0) return null;

    const newQty = Number((item.quantity + data.quantity).toFixed(2));
    this.updateInventoryItem(item.id, { quantity: newQty });

    const movements = this.getStockMovements();
    const nextNum = `SM-IN-2026-${(movements.length + 105).toString()}`;
    const now = new Date();
    const dateStr = `${now.toISOString().slice(0, 10)} ${now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

    const newMovement: DemoStockMovement = {
      id: `sm-${Date.now()}`,
      movementNumber: nextNum,
      type: "STOCK_IN",
      itemId: item.id,
      itemSku: item.sku,
      itemName: item.name,
      category: item.category,
      quantity: data.quantity,
      unit: item.unit,
      siteName: data.siteName,
      reference: data.reference,
      vendorName: data.vendorName,
      performedBy: data.performedBy,
      date: dateStr,
      timestamp: now.toISOString(),
      balanceAfter: newQty,
      notes: data.notes,
    };

    const updatedMovements = [newMovement, ...movements];
    localStorage.setItem(STORAGE_KEYS.STOCK_MOVEMENTS, JSON.stringify(updatedMovements));
    this.notify();
    return newMovement;
  },

  recordStockOut(data: {
    itemId: string;
    quantity: number;
    boilerId?: string;
    boilerModel?: string;
    siteName: string;
    reference: string;
    issuedTo: string;
    performedBy: string;
    notes?: string;
  }): DemoStockMovement | null {
    if (typeof window === "undefined") return null;
    const inventory = this.getInventory();
    const item = inventory.find((i) => i.id === data.itemId);
    if (!item) return null;
    // Root-cause validation: never issue more than is on hand, never a
    // zero/negative quantity (previously over-issue silently clamped the
    // stock to 0 while the movement recorded the full quantity, and a
    // negative stock-out actually INCREASED stock). Callers get null and
    // must tell the user — nothing is written.
    if (!Number.isFinite(data.quantity) || data.quantity <= 0) return null;
    if (data.quantity > item.quantity) return null;

    const newQty = Number((item.quantity - data.quantity).toFixed(2));
    this.updateInventoryItem(item.id, { quantity: newQty });

    const movements = this.getStockMovements();
    const nextNum = `SM-OUT-2026-${(movements.length + 105).toString()}`;
    const now = new Date();
    const dateStr = `${now.toISOString().slice(0, 10)} ${now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

    const newMovement: DemoStockMovement = {
      id: `sm-${Date.now()}`,
      movementNumber: nextNum,
      type: "STOCK_OUT",
      itemId: item.id,
      itemSku: item.sku,
      itemName: item.name,
      category: item.category,
      quantity: data.quantity,
      unit: item.unit,
      siteName: data.siteName,
      boilerId: data.boilerId,
      boilerModel: data.boilerModel,
      reference: data.reference,
      issuedTo: data.issuedTo,
      performedBy: data.performedBy,
      date: dateStr,
      timestamp: now.toISOString(),
      balanceAfter: newQty,
      notes: data.notes,
    };

    const updatedMovements = [newMovement, ...movements];
    localStorage.setItem(STORAGE_KEYS.STOCK_MOVEMENTS, JSON.stringify(updatedMovements));
    this.notify();
    return newMovement;
  },


  deleteStockMovement(id: string): void {
    if (typeof window === "undefined") return;
    const movements = this.getStockMovements();
    const target = movements.find((r) => r.id === id);
    if (!target) return;
    // Deleting a movement REVERSES its quantity effect and repairs the
    // balanceAfter chain of every later movement for the same item —
    // previously the row vanished but the stock change stayed, so stock
    // and its audit trail permanently diverged.
    const effect = target.type === "STOCK_IN" ? target.quantity : -target.quantity;
    const item = this.getInventoryItemById(target.itemId);
    if (item) {
      this.updateInventoryItem(item.id, {
        quantity: Number(Math.max(0, item.quantity - effect).toFixed(2)),
      });
    }
    const updated = movements
      .filter((r) => r.id !== id)
      .map((r) =>
        r.itemId === target.itemId && r.timestamp > target.timestamp
          ? { ...r, balanceAfter: Number((r.balanceAfter - effect).toFixed(2)) }
          : r
      );
    localStorage.setItem(STORAGE_KEYS.STOCK_MOVEMENTS, JSON.stringify(updated));
    this.notify();
  },

  // Edit a stock movement = reverse the old quantity effect, apply the new
  // one, and shift the balanceAfter chain of every later movement for the
  // item by the same delta (exactly the delete+recreate rebalance). Refused
  // (null, nothing written) if the result would drive stock negative.
  updateStockMovement(
    id: string,
    updates: Partial<
      Pick<
        DemoStockMovement,
        "quantity" | "type" | "siteName" | "reference" | "notes" | "performedBy" | "vendorName" | "issuedTo"
      >
    >
  ): DemoStockMovement | null {
    if (typeof window === "undefined") return null;
    const movements = this.getStockMovements();
    const target = movements.find((m) => m.id === id);
    if (!target) return null;
    const item = this.getInventoryItemById(target.itemId);
    if (!item) return null;
    const newQty = updates.quantity ?? target.quantity;
    if (!Number.isFinite(newQty) || newQty <= 0) return null;
    const newType = updates.type ?? target.type;
    const oldEffect = target.type === "STOCK_IN" ? target.quantity : -target.quantity;
    const newEffect = newType === "STOCK_IN" ? newQty : -newQty;
    const delta = Number((newEffect - oldEffect).toFixed(2));
    const resultingQty = Number((item.quantity + delta).toFixed(2));
    if (resultingQty < 0) return null;

    let nextMovement: DemoStockMovement | null = null;
    const updated = movements.map((m) => {
      if (m.id === id) {
        nextMovement = {
          ...m,
          ...updates,
          quantity: newQty,
          type: newType,
          balanceAfter: Number((m.balanceAfter + delta).toFixed(2)),
        };
        return nextMovement;
      }
      if (m.itemId === target.itemId && m.timestamp > target.timestamp) {
        return { ...m, balanceAfter: Number((m.balanceAfter + delta).toFixed(2)) };
      }
      return m;
    });
    localStorage.setItem(STORAGE_KEYS.STOCK_MOVEMENTS, JSON.stringify(updated));
    if (delta !== 0) this.updateInventoryItem(item.id, { quantity: resultingQty });
    this.notify();
    return nextMovement;
  },

  // ===== Steam Records (Daily, Weekly, Monthly) =====
  getSteamRecords(): DemoSteamRecord[] {
    if (typeof window === "undefined") return INITIAL_STEAM_RECORDS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.STEAM_RECORDS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.STEAM_RECORDS, JSON.stringify(INITIAL_STEAM_RECORDS));
        return INITIAL_STEAM_RECORDS;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_STEAM_RECORDS;
    }
  },

  addSteamRecord(record: Omit<DemoSteamRecord, "id" | "recordNumber" | "timestamp">): DemoSteamRecord {
    const current = this.getSteamRecords();
    const nextNum = `STM-2026-${(current.length + 102).toString().padStart(3, "0")}`;
    const newRecord: DemoSteamRecord = {
      ...record,
      id: `stm-${Date.now()}`,
      recordNumber: nextNum,
      timestamp: new Date().toISOString(),
    };
    const updated = [newRecord, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.STEAM_RECORDS, JSON.stringify(updated));
      this.notify();
    }
    return newRecord;
  },


  deleteSteamRecord(id: string): void {
    if (typeof window === "undefined") return;
    const updated = this.getSteamRecords().filter((r) => r.id !== id);
    localStorage.setItem(STORAGE_KEYS.STEAM_RECORDS, JSON.stringify(updated));
    this.notify();
  },

  updateSteamRecord(
    id: string,
    updates: Partial<Omit<DemoSteamRecord, "id" | "recordNumber" | "timestamp">>
  ): DemoSteamRecord | null {
    if (typeof window === "undefined") return null;
    const target = this.getSteamRecords().find((r) => r.id === id);
    if (!target) return null;
    const next: DemoSteamRecord = { ...target, ...updates };
    for (const k of ["meterReadingInitial", "meterReadingFinal", "steamGeneratedTons", "steamPressureBar", "steamTemperatureC", "fuelConsumedTons"] as const) {
      if (!Number.isFinite(next[k]) || next[k] < 0) return null;
    }
    if (next.meterReadingFinal < next.meterReadingInitial) return null;
    localStorage.setItem(
      STORAGE_KEYS.STEAM_RECORDS,
      JSON.stringify(this.getSteamRecords().map((r) => (r.id === id ? next : r)))
    );
    this.notify();
    return next;
  },

  // ===== Financial Vouchers =====
  getVouchers(): DemoVoucher[] {
    if (typeof window === "undefined") return INITIAL_VOUCHERS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.VOUCHERS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.VOUCHERS, JSON.stringify(INITIAL_VOUCHERS));
        return INITIAL_VOUCHERS;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_VOUCHERS;
    }
  },

  addVoucher(voucher: Omit<DemoVoucher, "id" | "voucherNumber" | "timestamp">): DemoVoucher {
    const current = this.getVouchers();
    const nextNum = `VCH-2026-${(current.length + 87).toString().padStart(3, "0")}`;
    const newVoucher: DemoVoucher = {
      ...voucher,
      id: `vch-${Date.now()}`,
      voucherNumber: nextNum,
      timestamp: new Date().toISOString(),
    };
    const updated = [newVoucher, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.VOUCHERS, JSON.stringify(updated));
      this.notify();
    }
    return newVoucher;
  },

  updateVoucherStatus(id: string, status: DemoVoucher["status"]): void {
    if (typeof window === "undefined") return;
    const current = this.getVouchers();
    const updated = current.map((v) => (v.id === id ? { ...v, status } : v));
    localStorage.setItem(STORAGE_KEYS.VOUCHERS, JSON.stringify(updated));
    this.notify();
  },


  deleteVoucher(id: string): void {
    if (typeof window === "undefined") return;
    const updated = this.getVouchers().filter((r) => r.id !== id);
    localStorage.setItem(STORAGE_KEYS.VOUCHERS, JSON.stringify(updated));
    this.notify();
  },

  // Vouchers post no journal entries of their own (salary money moves via
  // the Salaries flow), so a voucher edit is a plain record edit — with the
  // same Rs. 0/negative guard as create.
  updateVoucher(
    id: string,
    updates: Partial<Omit<DemoVoucher, "id" | "voucherNumber" | "timestamp">>
  ): DemoVoucher | null {
    if (typeof window === "undefined") return null;
    const target = this.getVouchers().find((v) => v.id === id);
    if (!target) return null;
    if (updates.amount !== undefined && (!Number.isFinite(updates.amount) || updates.amount <= 0)) return null;
    if (updates.payee !== undefined && !updates.payee.trim()) return null;
    const next: DemoVoucher = { ...target, ...updates };
    localStorage.setItem(
      STORAGE_KEYS.VOUCHERS,
      JSON.stringify(this.getVouchers().map((v) => (v.id === id ? next : v)))
    );
    this.notify();
    return next;
  },

  // ===== Staff Salaries & Payroll =====
  getStaffSalaries(): DemoStaffSalary[] {
    if (typeof window === "undefined") return INITIAL_SALARIES;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SALARIES);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.SALARIES, JSON.stringify(INITIAL_SALARIES));
        return INITIAL_SALARIES;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_SALARIES;
    }
  },

  updateSalaryStatus(id: string, status: DemoStaffSalary["status"], voucherNumber?: string): void {
    if (typeof window === "undefined") return;
    const current = this.getStaffSalaries();
    const updated = current.map((s) =>
      s.id === id
        ? {
            ...s,
            status,
            voucherNumber: voucherNumber || s.voucherNumber,
            disbursedDate: status === "Disbursed" ? new Date().toISOString().slice(0, 10) : s.disbursedDate,
          }
        : s
    );
    localStorage.setItem(STORAGE_KEYS.SALARIES, JSON.stringify(updated));
    this.notify();
  },

  // ===== Month-End Fuel Reconciliation =====
  getMonthEndReconciliations(): DemoMonthEndReconciliation[] {
    if (typeof window === "undefined") return INITIAL_MONTH_END;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.MONTH_END);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.MONTH_END, JSON.stringify(INITIAL_MONTH_END));
        return INITIAL_MONTH_END;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_MONTH_END;
    }
  },

  addMonthEndReconciliation(rec: Omit<DemoMonthEndReconciliation, "id" | "code" | "signedOffDate">): DemoMonthEndReconciliation {
    const current = this.getMonthEndReconciliations();
    const nextCode = `REC-2026-${(current.length + 5).toString().padStart(3, "0")}`;
    const newRec: DemoMonthEndReconciliation = {
      ...rec,
      id: `rec-${Date.now()}`,
      code: nextCode,
      signedOffDate: new Date().toISOString().slice(0, 10),
    };
    const updated = [newRec, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.MONTH_END, JSON.stringify(updated));
      this.notify();
    }
    return newRec;
  },


  deleteMonthEndReconciliation(id: string): void {
    if (typeof window === "undefined") return;
    const updated = this.getMonthEndReconciliations().filter((r) => r.id !== id);
    localStorage.setItem(STORAGE_KEYS.MONTH_END, JSON.stringify(updated));
    this.notify();
  },

  // Edit a month-end reconciliation. When any quantity changes, the derived
  // figures are recomputed (book closing = opening + received − consumed;
  // variance = physical dip − book closing) so the row can never disagree
  // with itself.
  updateMonthEndReconciliation(
    id: string,
    updates: Partial<Omit<DemoMonthEndReconciliation, "id" | "code">>
  ): DemoMonthEndReconciliation | null {
    if (typeof window === "undefined") return null;
    const target = this.getMonthEndReconciliations().find((r) => r.id === id);
    if (!target) return null;
    const next: DemoMonthEndReconciliation = { ...target, ...updates };
    for (const k of ["openingStock", "receivedStock", "consumedStock", "physicalDipStock"] as const) {
      if (!Number.isFinite(next[k]) || next[k] < 0) return null;
    }
    if (
      updates.openingStock !== undefined ||
      updates.receivedStock !== undefined ||
      updates.consumedStock !== undefined ||
      updates.physicalDipStock !== undefined
    ) {
      next.bookClosingStock = Number((next.openingStock + next.receivedStock - next.consumedStock).toFixed(2));
      next.varianceQuantity = Number((next.physicalDipStock - next.bookClosingStock).toFixed(2));
      next.variancePercentage =
        next.bookClosingStock !== 0
          ? Number(((next.varianceQuantity / next.bookClosingStock) * 100).toFixed(2))
          : 0;
    }
    localStorage.setItem(
      STORAGE_KEYS.MONTH_END,
      JSON.stringify(this.getMonthEndReconciliations().map((r) => (r.id === id ? next : r)))
    );
    this.notify();
    return next;
  },

  // ===== User Accounts & Role Permissions =====
  getUserAccounts(): DemoUserAccount[] {
    if (typeof window === "undefined") return INITIAL_USERS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.USERS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(INITIAL_USERS));
        return INITIAL_USERS;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_USERS;
    }
  },

  getActiveUser(): DemoUserAccount {
    const users = this.getUserAccounts();
    const fallback = INITIAL_USERS[0] as DemoUserAccount;
    if (typeof window === "undefined") return users[0] || fallback;
    try {
      const activeId = localStorage.getItem(STORAGE_KEYS.ACTIVE_USER_ID);
      const found = users.find((u) => u.id === activeId);
      return found || users[0] || fallback;
    } catch {
      return users[0] || fallback;
    }
  },

  setActiveUser(userId: string): void {
    if (typeof window === "undefined") return;
    localStorage.setItem(STORAGE_KEYS.ACTIVE_USER_ID, userId);
    this.notify();
  },

  addUserAccount(user: Omit<DemoUserAccount, "id">): DemoUserAccount {
    const current = this.getUserAccounts();
    const newUser: DemoUserAccount = {
      ...user,
      id: `usr-${Date.now()}`,
    };
    const updated = [...current, newUser];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(updated));
      this.notify();
    }
    return newUser;
  },

  updateUserAccount(id: string, updates: Partial<DemoUserAccount>): void {
    if (typeof window === "undefined") return;
    const current = this.getUserAccounts();
    const updated = current.map((u) => (u.id === id ? { ...u, ...updates } : u));
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(updated));
    this.notify();
  },


  deleteUserAccount(id: string): void {
    if (typeof window === "undefined") return;
    if (this.getActiveUser().id === id) return; // never delete the signed-in account
    const updated = this.getUserAccounts().filter((u) => u.id !== id);
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(updated));
    this.notify();
  },

  getRolePermissions(): Record<string, DemoRolePermissions> {
    if (typeof window === "undefined") return INITIAL_ROLE_PERMISSIONS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PERMISSIONS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.PERMISSIONS, JSON.stringify(INITIAL_ROLE_PERMISSIONS));
        return INITIAL_ROLE_PERMISSIONS;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_ROLE_PERMISSIONS;
    }
  },

  updateRolePermission(role: string, module: keyof DemoRolePermissions, action: string, value: boolean): void {
    if (typeof window === "undefined") return;
    const current = this.getRolePermissions();
    const rolePerms = current[role] ? { ...current[role] } : { ...INITIAL_ROLE_PERMISSIONS["Super Admin"] };
    // @ts-ignore
    rolePerms[module] = { ...rolePerms[module], [action]: value };
    const updated = { ...current, [role]: rolePerms };
    localStorage.setItem(STORAGE_KEYS.PERMISSIONS, JSON.stringify(updated));
    this.notify();
  },

  // ===== Global Reset =====

  // ===== Fuel Dispatches & Logistics =====
  getFuelDispatches(): DemoFuelDispatch[] {
    if (typeof window === "undefined") return INITIAL_FUEL_DISPATCHES;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.FUEL_DISPATCHES);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.FUEL_DISPATCHES, JSON.stringify(INITIAL_FUEL_DISPATCHES));
        return INITIAL_FUEL_DISPATCHES;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_FUEL_DISPATCHES;
    }
  },

  addFuelDispatch(dispatch: Omit<DemoFuelDispatch, "id" | "dispatchNo">): DemoFuelDispatch {
    const current = this.getFuelDispatches();
    const nextNo = `DSP-2026-${(current.length + 89).toString().padStart(3, "0")}`;
    const newDisp: DemoFuelDispatch = {
      ...dispatch,
      verificationStatus: dispatch.verificationStatus ?? "approved",
      id: `disp-${Date.now()}`,
      dispatchNo: nextNo,
    };
    const updated = [newDisp, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.FUEL_DISPATCHES, JSON.stringify(updated));
      this.notify();
    }
    return newDisp;
  },


  deleteFuelDispatch(id: string): void {
    if (typeof window === "undefined") return;
    const updated = this.getFuelDispatches().filter((r) => r.id !== id);
    localStorage.setItem(STORAGE_KEYS.FUEL_DISPATCHES, JSON.stringify(updated));
    this.notify();
  },

  // Edit a dispatch BEFORE it is delivered. Once delivered/verified (or in
  // dispute), the load has been stocked into Inventory and posted to the
  // journal by confirmFuelDelivery, so the record is locked — returns null.
  updateFuelDispatch(
    id: string,
    updates: Partial<Omit<DemoFuelDispatch, "id" | "dispatchNo" | "status" | "receivedTons" | "varianceTons" | "variancePct" | "deliveryDate">>
  ): DemoFuelDispatch | null {
    if (typeof window === "undefined") return null;
    const target = this.getFuelDispatches().find((d) => d.id === id);
    if (!target) return null;
    if (target.status === "Delivered & Verified" || target.status === "Shortfall Under Dispute") return null;
    // A rejected entry is final: the office refused this load.
    if (dispatchVerification(target) === "rejected") return null;
    const next: DemoFuelDispatch = { ...target, ...updates };
    if (!Number.isFinite(next.dispatchedTons) || next.dispatchedTons <= 0) return null;
    // Pending field entries may still have no rate (the office sets it at
    // approval); approved entries must always carry a real rate.
    const isPending = dispatchVerification(next) === "pending";
    if (!Number.isFinite(next.ratePerTon) || next.ratePerTon < 0) return null;
    if (!isPending && next.ratePerTon <= 0) return null;
    if (!next.vehicleNo.trim() || !next.driverName.trim()) return null;
    next.totalCostPkr = Math.round(next.dispatchedTons * next.ratePerTon);
    localStorage.setItem(
      STORAGE_KEYS.FUEL_DISPATCHES,
      JSON.stringify(this.getFuelDispatches().map((d) => (d.id === id ? next : d)))
    );
    this.notify();
    return next;
  },

  // Field fuel entries waiting for the office to verify them. These count
  // nowhere else: no stock, no journal, no KPI until approved.
  getPendingFuelEntries(): DemoFuelDispatch[] {
    return this.getFuelDispatches().filter((d) => dispatchVerification(d) === "pending");
  },

  // Office approval of a field entry: the office checks the parchi, sets
  // the rate itself and fixes the load amount (tons × rate). Approval
  // posts NOTHING — money only moves when the load is delivered
  // (confirmFuelDelivery), exactly like the client's Excel workflow.
  approveFuelDispatch(
    id: string,
    opts: { ratePerTon: number; verifiedBy: string }
  ): DemoFuelDispatch | null {
    if (typeof window === "undefined") return null;
    const target = this.getFuelDispatches().find((d) => d.id === id);
    if (!target) return null;
    if (dispatchVerification(target) !== "pending") return null;
    if (!Number.isFinite(opts.ratePerTon) || opts.ratePerTon <= 0) return null;
    const next: DemoFuelDispatch = {
      ...target,
      ratePerTon: opts.ratePerTon,
      totalCostPkr: Math.round(target.dispatchedTons * opts.ratePerTon),
      verificationStatus: "approved",
      verifiedBy: opts.verifiedBy,
      verifiedAt: new Date().toISOString().replace("T", " ").split(".")[0],
    };
    localStorage.setItem(
      STORAGE_KEYS.FUEL_DISPATCHES,
      JSON.stringify(this.getFuelDispatches().map((d) => (d.id === id ? next : d)))
    );
    this.notify();
    return next;
  },

  // Office rejection of a field entry, with a reason the field team can
  // see. Rejected entries are excluded from every total and cannot be
  // delivered or edited further.
  rejectFuelDispatch(
    id: string,
    opts: { reason: string; verifiedBy: string }
  ): DemoFuelDispatch | null {
    if (typeof window === "undefined") return null;
    const target = this.getFuelDispatches().find((d) => d.id === id);
    if (!target) return null;
    if (dispatchVerification(target) !== "pending") return null;
    if (!opts.reason.trim()) return null;
    const next: DemoFuelDispatch = {
      ...target,
      verificationStatus: "rejected",
      rejectionReason: opts.reason.trim(),
      verifiedBy: opts.verifiedBy,
      verifiedAt: new Date().toISOString().replace("T", " ").split(".")[0],
    };
    localStorage.setItem(
      STORAGE_KEYS.FUEL_DISPATCHES,
      JSON.stringify(this.getFuelDispatches().map((d) => (d.id === id ? next : d)))
    );
    this.notify();
    return next;
  },

  // Best-matching fuel stock item for a dispatch's fuel type: token overlap
  // against Biofuel items (e.g. "Cotton Stalk Briquettes" → briquettes item),
  // falling back to the primary bulk fuel item. Null when no fuel item exists.
  findFuelStockItem(fuelType: string): DemoInventoryItem | null {
    const inventory = this.getInventory();
    const fuelItems = inventory.filter(
      (i) => i.category.toLowerCase().includes("biofuel") || i.category.toLowerCase().includes("fuel")
    );
    if (fuelItems.length === 0) return null;
    const tokens = (s: string) =>
      s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((t) => t.length > 3);
    const wanted = new Set(tokens(fuelType));
    let best: DemoInventoryItem | null = null;
    let bestScore = 0;
    for (const item of fuelItems) {
      const score = tokens(item.name).filter((t) => wanted.has(t)).length;
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    }
    return best ?? fuelItems.find((i) => i.id === "inv-01") ?? fuelItems[0] ?? null;
  },

  // Confirm a delivery end-to-end: record the received tonnage, set the
  // final status, price the load on RECEIVED tons, stock the fuel into
  // inventory, and post the journal entry (Dr Fuel Stock / Cr Fuel AP) —
  // the same posting the seeded deliveries carry. Previously a dispatch
  // was a dead-end: no confirmation existed and stock only moved via a
  // hard-coded simulator path.
  confirmFuelDelivery(
    id: string,
    receivedTons: number,
    opts?: { stockItemId?: string; performedBy?: string }
  ): DemoFuelDispatch | null {
    if (typeof window === "undefined") return null;
    const dispatches = this.getFuelDispatches();
    const target = dispatches.find((d) => d.id === id);
    if (!target) return null;
    if (target.status === "Delivered & Verified") return null;
    // Only office-approved entries may be delivered: a pending field entry
    // has no agreed rate yet, and a rejected one was refused outright.
    if (dispatchVerification(target) !== "approved") return null;
    if (!Number.isFinite(receivedTons) || receivedTons < 0) return null;

    const varianceTons = Number((receivedTons - target.dispatchedTons).toFixed(2));
    const variancePct = target.dispatchedTons > 0 ? Number(((varianceTons / target.dispatchedTons) * 100).toFixed(1)) : 0;
    const tolerance = this.getOperationalSettings().tolerancePct;
    const status: DemoFuelDispatch["status"] =
      variancePct < -tolerance ? "Shortfall Under Dispute" : "Delivered & Verified";
    const updatedDispatch: DemoFuelDispatch = {
      ...target,
      receivedTons,
      varianceTons,
      variancePct,
      totalCostPkr: Math.round(receivedTons * target.ratePerTon),
      deliveryDate: new Date().toISOString().slice(0, 10),
      status,
    };
    localStorage.setItem(
      STORAGE_KEYS.FUEL_DISPATCHES,
      JSON.stringify(dispatches.map((d) => (d.id === id ? updatedDispatch : d)))
    );
    this.notify();

    if (receivedTons > 0) {
      const item =
        (opts?.stockItemId ? this.getInventoryItemById(opts.stockItemId) : undefined) ??
        this.findFuelStockItem(target.fuelType);
      if (item) {
        this.recordStockIn({
          itemId: item.id,
          quantity: receivedTons,
          reference: target.dispatchNo,
          vendorName: target.vendorName,
          siteName: target.targetSite,
          performedBy: opts?.performedBy || "Store Keeper",
          notes: `Fuel delivery confirmed for ${target.boilerModel}`,
        });
      }
      const accounts = this.getLedgerAccounts();
      const accName = (code: string) => accounts.find((a) => a.code === code)?.name ?? code;
      this.addJournalEntry({
        date: updatedDispatch.deliveryDate,
        sourceDoc: `Fuel Dispatch #${target.dispatchNo}`,
        sourceType: "Fuel Delivery",
        narration: `${target.fuelType} received from ${target.vendorName} (${receivedTons}t @ Rs. ${target.ratePerTon}/t) at ${target.targetSite}`,
        debitAccountCode: "1050",
        debitAccountName: accName("1050"),
        debitAmount: updatedDispatch.totalCostPkr,
        creditAccountCode: "2010",
        creditAccountName: accName("2010"),
        creditAmount: updatedDispatch.totalCostPkr,
        postedBy: opts?.performedBy || "System (auto-posted)",
        approvedBy: "System (auto-posted)",
      });
    }
    return updatedDispatch;
  },

  // ===== Vendor Payments & Vendor Ledger =====
  getVendorPayments(): DemoVendorPayment[] {
    if (typeof window === "undefined") return INITIAL_VENDOR_PAYMENTS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.VENDOR_PAYMENTS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.VENDOR_PAYMENTS, JSON.stringify(INITIAL_VENDOR_PAYMENTS));
        return INITIAL_VENDOR_PAYMENTS;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_VENDOR_PAYMENTS;
    }
  },

  // What we owe a vendor: every approved load's amount (pending and
  // rejected field entries count for nothing) minus payments made.
  getVendorOutstanding(supplierId: string): number {
    const loads = this.getFuelDispatches()
      .filter((d) => d.vendorId === supplierId && dispatchVerification(d) === "approved")
      .reduce((s, d) => s + (d.totalCostPkr || 0), 0);
    const paid = this.getVendorPayments()
      .filter((p) => p.supplierId === supplierId)
      .reduce((s, p) => s + p.amount, 0);
    return Math.max(0, loads - paid);
  },

  // Record a payment to a vendor and post it: Dr 2010 Accounts Payable /
  // Cr 1010 (cash) or the chosen bank account, carrying the cheque number
  // and vendor name for the bank statement. Refuses (returns null) when
  // the amount exceeds what the vendor is actually owed.
  addVendorPayment(payment: {
    supplierId: string;
    supplierName: string;
    amount: number;
    method: "cash" | "bank";
    bankAccountCode?: string;
    chequeNo?: string;
    note?: string;
    recordedBy: string;
  }): DemoVendorPayment | null {
    if (typeof window === "undefined") return null;
    if (!Number.isFinite(payment.amount) || payment.amount <= 0) return null;
    if (payment.method === "bank" && !(payment.chequeNo || "").trim()) return null;
    if (payment.amount > this.getVendorOutstanding(payment.supplierId)) return null;
    const now = new Date();
    const current = this.getVendorPayments();
    const record: DemoVendorPayment = {
      id: `vpay-${Date.now()}`,
      paymentNo: `VPAY-${String(current.length + 1).padStart(3, "0")}`,
      supplierId: payment.supplierId,
      supplierName: payment.supplierName,
      date: now.toISOString().slice(0, 10),
      amount: payment.amount,
      method: payment.method,
      bankAccountCode: payment.method === "bank" ? payment.bankAccountCode || "1030" : undefined,
      chequeNo: payment.method === "bank" ? (payment.chequeNo || "").trim() : undefined,
      note: payment.note,
      recordedBy: payment.recordedBy,
      timestamp: now.toISOString().replace("T", " ").split(".")[0] ?? "",
    };
    const updated = [record, ...current];
    localStorage.setItem(STORAGE_KEYS.VENDOR_PAYMENTS, JSON.stringify(updated));
    this.notify();
    const creditCode = payment.method === "bank" ? record.bankAccountCode || "1030" : "1010";
    const accounts = this.getLedgerAccounts();
    const accName = (code: string) => accounts.find((a) => a.code === code)?.name ?? code;
    this.addJournalEntry({
      date: record.date,
      sourceDoc: `Vendor Payment ${record.paymentNo}`,
      sourceType: "Vendor Payment",
      narration:
        payment.method === "bank"
          ? `Payment to ${payment.supplierName} by cheque ${record.chequeNo}`
          : `Cash payment to ${payment.supplierName}`,
      debitAccountCode: "2010",
      debitAccountName: accName("2010"),
      debitAmount: payment.amount,
      creditAccountCode: creditCode,
      creditAccountName: accName(creditCode),
      creditAmount: payment.amount,
      postedBy: payment.recordedBy,
      approvedBy: "System (auto-posted)",
      chequeNo: record.chequeNo,
      partyName: payment.supplierName,
    });
    return record;
  },

  // ===== Client Settings (per-client tariff & tax) =====
  getClientSettings(): DemoClientSetting[] {
    if (typeof window === "undefined") return INITIAL_CLIENT_SETTINGS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CLIENT_SETTINGS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.CLIENT_SETTINGS, JSON.stringify(INITIAL_CLIENT_SETTINGS));
        return INITIAL_CLIENT_SETTINGS;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_CLIENT_SETTINGS;
    }
  },

  getClientSetting(clientName: string): DemoClientSetting | undefined {
    return this.getClientSettings().find((c) => c.clientName === clientName);
  },

  updateClientSetting(setting: DemoClientSetting): void {
    if (typeof window === "undefined") return;
    const list = this.getClientSettings();
    const exists = list.some((c) => c.clientName === setting.clientName);
    const updated = exists
      ? list.map((c) => (c.clientName === setting.clientName ? setting : c))
      : [...list, setting];
    localStorage.setItem(STORAGE_KEYS.CLIENT_SETTINGS, JSON.stringify(updated));
    this.notify();
  },

  // Cash & bank accounts for statements and payment pickers: the main
  // operating account, real bank accounts (1030, or any account whose
  // name says Bank) — petty-cash floats join via getCashAndBankAccounts.
  getBankAccounts(): DemoLedgerAccount[] {
    return this.getLedgerAccounts().filter(
      (a) => a.code === "1030" || a.name.toLowerCase().includes("bank")
    );
  },

  getCashAndBankAccounts(): DemoLedgerAccount[] {
    return this.getLedgerAccounts().filter(
      (a) =>
        a.code === "1030" ||
        a.name.toLowerCase().includes("bank") ||
        a.name.toLowerCase().includes("petty cash") ||
        a.name.toLowerCase().includes("float")
    );
  },

  // ===== General Ledger & Journal Accounting =====
  getLedgerAccounts(): DemoLedgerAccount[] {
    if (typeof window === "undefined") return INITIAL_LEDGER_ACCOUNTS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.LEDGER_ACCOUNTS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.LEDGER_ACCOUNTS, JSON.stringify(INITIAL_LEDGER_ACCOUNTS));
        return INITIAL_LEDGER_ACCOUNTS;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_LEDGER_ACCOUNTS;
    }
  },

  getJournalEntries(): DemoJournalEntry[] {
    if (typeof window === "undefined") return INITIAL_JOURNAL_ENTRIES;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.JOURNAL_ENTRIES);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.JOURNAL_ENTRIES, JSON.stringify(INITIAL_JOURNAL_ENTRIES));
        return INITIAL_JOURNAL_ENTRIES;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_JOURNAL_ENTRIES;
    }
  },

  addJournalEntry(entry: Omit<DemoJournalEntry, "id" | "entryNo" | "status" | "timestamp">): DemoJournalEntry {
    const current = this.getJournalEntries();
    const nextNo = `JV-2026-${(current.length + 109).toString().padStart(5, "0")}`;
    const newEntry: DemoJournalEntry = {
      ...entry,
      id: `je-${Date.now()}`,
      entryNo: nextNo,
      status: "Posted & Balanced",
      timestamp: new Date().toISOString().slice(0, 16).replace("T", " "),
    };
    const updated = [newEntry, ...current];

    // Update account balances
    const accounts = this.getLedgerAccounts();
    const updatedAccounts = accounts.map((acc) => {
      if (acc.code === entry.debitAccountCode) {
        return {
          ...acc,
          balance: acc.normalBalance === "Debit" ? acc.balance + entry.debitAmount : acc.balance - entry.debitAmount,
        };
      }
      if (acc.code === entry.creditAccountCode) {
        return {
          ...acc,
          balance: acc.normalBalance === "Credit" ? acc.balance + entry.creditAmount : acc.balance - entry.creditAmount,
        };
      }
      return acc;
    });

    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.JOURNAL_ENTRIES, JSON.stringify(updated));
      localStorage.setItem(STORAGE_KEYS.LEDGER_ACCOUNTS, JSON.stringify(updatedAccounts));
      this.notify();
    }
    return newEntry;
  },

  // ===== Petty Cash Floats (shared store — the Cash page's single source) =====
  getCashFloats(): DemoCashFloat[] {
    if (typeof window === "undefined") return INITIAL_CASH_FLOATS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CASH_FLOATS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.CASH_FLOATS, JSON.stringify(INITIAL_CASH_FLOATS));
        return INITIAL_CASH_FLOATS;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_CASH_FLOATS;
    }
  },

  // Issue a float end-to-end: create its ledger account (next free 102x
  // code), record the float, and post Dr Cash Float / Cr Operating Bank —
  // exactly what the Cash page copy has always claimed happens.
  addCashFloat(data: { custodianName: string; siteName: string; amount: number }): DemoCashFloat | null {
    if (typeof window === "undefined") return null;
    if (!Number.isFinite(data.amount) || data.amount <= 0) return null;
    const accounts = this.getLedgerAccounts();
    const usedCodes = accounts
      .map((a) => parseInt(a.code, 10))
      .filter((n) => Number.isFinite(n) && n >= 1020 && n < 1030);
    const nextCode = (Math.max(1019, ...usedCodes) + 1).toString();
    const newAccount: DemoLedgerAccount = {
      code: nextCode,
      name: `Petty Cash Float - ${data.siteName}`,
      type: "Asset",
      category: "Current Assets",
      balance: 0,
      normalBalance: "Debit",
      description: `Stationed supervisor ${data.custodianName} float custody`,
    };
    localStorage.setItem(STORAGE_KEYS.LEDGER_ACCOUNTS, JSON.stringify([...accounts, newAccount]));
    const newFloat: DemoCashFloat = {
      id: `flt-${Date.now()}`,
      custodianName: data.custodianName,
      siteName: data.siteName,
      accountCode: nextCode,
      issuedAmount: data.amount,
      spentAmount: 0,
      pendingAmount: 0,
      status: "active",
      lastSettlement: "Just now",
    };
    localStorage.setItem(STORAGE_KEYS.CASH_FLOATS, JSON.stringify([newFloat, ...this.getCashFloats()]));
    this.notify();
    this.addJournalEntry({
      date: new Date().toISOString().slice(0, 10),
      sourceDoc: `Float ${nextCode}`,
      sourceType: "Petty Cash Float",
      narration: `Petty cash float of Rs. ${data.amount.toLocaleString("en-PK")} issued to ${data.custodianName} for ${data.siteName}`,
      debitAccountCode: nextCode,
      debitAccountName: newAccount.name,
      debitAmount: data.amount,
      creditAccountCode: "1010",
      creditAccountName: accounts.find((a) => a.code === "1010")?.name ?? "1010",
      creditAmount: data.amount,
      postedBy: "System (auto-posted)",
      approvedBy: "System (auto-posted)",
    });
    return newFloat;
  },

  deleteCashFloat(id: string): void {
    if (typeof window === "undefined") return;
    // The float record goes; its ledger account and journal history stay —
    // accounting history is never deleted, only the custody record closes.
    const updated = this.getCashFloats().filter((f) => f.id !== id);
    localStorage.setItem(STORAGE_KEYS.CASH_FLOATS, JSON.stringify(updated));
    this.notify();
  },

  // Edit a float's custody labels only (custodian / site). issuedAmount is
  // deliberately NOT editable: it was posted to the journal and is the
  // balance of ledger account `accountCode` — changing it here would desync
  // the books. Close the float (delete) and issue a new one to change money.
  updateCashFloat(
    id: string,
    updates: Partial<Pick<DemoCashFloat, "custodianName" | "siteName">>
  ): DemoCashFloat | null {
    if (typeof window === "undefined") return null;
    const target = this.getCashFloats().find((f) => f.id === id);
    if (!target) return null;
    if (updates.custodianName !== undefined && !updates.custodianName.trim()) return null;
    if (updates.siteName !== undefined && !updates.siteName.trim()) return null;
    const next: DemoCashFloat = { ...target, ...updates };
    localStorage.setItem(
      STORAGE_KEYS.CASH_FLOATS,
      JSON.stringify(this.getCashFloats().map((f) => (f.id === id ? next : f)))
    );
    // Keep the generated ledger account name in step with a site rename.
    if (updates.siteName && updates.siteName !== target.siteName) {
      const accounts = this.getLedgerAccounts();
      const generated = `Petty Cash Float - ${target.siteName}`;
      if (accounts.some((a) => a.code === target.accountCode && a.name === generated)) {
        localStorage.setItem(
          STORAGE_KEYS.LEDGER_ACCOUNTS,
          JSON.stringify(
            accounts.map((a) =>
              a.code === target.accountCode ? { ...a, name: `Petty Cash Float - ${updates.siteName}` } : a
            )
          )
        );
      }
    }
    this.notify();
    return next;
  },

  // ===== Operational Settings (Settings → General tab, really persisted) =====
  getOperationalSettings(): DemoOperationalSettings {
    if (typeof window === "undefined") return INITIAL_OPERATIONAL_SETTINGS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.OPERATIONAL_SETTINGS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.OPERATIONAL_SETTINGS, JSON.stringify(INITIAL_OPERATIONAL_SETTINGS));
        return INITIAL_OPERATIONAL_SETTINGS;
      }
      return { ...INITIAL_OPERATIONAL_SETTINGS, ...JSON.parse(saved) };
    } catch {
      return INITIAL_OPERATIONAL_SETTINGS;
    }
  },

  updateOperationalSettings(updates: Partial<DemoOperationalSettings>): void {
    if (typeof window === "undefined") return;
    const merged = { ...this.getOperationalSettings(), ...updates };
    localStorage.setItem(STORAGE_KEYS.OPERATIONAL_SETTINGS, JSON.stringify(merged));
    this.notify();
  },

  // ===== Reports & Insights: saved snapshots (shared like all data) =====
  getReportSnapshots(): DemoReportSnapshot[] {
    if (typeof window === "undefined") return INITIAL_REPORT_SNAPSHOTS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.REPORT_SNAPSHOTS);
      if (!saved) {
        localStorage.setItem(STORAGE_KEYS.REPORT_SNAPSHOTS, JSON.stringify(INITIAL_REPORT_SNAPSHOTS));
        return INITIAL_REPORT_SNAPSHOTS;
      }
      return JSON.parse(saved);
    } catch {
      return INITIAL_REPORT_SNAPSHOTS;
    }
  },

  addReportSnapshot(snapshot: Omit<DemoReportSnapshot, "id" | "takenAt">): DemoReportSnapshot {
    const current = this.getReportSnapshots();
    const newSnapshot: DemoReportSnapshot = {
      ...snapshot,
      id: `snap-${Date.now()}`,
      takenAt: new Date().toISOString(),
    };
    const updated = [newSnapshot, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.REPORT_SNAPSHOTS, JSON.stringify(updated));
      this.notify();
    }
    return newSnapshot;
  },

  deleteReportSnapshot(id: string): void {
    if (typeof window === "undefined") return;
    const updated = this.getReportSnapshots().filter((s) => s.id !== id);
    localStorage.setItem(STORAGE_KEYS.REPORT_SNAPSHOTS, JSON.stringify(updated));
    this.notify();
  },

  resetStore(): void {
    if (typeof window === "undefined") return;
    // EVERY collection is reset — the list is derived from one map so a
    // future collection cannot be silently forgotten (previously the three
    // v2 collections — fuel dispatches, journal entries, ledger accounts —
    // survived a "factory reset" and were re-broadcast to everyone as the
    // reset seed by the sync layer).
    const RESET_MAP: Array<[string, unknown]> = [
      [STORAGE_KEYS.BOILERS, INITIAL_BOILERS],
      [STORAGE_KEYS.STAFF, INITIAL_STAFF],
      [STORAGE_KEYS.EXPENSES, INITIAL_EXPENSES],
      [STORAGE_KEYS.WORK_ORDERS, INITIAL_WORK_ORDERS],
      [STORAGE_KEYS.PM_SCHEDULES, INITIAL_PM_SCHEDULES],
      [STORAGE_KEYS.SUPPLIERS, INITIAL_SUPPLIERS],
      [STORAGE_KEYS.PURCHASE_ORDERS, INITIAL_PURCHASE_ORDERS],
      [STORAGE_KEYS.INVOICES, INITIAL_INVOICES],
      [STORAGE_KEYS.WATER_TESTS, INITIAL_WATER_TESTS],
      [STORAGE_KEYS.INVENTORY, INITIAL_INVENTORY],
      [STORAGE_KEYS.STOCK_CATEGORIES, INITIAL_STOCK_CATEGORIES],
      [STORAGE_KEYS.STOCK_UNITS, INITIAL_STOCK_UNITS],
      [STORAGE_KEYS.STOCK_MOVEMENTS, INITIAL_STOCK_MOVEMENTS],
      [STORAGE_KEYS.STEAM_RECORDS, INITIAL_STEAM_RECORDS],
      [STORAGE_KEYS.VOUCHERS, INITIAL_VOUCHERS],
      [STORAGE_KEYS.SALARIES, INITIAL_SALARIES],
      [STORAGE_KEYS.MONTH_END, INITIAL_MONTH_END],
      [STORAGE_KEYS.USERS, INITIAL_USERS],
      [STORAGE_KEYS.PERMISSIONS, INITIAL_ROLE_PERMISSIONS],
      [STORAGE_KEYS.FUEL_DISPATCHES, INITIAL_FUEL_DISPATCHES],
      [STORAGE_KEYS.JOURNAL_ENTRIES, INITIAL_JOURNAL_ENTRIES],
      [STORAGE_KEYS.LEDGER_ACCOUNTS, INITIAL_LEDGER_ACCOUNTS],
      [STORAGE_KEYS.REPORT_SNAPSHOTS, INITIAL_REPORT_SNAPSHOTS],
      [STORAGE_KEYS.CASH_FLOATS, INITIAL_CASH_FLOATS],
      [STORAGE_KEYS.OPERATIONAL_SETTINGS, INITIAL_OPERATIONAL_SETTINGS],
      [STORAGE_KEYS.VENDOR_PAYMENTS, INITIAL_VENDOR_PAYMENTS],
      [STORAGE_KEYS.CLIENT_SETTINGS, INITIAL_CLIENT_SETTINGS],
    ];
    for (const [key, initial] of RESET_MAP) {
      localStorage.setItem(key, JSON.stringify(initial));
    }
    localStorage.setItem(STORAGE_KEYS.ACTIVE_USER_ID, INITIAL_USERS[0]?.id || "usr-01");
    this.notify();
    // Propagate the reset to the shared server state (all users/devices).
    if (sharedResetHandler) sharedResetHandler();
  },

  notify(): void {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new Event("stoker_demo_store_changed"));
  },

  subscribe(callback: () => void): () => void {
    if (typeof window === "undefined") return () => {};
    const handler = () => callback();
    window.addEventListener("stoker_demo_store_changed", handler);
    window.addEventListener("storage", handler);
    return () => {
      window.removeEventListener("stoker_demo_store_changed", handler);
      window.removeEventListener("storage", handler);
    };
  },
};


// Shared live sync lives in ./demo-store-sync.ts. It is started once
// from here (this module is imported by every surface — console, field
// app, simulator), and its status helpers are re-exported so existing
// imports from "../demo-store" keep working.
export { getSyncStatus, subscribeSyncStatus } from "./demo-store-sync";
export type { SyncStatus } from "./demo-store-sync";

if (typeof window !== "undefined") {
  startSharedSync();
}
