import fs from 'fs';
import path from 'path';
import pg from 'pg';
import { createInitialPartyState, migratePartyState } from '../data/partySeed.ts';
import type { GenderKey, PartyState, PrivateMessage } from '../types/party.ts';

const { Pool } = pg;

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.join(DATA_DIR, 'party-state.json');
const ADMIN_AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');
const PRIVATE_MESSAGES_FILE = path.join(DATA_DIR, 'private-messages.json');

const STATE_KEY = 'party_state';
const ADMIN_KEY = 'admin_auth';
const PRIVATE_MESSAGES_KEY = 'private_messages';

export interface StoredAdminCredential {
  salt: string;
  hash: string;
  claimedAt: number;
}

export interface StorageStatus {
  storage: 'postgres' | 'file';
  connected: boolean;
}

let pool: pg.Pool | null = null;
let usePostgres = false;
let dbConnected = false;

let pendingState: PartyState | null = null;
let writingState = false;

function normalizeLoadedState(raw: Partial<PartyState>): PartyState {
  const migrated = migratePartyState(raw);
  const genders: GenderKey[] = ['hombre', 'mujer'];
  for (const g of genders) {
    if (migrated.genderQuizzes[g].phase === 'QUESTION') {
      migrated.genderQuizzes[g].phase = 'LOBBY';
      migrated.genderQuizzes[g].questionStartedAt = null;
      migrated.genderQuizzes[g].selections = {};
      migrated.genderQuizzes[g].skippedBy = [];
    }
  }
  if (migrated.preguntadosDuel.phase === 'SPINNING') {
    migrated.preguntadosDuel.phase = 'IDLE';
  }
  return migrated;
}

function getPoolSslConfig(connectionString: string): false | { rejectUnauthorized: boolean } {
  const lower = connectionString.toLowerCase();
  if (
    lower.includes('localhost') ||
    lower.includes('127.0.0.1') ||
    lower.includes('sslmode=disable')
  ) {
    return false;
  }
  return { rejectUnauthorized: false };
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function initPostgresWithRetry(connectionString: string): Promise<pg.Pool> {
  const pgPool = new Pool({
    connectionString,
    ssl: getPoolSslConfig(connectionString),
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  pgPool.on('error', (err) => {
    console.error('Unexpected PostgreSQL pool error:', err);
  });

  let lastErr: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await pgPool.query(`
        CREATE TABLE IF NOT EXISTS party_kv (
          key TEXT PRIMARY KEY,
          value JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      return pgPool;
    } catch (err) {
      lastErr = err;
      console.warn(`PostgreSQL connection attempt ${attempt}/3 failed, retrying...`);
      await sleep(attempt * 1000);
    }
  }
  await pgPool.end().catch(() => {});
  throw lastErr;
}

function loadStateFromFile(): PartyState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as PartyState;
      if (parsed && parsed.config && Array.isArray(parsed.guests)) {
        return normalizeLoadedState(parsed);
      }
    }
  } catch (err) {
    console.warn('Could not load saved party state file, initializing fresh:', err);
  }
  return createInitialPartyState();
}

function saveStateToFile(state: PartyState): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
    fs.renameSync(tmpFile, STATE_FILE);
  } catch (err) {
    console.error('Failed to persist party state file:', err);
  }
}

function loadAdminFromFile(): StoredAdminCredential | null {
  try {
    if (fs.existsSync(ADMIN_AUTH_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ADMIN_AUTH_FILE, 'utf-8')) as StoredAdminCredential;
      if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
        return parsed;
      }
    }
  } catch {
    // Ignore malformed file
  }
  return null;
}

function saveAdminToFile(record: StoredAdminCredential): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${ADMIN_AUTH_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(record, null, 2), 'utf-8');
  fs.renameSync(tmpFile, ADMIN_AUTH_FILE);
}

function loadPrivateMessagesFromFile(): PrivateMessage[] {
  try {
    if (fs.existsSync(PRIVATE_MESSAGES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PRIVATE_MESSAGES_FILE, 'utf-8')) as PrivateMessage[];
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Ignore malformed file
  }
  return [];
}

function savePrivateMessagesToFile(messages: PrivateMessage[]): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${PRIVATE_MESSAGES_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(messages, null, 2), 'utf-8');
    fs.renameSync(tmpFile, PRIVATE_MESSAGES_FILE);
  } catch (err) {
    console.error('Failed to persist private messages file:', err);
  }
}

async function upsertKv(pgPool: pg.Pool, key: string, value: unknown): Promise<void> {
  await pgPool.query(
    `
      INSERT INTO party_kv (key, value, updated_at)
      VALUES ($1, $2::jsonb, NOW())
      ON CONFLICT (key)
      DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();
    `,
    [key, JSON.stringify(value)],
  );
}

async function readKv<T>(pgPool: pg.Pool, key: string): Promise<T | null> {
  const result = await pgPool.query<{ value: T }>('SELECT value FROM party_kv WHERE key = $1 LIMIT 1;', [key]);
  if (result.rows.length === 0) return null;
  return result.rows[0].value;
}

async function flushStateQueue(): Promise<void> {
  if (writingState || !pool || !pendingState) return;
  writingState = true;
  try {
    while (pendingState) {
      const snapshot = pendingState;
      pendingState = null;
      await upsertKv(pool, STATE_KEY, snapshot);
    }
    dbConnected = true;
  } catch (err) {
    dbConnected = false;
    console.error('Failed to persist party state to PostgreSQL:', err);
  } finally {
    writingState = false;
    if (pendingState) {
      void flushStateQueue();
    }
  }
}

export async function initPartyStore(): Promise<{
  state: PartyState;
  adminCredential: StoredAdminCredential | null;
  privateMessages: PrivateMessage[];
}> {
  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  if (databaseUrl) {
    pool = await initPostgresWithRetry(databaseUrl);
    usePostgres = true;
    dbConnected = true;

    const existingState = await readKv<PartyState>(pool, STATE_KEY);
    let initialState: PartyState;
    if (existingState && existingState.config && Array.isArray(existingState.guests)) {
      initialState = normalizeLoadedState(existingState);
    } else {
      initialState = createInitialPartyState();
      await upsertKv(pool, STATE_KEY, initialState);
    }

    const existingAdmin = await readKv<StoredAdminCredential>(pool, ADMIN_KEY);
    const adminCredential =
      existingAdmin && typeof existingAdmin.salt === 'string' && typeof existingAdmin.hash === 'string'
        ? existingAdmin
        : null;

    const existingPriv = await readKv<PrivateMessage[]>(pool, PRIVATE_MESSAGES_KEY);
    const privateMessages = Array.isArray(existingPriv) ? existingPriv : [];

    return { state: initialState, adminCredential, privateMessages };
  }

  usePostgres = false;
  dbConnected = false;
  return {
    state: loadStateFromFile(),
    adminCredential: loadAdminFromFile(),
    privateMessages: loadPrivateMessagesFromFile(),
  };
}

export function scheduleStatePersist(state: PartyState): void {
  if (usePostgres && pool) {
    // Deep-clone snapshot via JSON serialization to avoid mutation races during queued writes
    pendingState = JSON.parse(JSON.stringify(state)) as PartyState;
    void flushStateQueue();
    return;
  }
  saveStateToFile(state);
}

export async function persistAdminCredential(record: StoredAdminCredential): Promise<void> {
  if (usePostgres && pool) {
    await upsertKv(pool, ADMIN_KEY, record);
    return;
  }
  saveAdminToFile(record);
}

export async function persistPrivateMessages(messages: PrivateMessage[]): Promise<void> {
  if (usePostgres && pool) {
    await upsertKv(pool, PRIVATE_MESSAGES_KEY, messages);
    return;
  }
  savePrivateMessagesToFile(messages);
}

export function getStorageStatus(): StorageStatus {
  return {
    storage: usePostgres ? 'postgres' : 'file',
    connected: usePostgres ? dbConnected : true,
  };
}

export async function closePartyStore(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
