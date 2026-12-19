// The localStorage keys whose contents are SHARED business data for the
// Stoker Boilers demo (client-model rework, 2026-12-19). Every key here
// is synced to the server (see app/api/shared-state/route.ts and the
// sync engine in app/demo-store-sync.ts) so all users see the same
// live data.
//
// The `sb2_` prefix is new for the client model: stale browsers holding
// the old `stoker_demo_*` collections simply never read them again and
// reseed cleanly under the new keys.
//
// Deliberately NOT in this list:
//   "sb2_active_user_id_v1" — which user/role you are viewing as is
//   personal to your device and is never synced.
export const SHARED_STATE_KEYS: string[] = [
  "sb2_sites_v1",
  "sb2_boilers_v1",
  "sb2_vendors_v1",
  "sb2_fuel_items_v1",
  "sb2_fuel_entries_v1",
  "sb2_steam_entries_v1",
  "sb2_expenses_v1",
  "sb2_payments_v1",
  "sb2_accounts_v1",
  "sb2_warehouse_movements_v1",
  "sb2_staff_v1",
  "sb2_salary_records_v1",
  "sb2_work_orders_v1",
  "sb2_users_v1",
  "sb2_settings_v1",
];

/** Personal (never synced): the user/role this device is viewing as. */
export const ACTIVE_USER_STORAGE_KEY = "sb2_active_user_id_v1";
