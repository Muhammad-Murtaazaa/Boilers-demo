"use client";

// =====================================================================
// Shared live sync for DemoStore (server-backed, client model sb2_*)
// =====================================================================
//
// Muhammad's decision (2026-12-02): everyone must see the same live
// data. All DemoStore business collections are mirrored to the server
// via /api/shared-state (one JSON file server-side). localStorage
// stays as the instant local cache / offline fallback. The
// ACTIVE_USER_ID key is personal and is NEVER synced: each person
// keeps their own role view. The sync-meta key (snapshot hashes) is
// per-device bookkeeping and is never synced either.
//
// Audit 2026-12-25 (Stream C defects 7-10, Stream F) — no silent loss:
//  - The last-synced snapshot is PERSISTED as per-collection hashes
//    (sb2_sync_meta_v1), so on reopen the engine can tell "local has
//    unsynced offline entries" (hash differs from snapshot) from
//    "local is clean, server moved" (hash matches). Init pushes
//    dirty collections BEFORE pulling clean ones; a pull never
//    overwrites a dirty local collection. Legacy devices with no
//    snapshot yet union-merge array collections by record id once
//    (server wins per record, local-only records are kept+pushed),
//    and a local value still equal to the factory seed is treated
//    as clean, never pushed over real server data.
//  - pagehide / visibilitychange-hidden flushes the pending diff
//    with fetch keepalive when the payload fits the browser's
//    ~64KB keepalive limit; larger payloads still attempt a normal
//    fetch, and anything unsent stays dirty in localStorage+meta
//    so the next open pushes it (the real safety net).
//  - localStorage quota failures are captured (see
//    installStorageFailureCapture): the intended value is held in
//    memory and pushed to the server, status shows "storage-full"
//    instead of claiming success, and a collection whose local
//    write failed is marked stale — its stale local copy is never
//    pushed back over the server, and the snapshot hash/version
//    are NOT advanced for it, so the pull retries.
//  - The pill is honest: "live" only when no unsynced diff remains
//    and the last cycle succeeded. A failed PUT keeps the status
//    offline/pending even if the meta GET succeeds.
//  - Pulled collections are shape-checked; a malformed collection
//    is skipped (local/seed fallback kept) instead of crashing
//    getters, and blocks "live" until a valid copy arrives.
//  - Writes carry the x-stoker-sync header (server requires it).
//
// Audit S5 + Stream E follow-ups:
//  - Reset propagates to open clients: server versions are
//    monotonic across reset and every reset bumps an epoch kept in
//    sync meta. Poll checks meta BEFORE pushing; epoch change or
//    version regression adopts the reset (dirty local discarded
//    with a visible notice, never resurrected), and PUTs carry
//    baseEpoch so the server 409s a pre-reset diff.
//  - Same-collection add-vs-approval no longer loses a side: the
//    server union-merges by record id on base-version conflict
//    (approved beats stale pending) and returns the merged value;
//    other clients surface the recorded conflict via meta.
//  - Photo brick: cap raised to 32MiB and pushes go
//    per-collection, so one oversized collection 413s alone with
//    a persistent error instead of blocking every diff forever.
//    Long-term: photos to object storage, URLs in records.
//  - Quota-captured values also persist to IndexedDB, so
//    quota+offline+close no longer loses the entry; detail
//    .memoryOnly lets the UI warn while it is unsynced.
//  - A malformed LOCAL collection is repaired from the server
//    (or seed fallback) instead of crashing store getters; sync
//    never applies a malformed server collection (FA10 owns the
//    store readCollection contract).
//  - All fetches time out (15s reads / 30s writes) so a hung
//    request cannot wedge the poll loop.
// Deletions racing a conflicting write can still resurrect
// (no tombstones) — documented demo-grade residual.
//
// This module is kept separate from demo-store.ts so that file stays
// small; the two import each other, which is safe because nothing
// here touches DemoStore/STORAGE_KEYS/INITIAL_* at module-evaluation
// time — everything is computed lazily inside functions.

import {
  DemoStore,
  STORAGE_KEYS,
  __setSharedResetHandler,
  __clearMemoryFallback,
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
import {
  SHARED_STATE_SETTINGS_KEY,
  SYNC_META_STORAGE_KEY,
  SYNC_WRITE_HEADER,
  SYNC_WRITE_HEADER_VALUE,
  mergeCollectionRecords,
} from "./shared-state-keys";

export type SyncStatus =
  | "live"
  | "syncing"
  | "pending"
  | "offline"
  | "storage-full";

export interface SyncDetail {
  status: SyncStatus;
  /** Collections with local changes not yet confirmed on the server. */
  pendingCount: number;
  pendingKeys: string[];
  /** Phone storage full: local copy is stale / held in memory only. */
  storageFull: boolean;
  /**
   * An entry exists only in memory/IndexedDB (localStorage write
   * failed) and has not reached the server yet: closing the app
   * before sync risks losing it — the UI must warn, not celebrate.
   */
  memoryOnly: boolean;
  /** Last push was refused 413: photos/entries too large to sync. */
  payloadTooLarge: boolean;
  lastError: string | null;
  /** One-line user-facing notice (reset adopted, merge, repair). */
  notice: string | null;
  lastSyncedAt: string | null;
  /** Collections merged after a concurrent-write conflict. */
  conflicts: string[];
}

const SYNC_API = "/api/shared-state";
const WRITE_HEADERS: Record<string, string> = {
  "Content-Type": "application/json",
  [SYNC_WRITE_HEADER]: SYNC_WRITE_HEADER_VALUE,
};
// Browsers cap keepalive request bodies at ~64KB; above that the
// fetch is rejected outright, so only use keepalive when it fits.
const KEEPALIVE_MAX_BYTES = 60_000;
// A pull that failed on quota/malformed data retries at most this
// often on the 5s poll (manual refresh always retries at once).
const PULL_RETRY_MS = 30_000;

let _syncedKeys: string[] | null = null;
function syncedKeys(): string[] {
  if (!_syncedKeys) {
    // Every shared collection; ACTIVE_USER_ID is personal, never synced.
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

const _defaultSerialized = new Map<string, string>();
function defaultSerialized(key: string): string | null {
  let cached = _defaultSerialized.get(key);
  if (cached === undefined) {
    const defaults = syncDefaults();
    if (!(key in defaults)) return null;
    cached = JSON.stringify(defaults[key]);
    _defaultSerialized.set(key, cached);
  }
  return cached;
}

// ---------------------------------------------------------------------
// Small pure helpers
// ---------------------------------------------------------------------

/** cyrb53-style hash + length; enough to detect "changed since sync". */
function hashString(s: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${s.length}:${(h2 >>> 0).toString(36)}:${(h1 >>> 0).toString(36)}`;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Settings is a plain object; every other collection is records[]. */
function isValidCollectionValue(key: string, value: unknown): boolean {
  if (key === SHARED_STATE_SETTINGS_KEY) return isPlainObject(value);
  return Array.isArray(value) && value.every(isPlainObject);
}

/**
 * One-time legacy merge (no snapshot on this device): union by
 * record id via the shared conflict merge (approved beats stale
 * pending), local-only records kept. Deletions made locally before
 * the snapshot existed can resurrect once — accepted, one-time.
 */
function unionMergeById(
  local: Record<string, unknown>[],
  server: Record<string, unknown>[]
): Record<string, unknown>[] {
  return mergeCollectionRecords(local, server);
}

/** Fetch with a hard timeout so a hung request cannot wedge sync. */
async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 15_000
): Promise<Response> {
  if (typeof AbortController === "undefined") return fetch(url, init);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------
// Sync state
// ---------------------------------------------------------------------

// key -> hash of the exact JSON string we believe the server holds
const syncedHashes = new Map<string, string>();
// key -> last known server collection version
const serverVersions = new Map<string, number>();
// keys whose localStorage copy is STALE (server is ahead; the local
// write failed on quota or local was reset to seed). Never push the
// local copy for these; pull instead.
const staleKeys = new Set<string>();
// key -> intended value whose localStorage write FAILED (quota).
// Held in memory so it can still be pushed to the server.
const memoryPending = new Map<string, string>();
// keys with a PUT currently in flight (poll must not overwrite these)
const inFlightCounts = new Map<string, number>();

let storageFull = false;
let reconciled = false; // first successful server reconciliation done
let initFailed = false;
let reconciling = false;
let pushingCount = 0;
let manualSyncing = false;
let resetPending = false;
let resetInFlight = false; // reset POST running: pushes suppressed
let resetSettled: Promise<boolean> | null = null;
let pullBlocked = false; // a pulled collection was malformed / unwritable
let pullRetryAfter = 0;
let lastPushError: string | null = null;
let lastCycleError: string | null = null;
let lastPullError: string | null = null;
let lastSyncedAt: string | null = null;
let lastConflicts: string[] = [];
let syncNotice: string | null = null;
let payloadTooLarge = false;
// Server reset epoch we last reconciled against (null = unknown,
// legacy meta). A different epoch on the server means a reset
// happened: adopt it, never push pre-reset diffs over it.
let serverEpoch: number | null = null;
let epochFromMeta = false;
let seenConflictVersion = 0;
let ownConflictVersion = 0;
let needsAdopt = false; // a PUT 409'd on reset/empty: adopt via poll
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let pushPromise: Promise<boolean> | null = null;
let pushQueued = false;
let pollPromise: Promise<void> | null = null;
let reconcilePromise: Promise<void> | null = null;
let syncStarted = false;
let applyingRemote = false;
let metaLoaded = false;

function loadMeta(): void {
  if (metaLoaded) return;
  metaLoaded = true;
  try {
    const raw = localStorage.getItem(SYNC_META_STORAGE_KEY);
    if (!raw) return;
    const meta: unknown = JSON.parse(raw);
    if (!isPlainObject(meta)) return;
    if (isPlainObject(meta.hashes)) {
      for (const [k, v] of Object.entries(meta.hashes)) {
        if (typeof v === "string" && syncedKeys().includes(k)) {
          syncedHashes.set(k, v);
        }
      }
    }
    if (isPlainObject(meta.versions)) {
      for (const [k, v] of Object.entries(meta.versions)) {
        if (typeof v === "number" && syncedKeys().includes(k)) {
          serverVersions.set(k, v);
        }
      }
    }
    if (Array.isArray(meta.staleKeys)) {
      for (const k of meta.staleKeys) {
        if (typeof k === "string" && syncedKeys().includes(k)) staleKeys.add(k);
      }
    }
    if (meta.storageFull === true) storageFull = true;
    if (typeof meta.epoch === "number") {
      serverEpoch = meta.epoch;
      epochFromMeta = true;
    }
    if (typeof meta.seenConflictVersion === "number") {
      seenConflictVersion = meta.seenConflictVersion;
    }
    if (meta.payloadTooLarge === true) payloadTooLarge = true;
    if (typeof meta.lastPushError === "string") lastPushError = meta.lastPushError;
  } catch {
    // unreadable meta = legacy device; init union-merges instead
  }
}

function saveMeta(): void {
  try {
    localStorage.setItem(
      SYNC_META_STORAGE_KEY,
      JSON.stringify({
        hashes: Object.fromEntries(syncedHashes),
        versions: Object.fromEntries(serverVersions),
        staleKeys: [...staleKeys],
        storageFull,
        epoch: serverEpoch,
        seenConflictVersion,
        payloadTooLarge,
        lastPushError,
      })
    );
  } catch {
    // Even the tiny meta write failed: storage really is full.
    storageFull = true;
  }
}

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** The value sync should treat as current: memory capture wins. */
function readEffective(key: string): string | null {
  return memoryPending.get(key) ?? readLocal(key);
}

function maybeClearStorageFull(): void {
  if (storageFull && memoryPending.size === 0 && staleKeys.size === 0) {
    storageFull = false;
    saveMeta();
  }
}

// ---------------------------------------------------------------------
// IndexedDB persistence for quota-captured values (audit S5 S22)
// ---------------------------------------------------------------------
// A value whose localStorage write failed lives in memoryPending;
// closing the app before it syncs used to lose it. Mirror it to
// IndexedDB (separate quota from localStorage) and restore on the
// next open, where reconcile pushes it. Best-effort: private-mode
// browsers without IDB keep the memoryOnly warning behaviour.

const IDB_NAME = "sb2-sync-pending";
const IDB_STORE = "pending";

function idbOpen(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function idbWrite(op: (store: IDBObjectStore) => void): void {
  void idbOpen().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      op(tx.objectStore(IDB_STORE));
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      db.close();
    }
  });
}

function idbPersistPending(key: string, value: string): void {
  idbWrite((store) => store.put(value, key));
}

function idbDeletePending(key: string): void {
  idbWrite((store) => store.delete(key));
}

function idbClearPending(): void {
  idbWrite((store) => store.clear());
}

async function idbRestorePending(): Promise<void> {
  const db = await idbOpen();
  if (!db) return;
  const entries = await new Promise<[string, string][]>((resolve) => {
    try {
      const store = db.transaction(IDB_STORE, "readonly").objectStore(IDB_STORE);
      const keysReq = store.getAllKeys();
      const valsReq = store.getAll();
      let keys: IDBValidKey[] | null = null;
      let vals: unknown[] | null = null;
      const done = () => {
        if (keys && vals) {
          resolve(
            keys
              .map((k, i) => [String(k), vals?.[i]] as [string, unknown])
              .filter((e): e is [string, string] => typeof e[1] === "string")
          );
        }
      };
      keysReq.onsuccess = () => {
        keys = keysReq.result;
        done();
      };
      valsReq.onsuccess = () => {
        vals = valsReq.result;
        done();
      };
      keysReq.onerror = () => resolve([]);
      valsReq.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
  db.close();
  for (const [key, value] of entries) {
    if (!syncedKeys().includes(key)) continue;
    if (readLocal(key) === value) {
      idbDeletePending(key);
      continue;
    }
    memoryPending.set(key, value);
    staleKeys.delete(key);
    storageFull = true;
  }
  if (entries.length > 0) {
    saveMeta();
    refreshStatus();
    if (reconciled && pendingKeys().length > 0) schedulePush();
  }
}

// Validity cache keyed by content hash so status checks do not
// re-parse photo-heavy collections on every refresh.
const validityCache = new Map<string, { hash: string; valid: boolean }>();

/**
 * True when the effective local copy is unparseable / wrong shape.
 * Such a collection must be REPAIRED from the server (or seed
 * fallback), never pushed and never left for store getters to
 * crash on (Stream E3). Sync never applies a malformed server
 * collection either — see applyCollections.
 */
function isLocalMalformed(key: string): boolean {
  const current = readEffective(key);
  if (current === null) return false;
  const hash = hashString(current);
  const cached = validityCache.get(key);
  if (cached && cached.hash === hash) return !cached.valid;
  let valid = false;
  try {
    valid = isValidCollectionValue(key, JSON.parse(current) as unknown);
  } catch {
    valid = false;
  }
  validityCache.set(key, { hash, valid });
  return !valid;
}

function malformedLocalKeys(): string[] {
  return syncedKeys().filter((key) => isLocalMalformed(key));
}

/**
 * Collections whose effective local value differs from the last
 * synced snapshot and therefore still owe the server a push.
 * Stale keys (server ahead, local copy old) are NOT pending — the
 * stale copy must never be pushed. A local array collection back at
 * factory-seed value while a snapshot exists means local storage
 * was cleared/reseeded, not a deliberate edit (except mid-reset),
 * so it is treated as stale, not pending.
 */
function pendingKeys(): string[] {
  const out: string[] = [];
  for (const key of syncedKeys()) {
    if (staleKeys.has(key) && !memoryPending.has(key)) continue;
    const current = readEffective(key);
    if (current === null) continue;
    const synced = syncedHashes.get(key);
    if (synced !== undefined && hashString(current) === synced) continue;
    if (
      synced === undefined &&
      !memoryPending.has(key) &&
      current === defaultSerialized(key)
    ) {
      continue; // untouched seed on a fresh/legacy device — clean
    }
    if (
      synced !== undefined &&
      !resetPending &&
      !memoryPending.has(key) &&
      key !== SHARED_STATE_SETTINGS_KEY &&
      current === defaultSerialized(key)
    ) {
      continue; // reseeded locally; pull will restore (see collectDiff)
    }
    if (isLocalMalformed(key)) continue; // repair via pull, never push
    out.push(key);
  }
  return out;
}

interface DiffResult {
  diff: Record<string, unknown>;
  malformed: string[];
}

/** Parse + shape-check the pending collections ready for PUT. */
function collectDiff(): DiffResult {
  const diff: Record<string, unknown> = {};
  const malformed: string[] = [];
  const pending = new Set(pendingKeys());
  for (const key of syncedKeys()) {
    // Local fell back to factory seed while we hold a snapshot:
    // mark stale so the next pull restores it instead of the seed
    // being pushed over real server data.
    const local = readLocal(key);
    if (
      !resetPending &&
      !memoryPending.has(key) &&
      key !== SHARED_STATE_SETTINGS_KEY &&
      syncedHashes.has(key) &&
      local !== null &&
      local === defaultSerialized(key) &&
      hashString(local) !== syncedHashes.get(key)
    ) {
      if (!staleKeys.has(key)) {
        staleKeys.add(key);
        saveMeta();
      }
      continue;
    }
    if (!pending.has(key)) continue;
    const current = readEffective(key);
    if (current === null) continue;
    try {
      const parsed: unknown = JSON.parse(current);
      if (!isValidCollectionValue(key, parsed)) {
        malformed.push(key);
        continue;
      }
      diff[key] = parsed;
    } catch {
      malformed.push(key);
    }
  }
  return { diff, malformed };
}

// ---------------------------------------------------------------------
// Status (honest pill) + detail
// ---------------------------------------------------------------------

let syncStatus: SyncStatus = "syncing";
const syncStatusListeners = new Set<(s: SyncStatus) => void>();
const syncDetailListeners = new Set<(d: SyncDetail) => void>();
let lastDetailSignature = "";

function computeStatus(): SyncStatus {
  loadMeta();
  const pending = pendingKeys();
  if (
    storageFull &&
    (memoryPending.size > 0 || staleKeys.size > 0 || pending.length > 0)
  ) {
    return "storage-full";
  }
  if (reconciling || pushingCount > 0 || manualSyncing) return "syncing";
  if (pending.length > 0) {
    return lastPushError || lastCycleError ? "offline" : "pending";
  }
  if (pullBlocked || malformedLocalKeys().length > 0) return "pending";
  if (lastCycleError) return "offline";
  if (!reconciled) return initFailed ? "offline" : "syncing";
  return "live";
}

export function getSyncStatus(): SyncStatus {
  return syncStatus;
}

export function getSyncDetail(): SyncDetail {
  loadMeta();
  const pending = pendingKeys();
  const malformed = malformedLocalKeys();
  return {
    status: syncStatus,
    pendingCount: pending.length,
    pendingKeys: pending,
    storageFull,
    memoryOnly: memoryPending.size > 0,
    payloadTooLarge,
    lastError:
      lastPushError ||
      lastCycleError ||
      lastPullError ||
      (malformed.length > 0
        ? `phone copy of ${malformed.join(", ")} is damaged; repairing from office copy`
        : null),
    notice: syncNotice,
    lastSyncedAt,
    conflicts: [...lastConflicts],
  };
}

/**
 * Field forms must call this before accepting a new photo entry:
 * when storage is full / a payload already 413'd, another photo
 * only deepens the brick. Returns a user-facing reason or null.
 * (Form-side wiring is owned by the field-app agents; sync owns
 * the signal.)
 */
export function photoEntryBlockReason(): string | null {
  const detail = getSyncDetail();
  if (detail.payloadTooLarge) {
    return "Photos ki wajah se sync ruk gaya hai — pehle purani photo entries sync/delete karein, phir nayi photo lagayein.";
  }
  if (detail.storageFull || detail.memoryOnly) {
    return "Phone storage full hai — pehle jagah khali karein aur sync mukammal honay dein, phir photo wali entry karein.";
  }
  return null;
}

/**
 * Resolves true once an in-flight shared reset has persisted on
 * the server (false if it failed / none running). Layout must
 * await this before reloading after Reset Demo, instead of racing
 * the reset POST + debounced PUT (Stream E5).
 */
export function awaitSharedReset(): Promise<boolean> {
  return resetSettled ?? Promise.resolve(false);
}

function refreshStatus(): void {
  const next = computeStatus();
  const detail = getSyncDetail();
  const signature = JSON.stringify({ ...detail, status: next });
  if (next === syncStatus && signature === lastDetailSignature) return;
  syncStatus = next;
  lastDetailSignature = signature;
  syncStatusListeners.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // listener errors must never break the store
    }
  });
  const finalDetail = getSyncDetail();
  syncDetailListeners.forEach((cb) => {
    try {
      cb(finalDetail);
    } catch {
      // listener errors must never break the store
    }
  });
}

export function subscribeSyncStatus(cb: (s: SyncStatus) => void): () => void {
  syncStatusListeners.add(cb);
  return () => {
    syncStatusListeners.delete(cb);
  };
}

export function subscribeSyncDetail(cb: (d: SyncDetail) => void): () => void {
  syncDetailListeners.add(cb);
  return () => {
    syncDetailListeners.delete(cb);
  };
}

// ---------------------------------------------------------------------
// Push
// ---------------------------------------------------------------------

async function pushInternal(
  overrideDiff: Record<string, unknown> | undefined,
  keepaliveRequested: boolean
): Promise<boolean> {
  let diff: Record<string, unknown>;
  if (overrideDiff) {
    diff = overrideDiff;
  } else {
    diff = collectDiff().diff;
  }
  if (malformedLocalKeys().length > 0 && !pollPromise) {
    // Damaged phone copy: repair from the server via a poll cycle
    // instead of trying (and failing) to push it.
    queueMicrotask(() => void pollOnce());
  }
  const keys = Object.keys(diff);
  if (keys.length === 0) {
    if (pendingKeys().length === 0) {
      lastPushError = null;
      payloadTooLarge = false;
    }
    refreshStatus();
    return pendingKeys().length === 0;
  }
  keys.forEach((k) => inFlightCounts.set(k, (inFlightCounts.get(k) || 0) + 1));
  pushingCount += 1;
  refreshStatus();
  let saw413 = false;
  let sawFailure = false;
  const mergedToApply: Record<string, unknown> = {};
  const mergedVersions: Record<string, number> = {};
  try {
    // Per-collection PUTs (audit S5 photo brick): one oversized
    // collection 413s alone instead of head-of-line blocking the
    // whole diff. The pagehide flush keeps a single keepalive PUT.
    const subsets: Record<string, unknown>[] = keepaliveRequested
      ? [diff]
      : keys.map((key) => ({ [key]: diff[key] }));
    for (const subset of subsets) {
      const subsetKeys = Object.keys(subset);
      const baseVersions: Record<string, number> = {};
      for (const key of subsetKeys) baseVersions[key] = serverVersions.get(key) || 0;
      const body = JSON.stringify({
        collections: subset,
        baseVersions,
        ...(serverEpoch !== null ? { baseEpoch: serverEpoch } : {}),
      });
      let res: Response;
      try {
        res = await fetchWithTimeout(
          SYNC_API,
          {
            method: "PUT",
            headers: WRITE_HEADERS,
            body,
            keepalive: keepaliveRequested && body.length <= KEEPALIVE_MAX_BYTES,
          },
          30_000
        );
      } catch {
        sawFailure = true;
        lastPushError = "could not reach the server";
        continue;
      }
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        sawFailure = true;
        if (res.status === 409) {
          // Reset/empty on the server: stop pushing, adopt via
          // poll (meta-first). Nothing was written server-side.
          needsAdopt = true;
          lastPushError =
            isPlainObject(data) && data.code === "reset"
              ? "office ne data reset kar diya hai; naya data load ho raha hai"
              : "server data khali hai; dobara setup ho raha hai";
          break;
        }
        if (res.status === 413) {
          saw413 = true;
          lastPushError =
            "photos/entries bohat bari hain, sync nahi ho raha — entries phone par save hain, purani photo entries delete karein ya office se rabta karein";
        } else {
          lastPushError = `server refused the sync (HTTP ${res.status})`;
        }
        continue;
      }
      const versions =
        isPlainObject(data) && isPlainObject(data.collectionVersions)
          ? data.collectionVersions
          : {};
      if (isPlainObject(data) && typeof data.epoch === "number") {
        serverEpoch = data.epoch;
      }
      const conflicts =
        isPlainObject(data) && Array.isArray(data.conflicts)
          ? data.conflicts.filter((c): c is string => typeof c === "string")
          : [];
      if (conflicts.length > 0) {
        lastConflicts = conflicts;
        if (isPlainObject(data) && typeof data.version === "number") {
          ownConflictVersion = data.version;
          seenConflictVersion = Math.max(seenConflictVersion, data.version);
        }
        syncNotice =
          "Ek hi waqt mein office se bhi tabdeeli hui thi — dono entries mehfooz rakh kar merge kar diya gaya hai.";
      }
      if (isPlainObject(data) && isPlainObject(data.mergedCollections)) {
        for (const [k, v] of Object.entries(data.mergedCollections)) {
          mergedToApply[k] = v;
        }
      }
      for (const key of subsetKeys) {
        const sent = JSON.stringify(subset[key]);
        const effective = readEffective(key);
        // Only mark synced if the current value is still what we
        // sent; a newer local edit must go out on the next cycle.
        if (
          effective === sent ||
          (effective === null && sent === defaultSerialized(key))
        ) {
          syncedHashes.set(key, hashString(sent));
          if (readLocal(key) === sent || effective === null) {
            staleKeys.delete(key);
            memoryPending.delete(key);
          } else {
            // Server has it, phone copy is stale (quota). Never
            // push the stale copy back; pull restores it later.
            staleKeys.add(key);
            memoryPending.delete(key);
            storageFull = true;
          }
          idbDeletePending(key);
        }
        const v = versions[key];
        if (typeof v === "number") {
          serverVersions.set(key, v);
          mergedVersions[key] = v;
        }
      }
      lastSyncedAt = new Date().toISOString();
    }
    payloadTooLarge = saw413;
    if (!sawFailure) lastPushError = null;
    return !sawFailure;
  } finally {
    keys.forEach((k) => {
      const n = (inFlightCounts.get(k) || 1) - 1;
      if (n <= 0) inFlightCounts.delete(k);
      else inFlightCounts.set(k, n);
    });
    pushingCount -= 1;
    if (resetPending && pendingKeys().length === 0) resetPending = false;
    saveMeta();
    maybeClearStorageFull();
    // Converge local with any server-side conflict merge so the
    // other side's records appear here too (guard inside refuses
    // to overwrite a newer dirty edit made during the PUT).
    if (Object.keys(mergedToApply).length > 0) {
      applyCollections(mergedToApply, mergedVersions, { notify: true });
    }
    refreshStatus();
    if (needsAdopt && !pollPromise) {
      queueMicrotask(() => void pollOnce());
    }
  }
}

function pushNow(keepaliveRequested = false): Promise<boolean> {
  if (resetInFlight) {
    // A shared reset POST is running; a debounced PUT racing it
    // could resurrect pre-reset collections (Stream E5).
    return Promise.resolve(false);
  }
  if (!reconciled) {
    // Never push before the first reconciliation: without knowing
    // the server state we could overwrite it with a stale local
    // copy. The dirty diff stays put and reconcile pushes it.
    refreshStatus();
    return Promise.resolve(false);
  }
  if (pushPromise && !keepaliveRequested) {
    pushQueued = true;
    return pushPromise;
  }
  const run = pushInternal(undefined, keepaliveRequested);
  if (!keepaliveRequested) {
    pushPromise = run;
    void run.finally(() => {
      if (pushPromise === run) pushPromise = null;
      if (pushQueued) {
        pushQueued = false;
        if (pendingKeys().length > 0) schedulePush();
      }
    });
  }
  return run;
}

function schedulePush(): void {
  if (resetInFlight) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    void pushNow();
  }, 400);
}

/** Closing/hiding inside the debounce must not lose the entry. */
function flushOnHide(): void {
  if (resetInFlight) return;
  if (pushTimer) {
    clearTimeout(pushTimer);
    pushTimer = null;
  }
  saveMeta();
  // Keepalive when it fits; a larger payload still attempts a plain
  // fetch (visibility-hidden usually survives), and anything unsent
  // remains dirty for the next open's init push.
  void pushNow(true);
}

// ---------------------------------------------------------------------
// Pull / apply
// ---------------------------------------------------------------------

interface ApplyResult {
  changed: boolean;
  failed: string[];
  malformed: string[];
}

/**
 * Write server collections into localStorage + snapshot, then notify.
 * Safety rules: malformed values are skipped (local kept); a dirty
 * local collection is never overwritten (unless force, used only
 * for an explicit reset adoption); a quota-failed write does NOT
 * advance the snapshot hash or server version, so the stale local
 * copy can never be pushed over the server and the pull retries.
 */
function applyCollections(
  collections: Record<string, unknown>,
  versions: Record<string, number> | undefined,
  options: { force?: boolean; notify?: boolean } = {}
): ApplyResult {
  let changed = false;
  const failed: string[] = [];
  const malformed: string[] = [];
  applyingRemote = true;
  try {
    for (const key of syncedKeys()) {
      if (!(key in collections)) continue;
      const value = collections[key];
      if (!isValidCollectionValue(key, value)) {
        malformed.push(key);
        pullBlocked = true;
        lastPullError = `server copy of ${key} is malformed; keeping the phone copy`;
        continue;
      }
      const serialized = JSON.stringify(value);
      const effective = readEffective(key);
      if (
        !options.force &&
        effective !== null &&
        effective !== serialized &&
        !staleKeys.has(key) &&
        !isLocalMalformed(key) &&
        hashString(effective) !== syncedHashes.get(key) &&
        !(
          syncedHashes.get(key) === undefined &&
          effective === defaultSerialized(key)
        )
      ) {
        // Local has unsynced changes — local wins this cycle and
        // the push path sends it. Never silently overwrite. A
        // malformed local copy is the exception: it is repaired
        // from the server so getters never crash on it (E3).
        continue;
      }
      if (readLocal(key) === serialized) {
        syncedHashes.set(key, hashString(serialized));
        staleKeys.delete(key);
        memoryPending.delete(key);
        __clearMemoryFallback(key);
        const v = versions?.[key];
        if (typeof v === "number") serverVersions.set(key, v);
        continue;
      }
      try {
        localStorage.setItem(key, serialized);
      } catch {
        storageFull = true;
        staleKeys.add(key);
        failed.push(key);
        pullBlocked = true;
        lastPullError =
          "phone storage is full; the office copy could not be saved on this phone";
        // Snapshot hash + version deliberately NOT updated.
        continue;
      }
      syncedHashes.set(key, hashString(serialized));
      staleKeys.delete(key);
      memoryPending.delete(key);
      __clearMemoryFallback(key);
      idbDeletePending(key);
      const v = versions?.[key];
      if (typeof v === "number") serverVersions.set(key, v);
      changed = true;
    }
  } finally {
    applyingRemote = false;
  }
  if (failed.length > 0 || malformed.length > 0) {
    pullRetryAfter = Date.now() + PULL_RETRY_MS;
  }
  saveMeta();
  maybeClearStorageFull();
  refreshStatus();
  if (changed && options.notify) DemoStore.notify();
  return { changed, failed, malformed };
}

/** Payload for seeding: valid local values where present, seed otherwise. */
function buildSeedPayload(): Record<string, unknown> {
  const defaults = syncDefaults();
  const payload: Record<string, unknown> = {};
  for (const key of syncedKeys()) {
    const local = readEffective(key);
    if (local !== null) {
      try {
        const parsed: unknown = JSON.parse(local);
        if (isValidCollectionValue(key, parsed)) {
          payload[key] = parsed;
          continue;
        }
      } catch {
        // fall through to the default
      }
    }
    if (key in defaults) payload[key] = defaults[key];
  }
  return payload;
}

function adoptPushedPayload(
  payload: Record<string, unknown>,
  versions: Record<string, number>
): void {
  for (const key of Object.keys(payload)) {
    const sent = JSON.stringify(payload[key]);
    syncedHashes.set(key, hashString(sent));
    if (readLocal(key) === sent) {
      staleKeys.delete(key);
      memoryPending.delete(key);
    } else if (readEffective(key) === sent) {
      staleKeys.add(key);
      memoryPending.delete(key);
      storageFull = true;
    }
    const v = versions[key];
    if (typeof v === "number") serverVersions.set(key, v);
  }
  lastSyncedAt = new Date().toISOString();
  saveMeta();
  maybeClearStorageFull();
}

async function seedServer(): Promise<void> {
  const payload = buildSeedPayload();
  const res = await fetchWithTimeout(
    SYNC_API,
    {
      method: "POST",
      headers: WRITE_HEADERS,
      body: JSON.stringify({ action: "seed", collections: payload }),
    },
    30_000
  );
  if (!res.ok) throw new Error(`seed ${res.status}`);
  const data: unknown = await res.json().catch(() => null);
  if (isPlainObject(data) && data.seeded) {
    reconciled = true;
    if (typeof data.epoch === "number") serverEpoch = data.epoch;
    adoptPushedPayload(
      payload,
      isPlainObject(data.collectionVersions)
        ? (data.collectionVersions as Record<string, number>)
        : {}
    );
  } else {
    // Someone else seeded first — reconcile against their state
    // (dirty local collections still push; clean ones pull).
    const full = await fetchWithTimeout(SYNC_API, { cache: "no-store" });
    if (!full.ok) throw new Error(`GET ${full.status}`);
    const state: unknown = await full.json();
    if (isPlainObject(state) && !state.empty && isPlainObject(state.collections)) {
      await reconcileWithState(state);
    }
  }
}

async function handleServerEmpty(): Promise<void> {
  if (syncedHashes.size === 0 && !reconciled) {
    // Server has nothing and we never synced — seed it from local
    // (this also carries any offline entries made before first sync).
    await seedServer();
    return;
  }
  // We had shared state and the server lost it → someone reset it.
  // Adopt the reset locally: restore factory defaults everywhere,
  // then re-seed the server so all clients converge. An explicit
  // reset wins over unsynced local edits on other devices.
  const defaults = syncDefaults();
  const all: Record<string, unknown> = {};
  for (const key of syncedKeys()) {
    if (key in defaults) all[key] = defaults[key];
  }
  const discarded = pendingKeys();
  syncedHashes.clear();
  serverVersions.clear();
  staleKeys.clear();
  memoryPending.clear();
  idbClearPending();
  pullBlocked = false;
  lastPullError = null;
  needsAdopt = false;
  if (discarded.length > 0) {
    lastConflicts = discarded;
    syncNotice =
      "Office ne data reset kar diya hai — is phone ki unsynced entries hata di gayi hain.";
  }
  reconciled = true;
  applyCollections(all, undefined, { force: true, notify: true });
  await seedServer();
}

// ---------------------------------------------------------------------
// Reconciliation (init + recovery)
// ---------------------------------------------------------------------

/**
 * Classify every collection against the server snapshot, push the
 * dirty ones first, then pull the clean ones. This is the fix for
 * "offline entry lost on reopen": local state is compared with the
 * persisted snapshot hash before anything is overwritten.
 */
async function reconcileWithState(state: Record<string, unknown>): Promise<void> {
  const collections = isPlainObject(state.collections) ? state.collections : {};
  const versions = isPlainObject(state.collectionVersions)
    ? (state.collectionVersions as Record<string, number>)
    : {};
  const pushCandidates: Record<string, unknown> = {};
  const pullSubset: Record<string, unknown> = {};
  // Seed-fallback repairs for collections malformed on BOTH sides:
  // applied without advancing the server version, so the pull
  // retries once the server copy is fixed.
  const fallbackSubset: Record<string, unknown> = {};
  let sawMalformedServer = false;
  if (typeof state.epoch === "number") serverEpoch = state.epoch;
  else if (serverEpoch === null) serverEpoch = 0;

  for (const key of syncedKeys()) {
    const local = readEffective(key);
    const syncedHash = syncedHashes.get(key);
    const localDirty =
      local !== null &&
      (memoryPending.has(key) ||
        (syncedHash !== undefined && hashString(local) !== syncedHash) ||
        (syncedHash === undefined && local !== defaultSerialized(key)));

    if (!(key in collections)) {
      // Server is missing this collection entirely: complete it
      // from local (or seed) instead of leaving a hole.
      if (local !== null && !isLocalMalformed(key)) {
        try {
          const parsed: unknown = JSON.parse(local);
          if (isValidCollectionValue(key, parsed)) pushCandidates[key] = parsed;
        } catch {
          lastPullError = `local data for ${key} is malformed and cannot sync`;
        }
      } else if (local !== null) {
        // Malformed local + missing server: seed both sides so
        // getters stop crashing and the hole is completed.
        const defaults = syncDefaults();
        if (key in defaults) {
          pushCandidates[key] = defaults[key];
          fallbackSubset[key] = defaults[key];
        }
      } else {
        const defaults = syncDefaults();
        if (key in defaults) pushCandidates[key] = defaults[key];
      }
      continue;
    }

    const serverValue = collections[key];
    if (!isValidCollectionValue(key, serverValue)) {
      sawMalformedServer = true;
      lastPullError = `server copy of ${key} is malformed; keeping the phone copy`;
      // A good dirty local copy repairs the server; a clean local
      // copy is kept and "live" stays blocked until the server is
      // fixed. Hash/version are not advanced either way.
      if (local !== null && isLocalMalformed(key)) {
        // Malformed on both sides: seed fallback locally so the
        // app keeps working; server copy untouched, live blocked.
        const defaults = syncDefaults();
        if (key in defaults) fallbackSubset[key] = defaults[key];
      } else if (localDirty && local !== null) {
        try {
          const parsed: unknown = JSON.parse(local);
          if (isValidCollectionValue(key, parsed)) pushCandidates[key] = parsed;
        } catch {
          // keep local, surface via lastPullError
        }
      }
      continue;
    }

    const serverSerialized = JSON.stringify(serverValue);
    if (local !== null && isLocalMalformed(key)) {
      // Damaged phone copy, good office copy: repair by pull.
      pullSubset[key] = serverValue;
      syncNotice = "Phone par kharab data office copy se theek kar diya gaya hai.";
    } else if (local === null) {
      pullSubset[key] = serverValue;
    } else if (local === serverSerialized) {
      syncedHashes.set(key, hashString(serverSerialized));
      if (readLocal(key) === serverSerialized) {
        staleKeys.delete(key);
        memoryPending.delete(key);
      } else {
        staleKeys.add(key);
        memoryPending.delete(key);
        storageFull = true;
      }
      const v = versions[key];
      if (typeof v === "number") serverVersions.set(key, v);
    } else if (staleKeys.has(key) && !memoryPending.has(key)) {
      pullSubset[key] = serverValue; // server ahead; overwrite stale local
    } else if (syncedHash !== undefined && hashString(local) === syncedHash) {
      pullSubset[key] = serverValue; // clean local, server moved
    } else if (syncedHash !== undefined) {
      // Dirty local vs snapshot: local wins per-collection, pushed
      // before any pull so the offline entry reaches the office.
      try {
        const parsed: unknown = JSON.parse(local);
        if (isValidCollectionValue(key, parsed)) {
          pushCandidates[key] = parsed;
        } else {
          lastPullError = `local data for ${key} is malformed and cannot sync`;
        }
      } catch {
        lastPullError = `local data for ${key} is malformed and cannot sync`;
      }
    } else if (local === defaultSerialized(key)) {
      pullSubset[key] = serverValue; // untouched seed, server is real
    } else if (Array.isArray(serverValue)) {
      // Legacy device, no snapshot: union-merge by record id once.
      let merged: Record<string, unknown>[] | null = null;
      try {
        const parsedLocal: unknown = JSON.parse(local);
        if (isValidCollectionValue(key, parsedLocal) && Array.isArray(parsedLocal)) {
          merged = unionMergeById(
            parsedLocal as Record<string, unknown>[],
            serverValue as Record<string, unknown>[]
          );
        }
      } catch {
        merged = null;
      }
      if (merged === null) {
        pullSubset[key] = serverValue;
      } else if (JSON.stringify(merged) === serverSerialized) {
        pullSubset[key] = serverValue;
      } else {
        const mergedSerialized = JSON.stringify(merged);
        try {
          localStorage.setItem(key, mergedSerialized);
          __clearMemoryFallback(key);
        } catch {
          memoryPending.set(key, mergedSerialized);
          idbPersistPending(key, mergedSerialized);
          storageFull = true;
        }
        pushCandidates[key] = merged;
      }
    } else {
      // Legacy settings object differing from server: office copy
      // wins once; from now on the snapshot hash governs.
      pullSubset[key] = serverValue;
    }
  }

  reconciled = true;
  pullBlocked = sawMalformedServer;
  if (!sawMalformedServer) lastPullError = null;
  saveMeta();

  // Push dirty first, then pull clean. An entry created during the
  // push makes its collection dirty again; applyCollections refuses
  // to overwrite dirty keys, and the trailing schedulePush sends it.
  if (Object.keys(pushCandidates).length > 0) {
    await pushInternal(pushCandidates, false);
  }
  if (Object.keys(pullSubset).length > 0) {
    applyCollections(pullSubset, versions, { notify: true });
  }
  if (Object.keys(fallbackSubset).length > 0) {
    applyCollections(fallbackSubset, undefined, { notify: true });
    pullBlocked = true;
    pullRetryAfter = Date.now() + PULL_RETRY_MS;
  }
  refreshStatus();
  if (pendingKeys().length > 0) schedulePush();
}

/**
 * Adopt a server reset wholesale: epoch changed or versions
 * regressed, so local state (including unsynced diffs) belongs to
 * the pre-reset world and must not resurrect over it. Discarded
 * pending collections are surfaced, never silent.
 */
function adoptServerReset(state: Record<string, unknown>): void {
  const collections = isPlainObject(state.collections) ? state.collections : {};
  const versions = isPlainObject(state.collectionVersions)
    ? (state.collectionVersions as Record<string, number>)
    : {};
  const discarded = pendingKeys();
  memoryPending.clear();
  idbClearPending();
  staleKeys.clear();
  pullBlocked = false;
  lastPullError = null;
  lastPushError = null;
  payloadTooLarge = false;
  needsAdopt = false;
  if (typeof state.epoch === "number") serverEpoch = state.epoch;
  const defaults = syncDefaults();
  const all: Record<string, unknown> = {};
  for (const key of syncedKeys()) {
    if (key in collections && isValidCollectionValue(key, collections[key])) {
      all[key] = collections[key];
    } else if (key in defaults) {
      all[key] = defaults[key];
    }
  }
  reconciled = true;
  applyCollections(all, versions, { force: true, notify: true });
  if (discarded.length > 0) {
    lastConflicts = discarded;
    syncNotice =
      "Office ne data reset kar diya hai — is phone ki unsynced entries hata di gayi hain.";
  } else {
    syncNotice = "Office ne data reset kar diya hai; naya data load ho gaya hai.";
  }
  saveMeta();
  refreshStatus();
}

function epochOrRegression(
  epoch: unknown,
  versions: Record<string, number>
): boolean {
  if (
    (epochFromMeta || reconciled) &&
    serverEpoch !== null &&
    typeof epoch === "number" &&
    epoch !== serverEpoch
  ) {
    return true;
  }
  return syncedKeys().some(
    (key) => (versions[key] || 0) < (serverVersions.get(key) || 0)
  );
}

async function reconcile(): Promise<void> {
  if (reconcilePromise) return reconcilePromise;
  reconcilePromise = (async () => {
    reconciling = true;
    refreshStatus();
    try {
      const res = await fetchWithTimeout(SYNC_API, { cache: "no-store" });
      if (!res.ok) throw new Error(`GET ${res.status}`);
      const state: unknown = await res.json();
      if (!isPlainObject(state) || state.empty || !isPlainObject(state.collections)) {
        await handleServerEmpty();
      } else if (
        epochOrRegression(
          state.epoch,
          isPlainObject(state.collectionVersions)
            ? (state.collectionVersions as Record<string, number>)
            : {}
        )
      ) {
        // Reset while this device was closed: adopt, don't push
        // pre-reset diffs over it.
        adoptServerReset(state);
      } else {
        await reconcileWithState(state);
      }
      initFailed = false;
      lastCycleError = null;
    } catch {
      initFailed = true;
      lastCycleError = "could not reach the server";
    } finally {
      reconciling = false;
      reconcilePromise = null;
      saveMeta();
      refreshStatus();
    }
  })();
  return reconcilePromise;
}

// ---------------------------------------------------------------------
// Poll + manual refresh
// ---------------------------------------------------------------------

async function pollOnce(manual = false): Promise<void> {
  if (pollPromise) return pollPromise;
  pollPromise = (async () => {
    try {
      if (!reconciled) {
        await reconcile();
        return;
      }
      // Meta BEFORE push (audit S5): pushing first into a wiped
      // server recreated a partial state, and pushing over a
      // reset resurrected pre-reset collections. Check empty /
      // epoch / regression / missing collections first.
      let meta: Record<string, unknown>;
      try {
        const res = await fetchWithTimeout(`${SYNC_API}?meta=1`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`meta ${res.status}`);
        const parsed: unknown = await res.json();
        meta = isPlainObject(parsed) ? parsed : {};
      } catch {
        lastCycleError = "could not reach the server";
        refreshStatus();
        return;
      }
      lastCycleError = null;
      if (meta.empty) {
        try {
          await handleServerEmpty();
        } catch {
          lastCycleError = "could not reach the server";
        }
        refreshStatus();
        return;
      }
      const versions = isPlainObject(meta.collectionVersions)
        ? (meta.collectionVersions as Record<string, number>)
        : {};

      // Surface conflict merges other clients caused (the victim
      // of an overwrite/merge is told, not left guessing).
      if (isPlainObject(meta.lastConflicts)) {
        const lc = meta.lastConflicts;
        if (
          typeof lc.version === "number" &&
          lc.version > seenConflictVersion &&
          lc.version !== ownConflictVersion &&
          Array.isArray(lc.keys)
        ) {
          seenConflictVersion = lc.version;
          lastConflicts = lc.keys.filter(
            (k): k is string => typeof k === "string"
          );
          syncNotice =
            "Ek hi waqt mein doosri jagah se bhi tabdeeli hui thi — dono entries mehfooz rakh kar merge kar diya gaya hai.";
          saveMeta();
        }
      }

      const missingKeys = syncedKeys().filter((key) => !(key in versions));
      if (epochOrRegression(meta.epoch, versions) || missingKeys.length > 0) {
        // Reset adoption, or complete a partial state: full
        // reconcile decides push-vs-pull per collection; epoch /
        // regression forces wholesale adoption.
        try {
          const res = await fetchWithTimeout(SYNC_API, { cache: "no-store" });
          if (!res.ok) throw new Error(`GET ${res.status}`);
          const state: unknown = await res.json();
          if (
            !isPlainObject(state) ||
            state.empty ||
            !isPlainObject(state.collections)
          ) {
            await handleServerEmpty();
          } else if (epochOrRegression(state.epoch, versions)) {
            adoptServerReset(state);
          } else {
            await reconcileWithState(state);
          }
        } catch {
          lastCycleError = "could not reach the server";
        }
        refreshStatus();
        return;
      }

      await pushNow();
      if (needsAdopt) {
        // PUT 409'd (reset/empty raced us): adopt now.
        needsAdopt = false;
        try {
          const res = await fetchWithTimeout(SYNC_API, { cache: "no-store" });
          if (!res.ok) throw new Error(`GET ${res.status}`);
          const state: unknown = await res.json();
          if (
            !isPlainObject(state) ||
            state.empty ||
            !isPlainObject(state.collections)
          ) {
            await handleServerEmpty();
          } else {
            adoptServerReset(state);
          }
        } catch {
          lastCycleError = "could not reach the server";
        }
        refreshStatus();
        return;
      }
      if (pendingKeys().length === 0 && !payloadTooLarge) lastPushError = null;

      const pending = new Set(pendingKeys());
      const changedKeys = syncedKeys().filter(
        (key) =>
          (versions[key] || 0) > (serverVersions.get(key) || 0) ||
          staleKeys.has(key) ||
          isLocalMalformed(key)
      );
      // Skip keys with unsent local edits or a PUT in flight — local
      // wins for those this cycle; the next poll retries. Malformed
      // local keys are not pending, so they repair here.
      const applicable = changedKeys.filter(
        (key) => !inFlightCounts.has(key) && !pending.has(key)
      );
      const retryBlockedPull =
        pullBlocked && (manual || Date.now() >= pullRetryAfter);
      if (applicable.length === 0 && !retryBlockedPull) {
        refreshStatus();
        return;
      }
      if (!manual && Date.now() < pullRetryAfter && applicable.length > 0) {
        // Last pull failed on quota/malformed; don't re-download
        // the full state every 5s. Manual refresh bypasses this.
        refreshStatus();
        return;
      }
      try {
        const res = await fetchWithTimeout(SYNC_API, { cache: "no-store" });
        if (!res.ok) throw new Error(`GET ${res.status}`);
        const state: unknown = await res.json();
        if (!isPlainObject(state) || state.empty || !isPlainObject(state.collections)) {
          await handleServerEmpty();
          refreshStatus();
          return;
        }
        if (retryBlockedPull && applicable.length === 0) {
          await reconcileWithState(state);
          refreshStatus();
          return;
        }
        const subset: Record<string, unknown> = {};
        for (const key of applicable) {
          if (key in state.collections) subset[key] = state.collections[key];
        }
        pullBlocked = false;
        lastPullError = null;
        const applied = applyCollections(
          subset,
          isPlainObject(state.collectionVersions)
            ? (state.collectionVersions as Record<string, number>)
            : undefined,
          { notify: true }
        );
        if (
          applied.failed.length === 0 &&
          applicable.some((key) => staleKeys.has(key))
        ) {
          pullRetryAfter = Date.now() + PULL_RETRY_MS;
        }
      } catch {
        lastCycleError = "could not reach the server";
      }
      refreshStatus();
    } finally {
      pollPromise = null;
    }
  })();
  return pollPromise;
}

/**
 * Force a full push+pull cycle now (the field sync page's refresh
 * button). Waits for any in-flight cycle, then runs a fresh one so
 * the tap always causes real network work.
 */
export async function forceSyncNow(): Promise<SyncDetail> {
  manualSyncing = true;
  refreshStatus();
  try {
    if (pollPromise) await pollPromise;
    pullRetryAfter = 0;
    await pollOnce(true);
  } finally {
    manualSyncing = false;
    refreshStatus();
  }
  return getSyncDetail();
}

// ---------------------------------------------------------------------
// Quota capture
// ---------------------------------------------------------------------

/**
 * demo-store.ts storageSet() swallows quota errors into an
 * in-memory fallback that sync cannot see (fix-agent-1 owns that
 * file; the exact store hook still needed is noted in the audit
 * report). Until then, sync detects the failure at the source:
 * wrapping Storage.prototype.setItem lets us capture the intended
 * value for shared collections, push it to the server from memory,
 * and surface "storage-full" instead of silently claiming success.
 * The original error is always rethrown, so store behaviour is
 * unchanged. Writes sync itself makes while applying remote data
 * are excluded (applyCollections handles its own failures).
 */
function installStorageFailureCapture(): void {
  if (typeof Storage === "undefined") return;
  const proto = Storage.prototype as Storage & {
    __stokerSyncCapture?: boolean;
  };
  if (proto.__stokerSyncCapture) return;
  const original = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key: string, value: string): void {
    try {
      original.call(this, key, value);
    } catch (err) {
      if (!applyingRemote && syncedKeys().includes(key)) {
        memoryPending.set(key, String(value));
        idbPersistPending(key, String(value));
        staleKeys.delete(key);
        storageFull = true;
        saveMeta();
        refreshStatus();
        schedulePush();
      }
      throw err;
    }
    if (!applyingRemote && syncedKeys().includes(key)) {
      // A write that used to fail now lands: local is authoritative
      // again for this collection.
      if (memoryPending.has(key) || staleKeys.has(key)) {
        memoryPending.delete(key);
        __clearMemoryFallback(key);
        idbDeletePending(key);
        staleKeys.delete(key);
        saveMeta();
        maybeClearStorageFull();
        refreshStatus();
      }
    }
  };
  proto.__stokerSyncCapture = true;
}

// ---------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------

export function startSharedSync(): void {
  if (syncStarted || typeof window === "undefined") return;
  syncStarted = true;
  loadMeta();
  installStorageFailureCapture();
  refreshStatus();

  // Any local store change → honest pending status at once, then a
  // debounced push of just the changed keys.
  DemoStore.subscribe(() => {
    refreshStatus();
    schedulePush();
  });

  // Closing/hiding inside the 400ms debounce must not lose entries.
  window.addEventListener("pagehide", flushOnHide);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushOnHide();
  });
  window.addEventListener("online", () => {
    void pollOnce();
  });

  // Reset must apply for everyone: one atomic server replace
  // (reset + reseed) so a page reload right after can't resurrect
  // the pre-reset state.
  __setSharedResetHandler(() => {
    const payload = buildSeedPayload();
    resetPending = true;
    resetInFlight = true;
    if (pushTimer) {
      clearTimeout(pushTimer);
      pushTimer = null;
    }
    refreshStatus();
    resetSettled = (async (): Promise<boolean> => {
      try {
        const body = JSON.stringify({
          action: "reset-and-seed",
          collections: payload,
        });
        // Conditional keepalive: Chrome rejects keepalive bodies
        // over ~64KiB (the seed payload is ~80KB), so only use it
        // when it fits; layout awaits awaitSharedReset() before
        // reloading instead of racing this POST (Stream E5).
        const res = await fetchWithTimeout(
          SYNC_API,
          {
            method: "POST",
            headers: WRITE_HEADERS,
            body,
            keepalive: body.length <= KEEPALIVE_MAX_BYTES,
          },
          30_000
        );
        if (!res.ok) throw new Error(`reset-and-seed ${res.status}`);
        const data: unknown = await res.json().catch(() => null);
        syncedHashes.clear();
        serverVersions.clear();
        staleKeys.clear();
        pullBlocked = false;
        lastPullError = null;
        lastPushError = null;
        payloadTooLarge = false;
        reconciled = true;
        if (isPlainObject(data) && typeof data.epoch === "number") {
          serverEpoch = data.epoch;
        }
        adoptPushedPayload(
          payload,
          isPlainObject(data) && isPlainObject(data.collectionVersions)
            ? (data.collectionVersions as Record<string, number>)
            : {}
        );
        idbClearPending();
        resetPending = false;
        return true;
      } catch {
        // Reset stays pending locally; the poll's per-collection
        // push of the default values converges the server instead.
        lastPushError = "reset could not reach the server yet";
        return false;
      } finally {
        resetInFlight = false;
        refreshStatus();
        if (resetPending) schedulePush();
      }
    })();
  });

  // Restore any quota-captured values from IndexedDB first, then
  // reconcile (which pushes them before pulling anything).
  void (async () => {
    await idbRestorePending();
    await reconcile();
  })();
  // Poll forever after the first attempt — this is also the recovery
  // path when the API was unreachable at load time.
  setInterval(() => {
    void pollOnce();
  }, 5000);
}
