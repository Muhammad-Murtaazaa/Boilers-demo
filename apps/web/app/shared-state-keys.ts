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
//   "sb2_sync_meta_v1" — this device's last-synced snapshot hashes /
//   server versions (see demo-store-sync.ts); per-device bookkeeping,
//   never synced.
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

/** Per-device sync bookkeeping (never synced): snapshot hashes etc. */
export const SYNC_META_STORAGE_KEY = "sb2_sync_meta_v1";

/**
 * The one shared collection that is a plain object, not an array of
 * records. Both the server route and the sync client shape-check
 * collections against this (audit Stream F, F2).
 */
export const SHARED_STATE_SETTINGS_KEY = "sb2_settings_v1";

/**
 * Custom header required on every shared-state WRITE (PUT/POST).
 * A cross-site form / text/plain no-cors fetch cannot set custom
 * headers, so this blocks drive-by wipes of the demo state while
 * keeping GET open for the demo (audit Stream F, F1). It is not
 * authentication — anyone who can read this code can send it.
 */
export const SYNC_WRITE_HEADER = "x-stoker-sync";
export const SYNC_WRITE_HEADER_VALUE = "1";

/**
 * Hard cap on shared-state write bodies, enforced server-side (413).
 * 32MiB (raised from 8MiB, audit S5): receipt photos live inline in
 * collections at up to ~600k chars each, so 8MiB bricked a
 * collection at ~14 max-size photos — every later edit 413'd.
 * Long-term fix is photos in object storage with URLs in records;
 * until then the client pushes per-collection so one oversized
 * collection cannot block the rest, and surfaces 413 persistently.
 */
export const SHARED_STATE_MAX_BODY_BYTES = 32 * 1024 * 1024;

// ---------------------------------------------------------------------
// Conflict merge (shared by the server route and the sync client)
// ---------------------------------------------------------------------
//
// When a push is based on a stale collection version (someone else
// wrote the same collection meanwhile), whole-collection
// last-write-wins silently deletes the other side's new records
// (audit S5: add-vs-approval lost one side and orphaned the
// warehouse stock-in). Instead, array collections union-merge by
// record id: records present on either side survive. Same-id
// conflicts resolve by decision rank first (an office approval /
// rejection / paid marking beats a stale pending copy), then by
// latest updatedAt/approvedAt/createdAt, then the incoming record.
// Deletions still resurrect if they race a conflicting write —
// tombstones are the documented next step, out of demo scope.

const DECISION_RANK: Record<string, number> = {
  approved: 3,
  paid: 3,
  rejected: 2,
  pending: 1,
};

function decisionRank(rec: Record<string, unknown>): number {
  return typeof rec.status === "string" ? DECISION_RANK[rec.status] || 0 : 0;
}

function recordTimestamp(rec: Record<string, unknown>): string {
  for (const field of ["updatedAt", "approvedAt", "createdAt"]) {
    if (typeof rec[field] === "string") return rec[field] as string;
  }
  return "";
}

function conflictWinner(
  incoming: Record<string, unknown>,
  existing: Record<string, unknown>
): Record<string, unknown> {
  const rankDiff = decisionRank(incoming) - decisionRank(existing);
  if (rankDiff !== 0) return rankDiff > 0 ? incoming : existing;
  const tsDiff = recordTimestamp(incoming).localeCompare(
    recordTimestamp(existing)
  );
  if (tsDiff !== 0) return tsDiff > 0 ? incoming : existing;
  return incoming;
}

/**
 * Union-merge two versions of an array collection by record id.
 * `existing` is the server's current copy, `incoming` the writer's.
 * Neither side's added records are ever dropped.
 */
export function mergeCollectionRecords(
  incoming: Record<string, unknown>[],
  existing: Record<string, unknown>[]
): Record<string, unknown>[] {
  const byId = new Map<string, Record<string, unknown>>();
  const noId: Record<string, unknown>[] = [];
  const noIdJson = new Set<string>();
  for (const rec of existing) {
    if (typeof rec.id === "string") byId.set(rec.id, rec);
    else {
      noId.push(rec);
      noIdJson.add(JSON.stringify(rec));
    }
  }
  for (const rec of incoming) {
    if (typeof rec.id === "string") {
      const prev = byId.get(rec.id);
      byId.set(rec.id, prev ? conflictWinner(rec, prev) : rec);
    } else if (!noIdJson.has(JSON.stringify(rec))) {
      noId.push(rec);
      noIdJson.add(JSON.stringify(rec));
    }
  }
  // Existing order first (stable for lists), then incoming-only
  // records in incoming order.
  const merged: Record<string, unknown>[] = [];
  const emitted = new Set<string>();
  for (const rec of existing) {
    if (typeof rec.id === "string" && !emitted.has(rec.id)) {
      merged.push(byId.get(rec.id) as Record<string, unknown>);
      emitted.add(rec.id);
    }
  }
  for (const rec of incoming) {
    if (typeof rec.id === "string" && !emitted.has(rec.id)) {
      merged.push(byId.get(rec.id) as Record<string, unknown>);
      emitted.add(rec.id);
    }
  }
  return [...merged, ...noId];
}
