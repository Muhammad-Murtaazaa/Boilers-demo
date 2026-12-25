// Single source of truth for the console role matrix (CLIENTMODEL-SPEC).
// Used by the console layout (nav + direct-URL route guard + bell/reset
// visibility) and by GlobalSearch (index filtering), so the two can never
// drift apart. Maintenance and Settings are Admin-only because they appear
// in no other role's list.

import type { Role } from "../../demo-store";

/** Console pages each role may open. Admin: everything. */
export const ROLE_MODULES: Record<Role, string[]> = {
  Admin: [
    "/dashboard",
    "/approvals",
    "/deliveries",
    "/warehouse",
    "/steam",
    "/ledgers",
    "/expenses",
    "/reports",
    "/boilers",
    "/sites",
    "/payroll",
    "/maintenance",
    "/settings",
  ],
  Accounts: [
    "/dashboard",
    "/approvals",
    "/deliveries",
    "/ledgers",
    "/expenses",
    "/reports",
    "/payroll",
  ],
  "Plant Manager": [
    "/dashboard",
    "/deliveries",
    "/warehouse",
    "/steam",
    "/boilers",
    "/sites",
    "/reports",
  ],
  // Foreman works in the field app; in the console he gets the Dashboard
  // plus the Field App link only.
  Foreman: ["/dashboard"],
};

/** True when `role` may open the console page at `href` (exact page href,
 *  e.g. "/approvals"). Unknown roles / no user fail closed. */
export function canAccessPage(role: Role | null | undefined, href: string): boolean {
  if (!role) return false;
  return ROLE_MODULES[role].includes(href);
}

/** Vendor rates/phones and staff salaries/phones are money data: only the
 *  roles that work with ledgers/payroll may see them (e.g. in search). */
export function canSeeMoneyDetails(role: Role | null | undefined): boolean {
  return role === "Admin" || role === "Accounts";
}
