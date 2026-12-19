"use client";

// =====================================================================
// Shared live sync for DemoStore (server-backed, client model sb2_*)
// =====================================================================
//
// Muhammad's decision (2026-12-02): everyone must see the same live
// data. All DemoStore business collections are mirrored to the server
// via /api/shared-state (one JSON file server-side). localStorage
// stays as the instant local cache / offline fallback — if the API is
// unreachable, the app behaves exactly as it did before this layer
// existed. The ACTIVE_USER_ID key is personal and is NEVER synced:
// each person keeps their own role view.
//
// How it works:
//  - On load: render instantly from localStorage, then pull the server
//    state and apply it (or seed the server if it has nothing yet).
//  - On any local change (DemoStore.notify): diff localStorage against
//    the last-synced snapshot and PUT only the changed collections.
//  - Every 5s: push any unsent edits, then pull collections whose
//    server version moved. Applying a remote change updates the
//    snapshot first, so it never echoes back as a new local edit.
//  - Per-collection last-write-wins (demo-grade, documented).
//
// This module is kept separate from demo-store.ts so that file stays
// small; the two import each other, which is safe because nothing here
// touches DemoStore/STORAGE_KEYS/INITIAL_* at module-evaluation time —
// everything is computed lazily inside functions.

import {
  DemoStore,
  STORAGE_KEYS,
  __setSharedResetHandler,
  INITIAL_SITES,
  INITIAL_BOILERS,
  INITIAL_VENDORS,
  INITIAL_FUEL_ITEMS,
  INITIAL_FUEL_ENTRIES,
  INITIAL_STEAM_ENTRIES,
  INITIAL_EXPENSES,
  INITIAL_PAYMENTS,
  INITIAL_ACCOUNTS,
  INITIAL_WAREHOUSE_MOVEMENTS,
  INITIAL_STAFF,
  INITIAL_SALARY_RECORDS,
  INITIAL_WORK_ORDERS,
  INITIAL_USERS,
  INITIAL_SETTINGS,
} from "./demo-store";

export type SyncStatus = "live" | "syncing" | "offline";

const SYNC_API = "/api/shared-state";

let _syncedKeys: string[] | null = null;
function syncedKeys(): string[] {
  if (!_syncedKeys) {
    _syncedKeys = Object.values(STORAGE_KEYS).filter(
      (k) => k !== STORAGE_KEYS.ACTIVE_USER_ID
    );
  }
  return _syncedKeys;
}

let _defaults: Record<string, unknown> | null = null;
function syncDefaults(): Record<string, unknown> {
  if (!_defaults) {
    _defaults = {
      [STORAGE_KEYS.SITES]: INITIAL_SITES,
      [STORAGE_KEYS.BOILERS]: INITIAL_BOILERS,
      [STORAGE_KEYS.VENDORS]: INITIAL_VENDORS,
      [STORAGE_KEYS.FUEL_ITEMS]: INITIAL_FUEL_ITEMS,
      [STORAGE_KEYS.FUEL_ENTRIES]: INITIAL_FUEL_ENTRIES,
      [STORAGE_KEYS.STEAM_ENTRIES]: INITIAL_STEAM_ENTRIES,
      [STORAGE_KEYS.EXPENSES]: INITIAL_EXPENSES,
      [STORAGE_KEYS.PAYMENTS]: INITIAL_PAYMENTS,
      [STORAGE_KEYS.ACCOUNTS]: INITIAL_ACCOUNTS,
      [STORAGE_KEYS.WAREHOUSE_MOVEMENTS]: INITIAL_WAREHOUSE_MOVEMENTS,
      [STORAGE_KEYS.STAFF]: INITIAL_STAFF,
      [STORAGE_KEYS.SALARY_RECORDS]: INITIAL_SALARY_RECORDS,
      [STORAGE_KEYS.WORK_ORDERS]: INITIAL_WORK_ORDERS,
      [STORAGE_KEYS.USERS]: INITIAL_USERS,
      [STORAGE_KEYS.SETTINGS]: INITIAL_SETTINGS,
    };
  }
  return _defaults;
}

let syncStatus: SyncStatus = "syncing";
const syncStatusListeners = new Set<(s: SyncStatus) => void>();

function setSyncStatus(next: SyncStatus): void {
  if (next === syncStatus) return;
  syncStatus = next;
  syncStatusListeners.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // listener errors must never break the store
    }
  });
}

export function getSyncStatus(): SyncStatus {
  return syncStatus;
}

export function subscribeSyncStatus(cb: (s: SyncStatus) => void): () => void {
  syncStatusListeners.add(cb);
  return () => {
    syncStatusListeners.delete(cb);
  };
}

// key -> exact JSON string we believe the server currently holds
const lastSynced = new Map<string, string>();
// key -> last known server collection version
const serverVersions = new Map<string, number>();
// keys with a PUT currently in flight (poll must not overwrite these)
const inFlightKeys = new Set<string>();
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let syncStarted = false;

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Collections whose local value differs from the last-synced snapshot. */
function collectDiff(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of syncedKeys()) {
    const current = readLocal(key);
    if (current !== null && current !== lastSynced.get(key)) {
      try {
        out[key] = JSON.parse(current);
      } catch {
        // unparseable local value — skip it rather than corrupt the server
      }
    }
  }
  return out;
}

async function pushNow(keepalive = false): Promise<boolean> {
  const diff = collectDiff();
  const keys = Object.keys(diff);
  if (keys.length === 0) return true;
  keys.forEach((k) => inFlightKeys.add(k));
  setSyncStatus("syncing");
  try {
    const res = await fetch(SYNC_API, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ collections: diff }),
      keepalive,
    });
    if (!res.ok) throw new Error(`PUT ${res.status}`);
    const data = await res.json();
    for (const key of keys) {
      const sent = JSON.stringify(diff[key]);
      // Only mark synced if the local value is still what we sent —
      // a newer local edit must go out on the next cycle.
      if (readLocal(key) === sent) lastSynced.set(key, sent);
      const v = data?.collectionVersions?.[key];
      if (typeof v === "number") serverVersions.set(key, v);
    }
    setSyncStatus("live");
    return true;
  } catch {
    setSyncStatus("offline");
    return false;
  } finally {
    keys.forEach((k) => inFlightKeys.delete(k));
  }
}

function schedulePush(): void {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    void pushNow();
  }, 400);
}

/** Write server collections into localStorage + snapshot, then notify. */
function applyCollections(
  collections: Record<string, unknown>,
  versions: Record<string, number> | undefined,
  notifyIfChanged: boolean
): void {
  let changed = false;
  for (const key of syncedKeys()) {
    if (!(key in collections)) continue;
    const serialized = JSON.stringify(collections[key]);
    if (readLocal(key) !== serialized) {
      try {
        localStorage.setItem(key, serialized);
      } catch {
        // storage full/blocked — snapshot still updates to avoid echo loops
      }
      changed = true;
    }
    // Snapshot BEFORE notify so the diff engine never echoes this back.
    lastSynced.set(key, serialized);
    const v = versions?.[key];
    if (typeof v === "number") serverVersions.set(key, v);
  }
  if (changed && notifyIfChanged) DemoStore.notify();
}

/** Payload for seeding: local values where present, INITIAL_* otherwise. */
function buildSeedPayload(): Record<string, unknown> {
  const defaults = syncDefaults();
  const payload: Record<string, unknown> = {};
  for (const key of syncedKeys()) {
    const local = readLocal(key);
    if (local !== null) {
      try {
        payload[key] = JSON.parse(local);
        continue;
      } catch {
        // fall through to the default
      }
    }
    if (key in defaults) payload[key] = defaults[key];
  }
  return payload;
}

async function seedServer(): Promise<void> {
  const payload = buildSeedPayload();
  const res = await fetch(SYNC_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "seed", collections: payload }),
  });
  if (!res.ok) throw new Error(`seed ${res.status}`);
  const data = await res.json();
  if (data?.seeded) {
    for (const key of Object.keys(payload)) {
      lastSynced.set(key, JSON.stringify(payload[key]));
      const v = data?.collectionVersions?.[key];
      if (typeof v === "number") serverVersions.set(key, v);
    }
  } else {
    // Someone else seeded first — adopt the server's state instead.
    const full = await fetch(SYNC_API, { cache: "no-store" });
    if (!full.ok) throw new Error(`GET ${full.status}`);
    const state = await full.json();
    if (!state?.empty && state.collections) {
      applyCollections(state.collections, state.collectionVersions, true);
    }
  }
}

async function handleServerEmpty(): Promise<void> {
  if (serverVersions.size === 0) {
    // Server has nothing and we never synced — seed it.
    await seedServer();
    return;
  }
  // We had shared state and the server lost it → someone reset it.
  // Adopt the reset locally: restore factory defaults everywhere,
  // then re-seed the server so all clients converge on the same data.
  const defaults = syncDefaults();
  const all: Record<string, unknown> = {};
  for (const key of syncedKeys()) {
    if (key in defaults) all[key] = defaults[key];
  }
  lastSynced.clear();
  serverVersions.clear();
  applyCollections(all, undefined, true);
  await seedServer();
}

async function pollOnce(): Promise<void> {
  // Push first so "unsent local edit" checks below are accurate.
  await pushNow();
  let meta: { empty?: boolean; collectionVersions?: Record<string, number> };
  try {
    const res = await fetch(`${SYNC_API}?meta=1`, { cache: "no-store" });
    if (!res.ok) throw new Error(`meta ${res.status}`);
    meta = await res.json();
  } catch {
    setSyncStatus("offline");
    return;
  }
  if (meta?.empty) {
    try {
      await handleServerEmpty();
      setSyncStatus("live");
    } catch {
      setSyncStatus("offline");
    }
    return;
  }
  setSyncStatus("live");
  const versions = meta.collectionVersions || {};
  const changedKeys = syncedKeys().filter(
    (key) => (versions[key] || 0) > (serverVersions.get(key) || 0)
  );
  if (changedKeys.length === 0) return;
  // Skip keys with unsent local edits or a PUT in flight — local wins
  // for those this cycle; the next poll retries once the push lands.
  const applicable = changedKeys.filter(
    (key) => !inFlightKeys.has(key) && !(key in collectDiff())
  );
  if (applicable.length === 0) return;
  try {
    const res = await fetch(SYNC_API, { cache: "no-store" });
    if (!res.ok) throw new Error(`GET ${res.status}`);
    const state = await res.json();
    if (state?.empty || !state.collections) return;
    const subset: Record<string, unknown> = {};
    for (const key of applicable) {
      if (key in state.collections) subset[key] = state.collections[key];
    }
    applyCollections(subset, state.collectionVersions, true);
  } catch {
    setSyncStatus("offline");
  }
}

async function initSharedSync(): Promise<void> {
  try {
    const res = await fetch(SYNC_API, { cache: "no-store" });
    if (!res.ok) throw new Error(`GET ${res.status}`);
    const state = await res.json();
    if (state?.empty || !state.collections) {
      await seedServer();
    } else {
      applyCollections(state.collections, state.collectionVersions, true);
    }
    setSyncStatus("live");
  } catch {
    setSyncStatus("offline");
  }
  // Poll forever after the first attempt — this is also the recovery
  // path when the API was unreachable at load time.
  setInterval(() => {
    void pollOnce();
  }, 5000);
}

export function startSharedSync(): void {
  if (syncStarted || typeof window === "undefined") return;
  syncStarted = true;

  // Any local store change → debounced push of just the changed keys.
  DemoStore.subscribe(() => schedulePush());

  // Reset must apply for everyone: one atomic server replace
  // (reset + reseed) so a page reload right after can't resurrect
  // the pre-reset state.
  __setSharedResetHandler(() => {
    const payload = buildSeedPayload();
    setSyncStatus("syncing");
    void (async () => {
      try {
        const res = await fetch(SYNC_API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "reset-and-seed", collections: payload }),
          keepalive: true,
        });
        if (!res.ok) throw new Error(`reset-and-seed ${res.status}`);
        const data = await res.json();
        lastSynced.clear();
        serverVersions.clear();
        for (const key of Object.keys(payload)) {
          lastSynced.set(key, JSON.stringify(payload[key]));
          const v = data?.collectionVersions?.[key];
          if (typeof v === "number") serverVersions.set(key, v);
        }
        setSyncStatus("live");
      } catch {
        setSyncStatus("offline");
      }
    })();
  });

  void initSharedSync();
}
