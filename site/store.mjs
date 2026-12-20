// D1 persistence for Gauntlet. Runs on Cloudflare D1 and on the Node SQLite adapter used in tests.

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS counters (key TEXT PRIMARY KEY, value INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    label TEXT NOT NULL,
    loadout TEXT NOT NULL,
    profile_json TEXT NOT NULL,
    defenses_json TEXT NOT NULL,
    summary_json TEXT NOT NULL,
    results_json TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_runs_created ON runs(created_at)`,
  `CREATE TABLE IF NOT EXISTS play_sessions (
    session_id TEXT PRIMARY KEY,
    updated_at TEXT NOT NULL,
    state_json TEXT NOT NULL
  )`
];

function parseJson(value, fallback = null) {
  if (typeof value !== 'string' || !value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export async function ensureStore(env) {
  const db = env.DB;
  if (!db) throw new Error('D1 binding DB is missing.');
  for (const statement of SCHEMA) {
    await db.prepare(statement).run();
  }
}

export async function getCounter(db, key) {
  const row = await db.prepare('SELECT value FROM counters WHERE key = ?').bind(key).first();
  return row ? Number(row.value) : 0;
}

export async function incrementCounter(db, key, amount = 1) {
  const result = await db
    .prepare(
      'INSERT INTO counters (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = value + ? RETURNING value'
    )
    .bind(key, amount, amount)
    .all();
  const first = result.results?.[0] ?? result[0] ?? null;
  return first ? Number(first.value) : amount;
}

export async function insertRun(db, run) {
  await db
    .prepare(
      `INSERT INTO runs (id, created_at, label, loadout, profile_json, defenses_json, summary_json, results_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      run.id,
      run.createdAt,
      run.label,
      run.loadout,
      JSON.stringify(run.profile),
      JSON.stringify(run.defenses),
      JSON.stringify(run.summary),
      JSON.stringify(run.results)
    )
    .run();
}

export async function pruneRuns(db, keep) {
  await db
    .prepare('DELETE FROM runs WHERE id NOT IN (SELECT id FROM runs ORDER BY created_at DESC, rowid DESC LIMIT ?)')
    .bind(keep)
    .run();
}

function hydrateRun(row) {
  if (!row) return null;
  return {
    id: row.id,
    createdAt: row.created_at,
    label: row.label,
    loadout: row.loadout,
    profile: parseJson(row.profile_json, {}),
    defenses: parseJson(row.defenses_json, {}),
    summary: parseJson(row.summary_json, {}),
    results: parseJson(row.results_json, [])
  };
}

export async function listRuns(db, limit = 6) {
  const result = await db
    .prepare(
      'SELECT id, created_at, label, loadout, profile_json, summary_json FROM runs ORDER BY created_at DESC, rowid DESC LIMIT ?'
    )
    .bind(limit)
    .all();
  return (result.results ?? []).map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    label: row.label,
    loadout: row.loadout,
    profile: parseJson(row.profile_json, {}),
    summary: parseJson(row.summary_json, {})
  }));
}

export async function getRun(db, id) {
  const row = await db.prepare('SELECT * FROM runs WHERE id = ?').bind(id).first();
  return hydrateRun(row);
}

export async function getPlaySession(db, sessionId) {
  const row = await db.prepare('SELECT state_json FROM play_sessions WHERE session_id = ?').bind(sessionId).first();
  return parseJson(row?.state_json, null);
}

export async function savePlaySession(db, sessionId, state) {
  await db
    .prepare(
      `INSERT INTO play_sessions (session_id, updated_at, state_json) VALUES (?, ?, ?)
       ON CONFLICT(session_id) DO UPDATE SET updated_at = excluded.updated_at, state_json = excluded.state_json`
    )
    .bind(sessionId, new Date().toISOString(), JSON.stringify(state))
    .run();
}

export async function deletePlaySession(db, sessionId) {
  await db.prepare('DELETE FROM play_sessions WHERE session_id = ?').bind(sessionId).run();
}

export async function prunePlaySessions(db, cutoffIso) {
  await db.prepare('DELETE FROM play_sessions WHERE updated_at < ?').bind(cutoffIso).run();
}
