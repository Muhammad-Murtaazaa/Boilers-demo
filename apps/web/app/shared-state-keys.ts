// The localStorage keys whose contents are SHARED business data for the
// Stoker Boilers demo. Every key here is synced to the server (see
// app/api/shared-state/route.ts and the sync engine at the bottom of
// app/demo-store.ts) so all users see the same live data.
//
// Deliberately NOT in this list:
//   "stoker_demo_active_user_id_pkr_v1" — which user/role you are viewing
//   as is personal to your device and is never synced.
export const SHARED_STATE_KEYS: string[] = [
  "stoker_demo_boilers_pkr_v1",
  "stoker_demo_staff_pkr_v1",
  "stoker_demo_expenses_pkr_v1",
  "stoker_demo_work_orders_pkr_v1",
  "stoker_demo_pm_schedules_pkr_v1",
  "stoker_demo_suppliers_pkr_v1",
  "stoker_demo_purchase_orders_pkr_v1",
  "stoker_demo_invoices_pkr_v1",
  "stoker_demo_water_tests_pkr_v1",
  "stoker_demo_inventory_pkr_v1",
  "stoker_demo_stock_categories_pkr_v1",
  "stoker_demo_stock_units_pkr_v1",
  "stoker_demo_stock_movements_pkr_v1",
  "stoker_demo_steam_records_pkr_v1",
  "stoker_demo_vouchers_pkr_v1",
  "stoker_demo_salaries_pkr_v1",
  "stoker_demo_month_end_pkr_v1",
  "stoker_demo_users_pkr_v1",
  "stoker_demo_permissions_pkr_v1",
  "stoker_demo_fuel_dispatches_pkr_v2",
  "stoker_demo_journal_entries_pkr_v2",
  "stoker_demo_ledger_accounts_pkr_v2",
  "stoker_demo_report_snapshots_pkr_v1",
  "stoker_demo_cash_floats_pkr_v1",
  "stoker_demo_operational_settings_pkr_v1",
  "stoker_demo_vendor_payments_pkr_v1",
  "stoker_demo_client_settings_pkr_v1",
];
