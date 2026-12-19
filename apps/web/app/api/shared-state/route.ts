import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { SHARED_STATE_KEYS } from "../../shared-state-keys";

// Server-shared demo state for Stoker Boilers.
//
// The whole demo state lives in ONE JSON file on this server. Every
// browser running the app syncs its DemoStore collections here (see the
// sync engine in app/demo-store.ts), so when one person adds an expense
// or changes a boiler status, everyone else sees it within seconds.
//
// Allowlist = the client-model sb2_* keys in app/shared-state-keys.ts
// only; anything else a client sends is dropped. A state file holding
// only pre-rework (stoker_demo_*) collections counts as empty, so the
// first client-model browser reseeds cleanly instead of adopting
// stale collections nobody reads anymore.
//
// Demo-grade by design: per-collection last-write-wins, no transactions.
// The file location can be overridden with BOILERS_DATA_FILE; on the VPS
// it points OUTSIDE the deployed code tree so redeploys never wipe it.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface SharedState {
  version: number;
  updatedAt: string;
  collections: Record<string, unknown>;
  collectionVersions: Record<string, number>;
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
  try {
    const raw = await fs.readFile(file, "utf8");
    const state = JSON.parse(raw) as SharedState;
    if (!state || typeof state !== "object" || !state.collections) return null;
    cache = { mtimeMs: stat.mtimeMs, state };
    return state;
  } catch {
    return null;
  }
}

async function writeState(state: SharedState): Promise<void> {
  const file = dataFile();
  await fs.mkdir(path.dirname(file), { recursive: true });
  // Atomic write: temp file + rename, so readers never see a partial file.
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  await fs.writeFile(tmp, JSON.stringify(state), "utf8");
  await fs.rename(tmp, file);
  try {
    const stat = await fs.stat(file);
    cache = { mtimeMs: stat.mtimeMs, state };
  } catch {
    cache = null;
  }
}

function pickCollections(input: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (input && typeof input === "object") {
    for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
      if (ALLOWLIST.has(key) && value !== undefined) out[key] = value;
    }
  }
  return out;
}

/** True when the stored state holds at least one allowlisted collection. */
function hasAllowlisted(state: SharedState | null): state is SharedState {
  if (!state) return false;
  return Object.keys(state.collections).some((key) => ALLOWLIST.has(key));
}

function freshState(collections: Record<string, unknown>): SharedState {
  const collectionVersions: Record<string, number> = {};
  for (const key of Object.keys(collections)) collectionVersions[key] = 1;
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    collections,
    collectionVersions,
  };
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
        updatedAt: state.updatedAt,
        collectionVersions: state.collectionVersions,
      });
    }
    return NextResponse.json(state);
  } catch (err) {
    return NextResponse.json(
      { error: "shared-state read failed", detail: String(err) },
      { status: 500 }
    );
  }
}

// PUT /api/shared-state  { collections: { key: value, ... } }
// Merges ONLY the provided collections (per-collection last-write-wins).
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const incoming = pickCollections(body?.collections);
    const keys = Object.keys(incoming);
    if (keys.length === 0) {
      return NextResponse.json(
        { error: "no valid collections provided" },
        { status: 400 }
      );
    }
    const existing = await readState();
    const state: SharedState = existing ?? freshState({});
    for (const key of keys) {
      state.collections[key] = incoming[key];
      state.collectionVersions[key] = (state.collectionVersions[key] || 0) + 1;
    }
    state.version += 1;
    state.updatedAt = new Date().toISOString();
    await writeState(state);
    return NextResponse.json({
      version: state.version,
      updatedAt: state.updatedAt,
      collectionVersions: state.collectionVersions,
    });
  } catch (err) {
    return NextResponse.json(
      { error: "shared-state write failed", detail: String(err) },
      { status: 500 }
    );
  }
}

// POST /api/shared-state
//   { action: "reset" }                          → delete the state file
//   { action: "seed", collections }              → write only if empty
//   { action: "reset-and-seed", collections }    → atomically replace all
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const action = body?.action;

    if (action === "reset") {
      try {
        await fs.unlink(dataFile());
      } catch {
        // already gone — fine
      }
      cache = null;
      return NextResponse.json({ ok: true, reset: true });
    }

    if (action === "seed" || action === "reset-and-seed") {
      const collections = pickCollections(body?.collections);
      if (action === "seed") {
        const existing = await readState();
        if (hasAllowlisted(existing)) {
          return NextResponse.json({
            ok: true,
            seeded: false,
            version: existing.version,
            collectionVersions: existing.collectionVersions,
          });
        }
      }
      const state = freshState(collections);
      await writeState(state);
      return NextResponse.json({
        ok: true,
        seeded: true,
        version: state.version,
        collectionVersions: state.collectionVersions,
      });
    }

    return NextResponse.json({ error: "unknown action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: "shared-state action failed", detail: String(err) },
      { status: 500 }
    );
  }
}
