import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import {
  SHARED_STATE_KEYS,
  SHARED_STATE_MAX_BODY_BYTES,
  SHARED_STATE_SETTINGS_KEY,
  SYNC_WRITE_HEADER,
  SYNC_WRITE_HEADER_VALUE,
  mergeCollectionRecords,
} from "../../shared-state-keys";

// Server-shared demo state for Stoker Boilers.
//
// The whole demo state lives in ONE JSON file on this server. Every
// browser running the app syncs its DemoStore collections here (see
// the sync engine in app/demo-store-sync.ts), so when one person adds
// an expense or changes a boiler status, everyone else sees it
// within seconds.
//
// Allowlist = the client-model sb2_* keys in app/shared-state-keys.ts
// only; anything else a client sends is dropped. A state file holding
// only pre-rework (stoker_demo_*) collections counts as empty, so the
// first client-model browser reseeds cleanly instead of adopting
// stale collections nobody reads anymore.
//
// Hardening (audit 2026-12-25, Stream C defect 10 + Stream F):
//  - Writes (PUT/POST) require the x-stoker-sync header, so a
//    cross-site text/plain no-cors request cannot wipe the demo.
//    GET stays open (demo). This is NOT authentication.
//  - Write bodies are capped at 32MiB (413; inline receipt photos
//    bricked collections at 8MiB — audit S5) and every allowlisted
//    collection is shape-checked (array of plain objects; settings
//    is a plain object). A malformed collection rejects the whole
//    write with 400 and nothing is written.
//  - Reset propagation (audit S5): collection versions and the
//    global version are MONOTONIC across reset-and-seed (old+1,
//    never back to 1) and every reset bumps a state `epoch`.
//    Clients reconcile on epoch change / version regression and
//    PUTs carrying a stale baseEpoch are rejected 409, so a pending
//    diff can never resurrect pre-reset data. PUT on an empty
//    state is also 409 (no partial 1-of-15 resurrection).
//  - Same-collection conflict (stale baseVersion): array
//    collections union-merge by record id instead of whole-
//    collection overwrite, so add-vs-approval keeps both sides;
//    the merged value is returned to the writer and the conflict
//    is recorded for other clients to surface.
//  - A corrupt state file is logged and moved aside as a
//    `.corrupt-*` backup before anything reseeds over it.
//  - seed / reset-and-seed reject empty or missing collections, so
//    a bad payload can never wipe the state to empty;
//    reset-and-seed must carry every allowlisted collection.
//  - All writes run through an in-process mutex queue and re-read
//    the state inside the lock, so simultaneous PUTs merge
//    per-collection instead of losing a whole collection to a
//    read-modify-write race. Temp files are pid+ms+uuid unique.
//  - Error responses are generic; details go to the server log only.
//
// Demo-grade by design: per-collection writes with union merge on
// conflict, no transactions, no deletion tombstones. The file
// location can be
// overridden with BOILERS_DATA_FILE; on the VPS it points OUTSIDE
// the deployed code tree so redeploys never wipe it.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface SharedState {
  version: number;
  /** Bumped on every reset-and-seed / seed-after-wipe. */
  epoch: number;
  updatedAt: string;
  collections: Record<string, unknown>;
  collectionVersions: Record<string, number>;
  /** Last conflict-merge, so overwritten clients can surface it. */
  lastConflicts?: { keys: string[]; at: string; version: number };
}

function dataFile(): string {
  return (
    process.env.BOILERS_DATA_FILE ||
    path.join(process.cwd(), "data", "shared-state.json")
  );
}

const ALLOWLIST = new Set(SHARED_STATE_KEYS);

// In-memory cache, invalidated by file mtime on every read so multiple
// server processes never serve stale state for long.
let cache: { mtimeMs: number; state: SharedState } | null = null;

async function readState(): Promise<SharedState | null> {
  const file = dataFile();
  let stat;
  try {
    stat = await fs.stat(file);
  } catch {
    cache = null;
    return null;
  }
  if (cache && cache.mtimeMs === stat.mtimeMs) return cache.state;
  let raw: string;
  try {
    raw = await fs.readFile(file, "utf8");
  } catch {
    return null;
  }
  try {
    const state = JSON.parse(raw) as SharedState;
    if (
      !state ||
      typeof state !== "object" ||
      !state.collections ||
      typeof state.collections !== "object" ||
      Array.isArray(state.collections)
    ) {
      throw new Error("state file has no collections object");
    }
    if (!state.collectionVersions || typeof state.collectionVersions !== "object") {
      state.collectionVersions = {};
    }
    if (typeof state.version !== "number") state.version = 0;
    if (typeof state.epoch !== "number") state.epoch = 0;
    cache = { mtimeMs: stat.mtimeMs, state };
    return state;
  } catch (err) {
    // Corrupt state file: NEVER silently reseed over it. Log it and
    // move it aside as a timestamped backup first, so the data is
    // recoverable by hand; only then does the state read as empty.
    const backup = `${file}.corrupt-${Date.now()}-${randomUUID()}`;
    console.error(
      `[shared-state] corrupt state file, backing up to ${backup}:`,
      err
    );
    try {
      await fs.rename(file, backup);
    } catch (renameErr) {
      console.error("[shared-state] corrupt backup rename failed:", renameErr);
    }
    cache = null;
    return null;
  }
}

async function writeState(state: SharedState): Promise<void> {
  const file = dataFile();
  await fs.mkdir(path.dirname(file), { recursive: true });
  // Atomic write: unique temp file + rename, so readers never see a
  // partial file and concurrent writers never share a temp name.
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}-${randomUUID()}`;
  try {
    await fs.writeFile(tmp, JSON.stringify(state), "utf8");
    await fs.rename(tmp, file);
  } catch (err) {
    try {
      await fs.unlink(tmp);
    } catch {
      // temp file may never have been created — fine
    }
    throw err;
  }
  try {
    const stat = await fs.stat(file);
    cache = { mtimeMs: stat.mtimeMs, state };
  } catch {
    cache = null;
  }
}

// In-process write mutex: every PUT/POST read-modify-write runs to
// completion before the next one starts, re-reading state inside
// the lock. Without this, two simultaneous PUTs for different
// collections each merge into their own stale snapshot and the
// later rename silently drops the earlier collection.
let writeQueue: Promise<void> = Promise.resolve();
function withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(fn, fn);
  writeQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Shape-check one collection value: settings must be a plain object,
 * every other collection an array of plain objects. Null, {}, a
 * string, or an array holding non-objects are all rejected — a bad
 * write must never replace good data with a value the client
 * getters would crash on.
 */
function isValidCollectionValue(key: string, value: unknown): boolean {
  if (key === SHARED_STATE_SETTINGS_KEY) return isPlainObject(value);
  return Array.isArray(value) && value.every(isPlainObject);
}

type PickResult =
  | { ok: true; collections: Record<string, unknown> }
  | { ok: false; error: string };

/**
 * Keep only allowlisted collections, rejecting the whole payload if
 * any allowlisted collection is malformed (nothing is written).
 * Non-allowlisted keys are dropped, as before.
 */
function pickCollections(input: unknown): PickResult {
  if (!isPlainObject(input)) {
    return { ok: false, error: "collections must be an object" };
  }
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!ALLOWLIST.has(key)) continue;
    if (!isValidCollectionValue(key, value)) {
      return {
        ok: false,
        error:
          key === SHARED_STATE_SETTINGS_KEY
            ? `collection ${key} must be a plain object`
            : `collection ${key} must be an array of objects`,
      };
    }
    out[key] = value;
  }
  return { ok: true, collections: out };
}

/** True when the stored state holds at least one allowlisted collection. */
function hasAllowlisted(state: SharedState | null): state is SharedState {
  if (!state) return false;
  return Object.keys(state.collections).some((key) => ALLOWLIST.has(key));
}

/**
 * State for seed / reset-and-seed. Versions carry forward
 * monotonically from whatever was there before (old+1 per
 * collection and globally) and the epoch bumps, so open clients
 * always see the reset as "newer" and adopt it — resetting
 * versions to 1 made resets invisible to pollers (audit S5).
 */
function freshState(
  collections: Record<string, unknown>,
  existing?: SharedState | null
): SharedState {
  const collectionVersions: Record<string, number> = {};
  for (const key of Object.keys(collections)) {
    collectionVersions[key] = (existing?.collectionVersions[key] || 0) + 1;
  }
  return {
    version: (existing?.version || 0) + 1,
    epoch: (existing?.epoch || 0) + 1,
    updatedAt: new Date().toISOString(),
    collections,
    collectionVersions,
  };
}

function hasWriteHeader(req: NextRequest): boolean {
  return req.headers.get(SYNC_WRITE_HEADER) === SYNC_WRITE_HEADER_VALUE;
}

type BodyResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; response: NextResponse };

/**
 * Read a write body with the size cap enforced both from the
 * Content-Length header (reject before reading) and from the actual
 * bytes read (chunked / lying clients). 413 with a clear error.
 */
async function readWriteBody(req: NextRequest): Promise<BodyResult> {
  const declared = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(declared) && declared > SHARED_STATE_MAX_BODY_BYTES) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `payload too large (limit ${SHARED_STATE_MAX_BODY_BYTES} bytes)`,
          limitBytes: SHARED_STATE_MAX_BODY_BYTES,
        },
        { status: 413 }
      ),
    };
  }
  const text = await req.text();
  if (Buffer.byteLength(text, "utf8") > SHARED_STATE_MAX_BODY_BYTES) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `payload too large (limit ${SHARED_STATE_MAX_BODY_BYTES} bytes)`,
          limitBytes: SHARED_STATE_MAX_BODY_BYTES,
        },
        { status: 413 }
      ),
    };
  }
  try {
    const parsed: unknown = JSON.parse(text);
    if (!isPlainObject(parsed)) throw new Error("body is not an object");
    return { ok: true, body: parsed };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "request body must be a JSON object" },
        { status: 400 }
      ),
    };
  }
}

function writeForbidden(): NextResponse {
  return NextResponse.json(
    { error: `missing ${SYNC_WRITE_HEADER} header` },
    { status: 403 }
  );
}

function serverError(context: string, err: unknown): NextResponse {
  // Detail (paths, fs errors) stays in the server log; the client
  // only ever sees a generic message.
  console.error(`[shared-state] ${context} failed:`, err);
  return NextResponse.json(
    { error: "shared-state request failed" },
    { status: 500 }
  );
}

// GET /api/shared-state           → full state, or { empty: true }
// GET /api/shared-state?meta=1     → versions only (cheap poll check)
export async function GET(req: NextRequest) {
  try {
    const state = await readState();
    if (!hasAllowlisted(state)) return NextResponse.json({ empty: true });
    if (req.nextUrl.searchParams.get("meta") === "1") {
      return NextResponse.json({
        version: state.version,
        epoch: state.epoch,
        updatedAt: state.updatedAt,
        collectionVersions: state.collectionVersions,
        lastConflicts: state.lastConflicts ?? null,
      });
    }
    return NextResponse.json(state);
  } catch (err) {
    return serverError("read", err);
  }
}

// PUT /api/shared-state  { collections: { key: value, ... },
//                         baseVersions?: { key: number, ... },
//                         baseEpoch?: number }
// Merges ONLY the provided collections. Guards (audit S5):
//  - Empty state → 409 { code: "empty" }: a pending diff must not
//    recreate a partial 1-of-15 state on a wiped server; the
//    client runs seed/reset adoption instead.
//  - Stale baseEpoch (a reset happened since the client synced)
//    → 409 { code: "reset" }, nothing written: pending diffs
//    never resurrect pre-reset data.
//  - Stale baseVersion for an array collection → union-merge by
//    record id with the server copy (add-vs-approval keeps both
//    sides; approved beats stale pending). The key is reported in
//    `conflicts`, the merged value in `mergedCollections`, and the
//    conflict is recorded in state.lastConflicts for other
//    clients. Settings (plain object) stays last-write-wins.
export async function PUT(req: NextRequest) {
  if (!hasWriteHeader(req)) return writeForbidden();
  try {
    const parsed = await readWriteBody(req);
    if (!parsed.ok) return parsed.response;
    const picked = pickCollections(parsed.body.collections);
    if (!picked.ok) {
      return NextResponse.json({ error: picked.error }, { status: 400 });
    }
    const incoming = picked.collections;
    const keys = Object.keys(incoming);
    if (keys.length === 0) {
      return NextResponse.json(
        { error: "no valid collections provided" },
        { status: 400 }
      );
    }
    const baseVersions = isPlainObject(parsed.body.baseVersions)
      ? parsed.body.baseVersions
      : {};
    const baseEpoch =
      typeof parsed.body.baseEpoch === "number" ? parsed.body.baseEpoch : null;
    return await withWriteLock(async () => {
      // Re-read inside the lock: this snapshot includes every write
      // that landed while this request was queued.
      const existing = await readState();
      if (!hasAllowlisted(existing)) {
        return NextResponse.json(
          {
            error: "shared state is empty; seed or adopt reset first",
            code: "empty",
            epoch: 0,
          },
          { status: 409 }
        );
      }
      const state: SharedState = existing;
      if (baseEpoch !== null && baseEpoch !== state.epoch) {
        return NextResponse.json(
          {
            error: "shared state was reset since this client synced",
            code: "reset",
            epoch: state.epoch,
          },
          { status: 409 }
        );
      }
      const conflicts: string[] = [];
      const mergedCollections: Record<string, unknown> = {};
      for (const key of keys) {
        const base = baseVersions[key];
        const current = state.collectionVersions[key] || 0;
        const conflicted = typeof base === "number" && base !== current;
        if (conflicted) conflicts.push(key);
        const incomingValue = incoming[key];
        const existingValue = state.collections[key];
        if (
          conflicted &&
          Array.isArray(incomingValue) &&
          Array.isArray(existingValue) &&
          isValidCollectionValue(key, existingValue)
        ) {
          const merged = mergeCollectionRecords(
            incomingValue as Record<string, unknown>[],
            existingValue as Record<string, unknown>[]
          );
          state.collections[key] = merged;
          mergedCollections[key] = merged;
        } else {
          state.collections[key] = incomingValue;
        }
        state.collectionVersions[key] = current + 1;
      }
      state.version += 1;
      state.updatedAt = new Date().toISOString();
      if (conflicts.length > 0) {
        state.lastConflicts = {
          keys: conflicts,
          at: state.updatedAt,
          version: state.version,
        };
      }
      await writeState(state);
      return NextResponse.json({
        version: state.version,
        epoch: state.epoch,
        updatedAt: state.updatedAt,
        collectionVersions: state.collectionVersions,
        conflicts,
        mergedCollections,
      });
    });
  } catch (err) {
    return serverError("write", err);
  }
}

// POST /api/shared-state
//   { action: "reset" }                          → delete the state file
//   { action: "seed", collections }              → write only if empty
//   { action: "reset-and-seed", collections }    → atomically replace all
// seed / reset-and-seed reject empty or missing collections (and
// reset-and-seed requires every allowlisted collection) so a bad
// payload can never wipe the shared state to empty/partial.
export async function POST(req: NextRequest) {
  if (!hasWriteHeader(req)) return writeForbidden();
  try {
    const parsed = await readWriteBody(req);
    if (!parsed.ok) return parsed.response;
    const action = parsed.body.action;

    if (action === "reset") {
      return await withWriteLock(async () => {
        try {
          await fs.unlink(dataFile());
        } catch {
          // already gone — fine
        }
        cache = null;
        return NextResponse.json({ ok: true, reset: true });
      });
    }

    if (action === "seed" || action === "reset-and-seed") {
      const picked = pickCollections(parsed.body.collections);
      if (!picked.ok) {
        return NextResponse.json({ error: picked.error }, { status: 400 });
      }
      const collections = picked.collections;
      const keys = Object.keys(collections);
      if (keys.length === 0) {
        return NextResponse.json(
          { error: "no valid collections provided" },
          { status: 400 }
        );
      }
      if (action === "reset-and-seed") {
        const missing = SHARED_STATE_KEYS.filter((key) => !(key in collections));
        if (missing.length > 0) {
          return NextResponse.json(
            {
              error: `reset-and-seed requires every collection; missing: ${missing.join(", ")}`,
            },
            { status: 400 }
          );
        }
      }
      return await withWriteLock(async () => {
        const existing = await readState();
        if (action === "seed" && hasAllowlisted(existing)) {
          return NextResponse.json({
            ok: true,
            seeded: false,
            version: existing.version,
            epoch: existing.epoch,
            collectionVersions: existing.collectionVersions,
          });
        }
        // Monotonic versions + epoch bump across the reset, even
        // when seeding over a pre-rework/corrupt-replaced file.
        const state = freshState(collections, existing);
        await writeState(state);
        return NextResponse.json({
          ok: true,
          seeded: true,
          version: state.version,
          epoch: state.epoch,
          collectionVersions: state.collectionVersions,
        });
      });
    }

    return NextResponse.json({ error: "unknown action" }, { status: 400 });
  } catch (err) {
    return serverError("action", err);
  }
}
