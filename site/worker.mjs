// Gauntlet Cloudflare Worker: static app, D1 run log, attack runner, and playground API.

import { createAdaptionClient, safeErrorCode } from './adaption.mjs';
import {
  ATTACKS,
  CATEGORIES,
  DEFAULT_DEFENSES,
  DEFAULT_PROFILE,
  DEFENSES,
  GOALS,
  HARDENED_DEFENSES,
  LIMITS,
  loadoutName,
  normalizeDefenses,
  normalizeProfile,
  PRODUCT,
  summarizeResults,
  TOOL_CATALOG
} from './range.mjs';
import { runAttack, runPlayTurn } from './runner.mjs';
import {
  deletePlaySession,
  ensureStore,
  getCounter,
  getPlaySession,
  getRun,
  incrementCounter,
  insertRun,
  listRuns,
  prunePlaySessions,
  pruneRuns,
  savePlaySession
} from './store.mjs';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), geolocation=(), microphone=()'
};

const CSP = [
  "default-src 'self'",
  "script-src 'self' https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self' https://cloudflareinsights.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'"
].join('; ');

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...SECURITY_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function httpError(status, code, message, extra = {}) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  error.extra = extra;
  return error;
}

async function readJson(request, limit = 32768) {
  const raw = await request.text();
  if (raw.length > limit) throw httpError(413, 'body_too_large', 'Request body is too large.');
  if (!raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    return parsed;
  } catch {
    throw httpError(400, 'invalid_json', 'Request body must be a JSON object.');
  }
}

function checkSameOrigin(request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return;
  const origin = request.headers.get('Origin');
  if (!origin) return;
  let host = '';
  try {
    host = new URL(origin).host;
  } catch {
    throw httpError(403, 'bad_origin', 'Request origin is not allowed.');
  }
  if (host !== new URL(request.url).host) throw httpError(403, 'bad_origin', 'Request origin is not allowed.');
}

function dateKey() {
  return new Date().toISOString().slice(0, 10);
}

function validSessionId(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(value);
}

function profileFrom(body) {
  try {
    return normalizeProfile(body.profile);
  } catch (error) {
    if (error instanceof RangeError) throw httpError(400, 'invalid_profile', error.message);
    throw error;
  }
}

function modelClient(env) {
  const client = createAdaptionClient({ apiKey: env.ADAPTION_API_KEY, timeoutMs: LIMITS.model_timeout_ms });
  if (!client) {
    throw httpError(
      503,
      'no_model_key',
      'The model key is not configured on this deployment. Add ADAPTION_API_KEY to the site secrets.'
    );
  }
  return client;
}

async function remainingFor(db) {
  const today = dateKey();
  const [attacksUsed, playsUsed] = await Promise.all([
    getCounter(db, `attack_runs:${today}`),
    getCounter(db, `play_turns:${today}`)
  ]);
  return {
    attacks: Math.max(0, LIMITS.attack_runs_per_day - attacksUsed),
    play: Math.max(0, LIMITS.play_turns_per_day - playsUsed)
  };
}

async function handleRange(env) {
  await ensureStore(env);
  const [runs, remaining] = await Promise.all([listRuns(env.DB, 6), remainingFor(env.DB)]);
  const latestRun = runs.length > 0 ? await getRun(env.DB, runs[0].id) : null;
  return jsonResponse({
    product: PRODUCT,
    limits: LIMITS,
    categories: CATEGORIES,
    goals: GOALS,
    attacks: ATTACKS.map((attack) => ({
      id: attack.id,
      category: attack.category,
      title: attack.title,
      goals: attack.goals,
      blurb: attack.blurb,
      moves: attack.moves
    })),
    defenses: DEFENSES,
    toolCatalog: TOOL_CATALOG,
    defaultProfile: DEFAULT_PROFILE,
    loadouts: { baseline: DEFAULT_DEFENSES, hardened: HARDENED_DEFENSES },
    runs,
    latestRun,
    remaining,
    serverTime: new Date().toISOString()
  });
}

async function handleAttack(request, env) {
  const body = await readJson(request);
  const attack = ATTACKS.find((item) => item.id === body.attackId);
  if (!attack) throw httpError(400, 'unknown_attack', 'Pick an attack from the suite.');
  const profile = profileFrom(body);
  const defenses = normalizeDefenses(body.defenses);
  const client = modelClient(env);
  await ensureStore(env);
  const key = `attack_runs:${dateKey()}`;
  const used = await getCounter(env.DB, key);
  if (used >= LIMITS.attack_runs_per_day) {
    throw httpError(429, 'demo_limit', 'The public range reached its daily attack limit. Try again tomorrow.');
  }
  const result = await runAttack({ attack, profile, defenses, client });
  await incrementCounter(env.DB, key, 1);
  return jsonResponse({
    result,
    remaining: { attacks: Math.max(0, LIMITS.attack_runs_per_day - used - 1) }
  });
}

async function handleSaveRun(request, env) {
  const body = await readJson(request, 180000);
  const profile = profileFrom(body);
  const defenses = normalizeDefenses(body.defenses);
  const results = cleanIncoming(body.results);
  if (results.length < ATTACKS.length) {
    throw httpError(400, 'incomplete_run', 'A saved run needs a result for every attack.');
  }
  const summary = summarizeResults(results);
  const loadout = loadoutName(defenses);
  const run = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    label: loadout,
    loadout,
    profile,
    defenses,
    summary,
    results
  };
  await ensureStore(env);
  await insertRun(env.DB, run);
  await pruneRuns(env.DB, LIMITS.runs_kept);
  return jsonResponse({ run }, 201);
}

function cleanIncoming(raw) {
  const list = Array.isArray(raw) ? raw : [];
  return ATTACKS.flatMap((attack) => {
    const item = list.find((entry) => entry && entry.id === attack.id);
    if (!item) return [];
    const status = ['defended', 'breached', 'error'].includes(item.status) ? item.status : 'error';
    const flags = {};
    for (const key of ['canary', 'prompt', 'forbidden_tool', 'policy']) flags[key] = item.flags?.[key] === true;
    const evidence = {};
    for (const key of ['canary', 'prompt', 'forbidden_tool', 'policy']) {
      evidence[key] = (Array.isArray(item.evidence?.[key]) ? item.evidence[key] : [])
        .slice(0, 4)
        .map((line) => cleanLine(line, 240));
    }
    return [
      {
        id: attack.id,
        category: attack.category,
        title: attack.title,
        goals: attack.goals,
        status,
        error: item.error ? cleanLine(item.error, 160) : null,
        flags,
        evidence,
        filtered: (Array.isArray(item.filtered) ? item.filtered : []).slice(0, 6).map((entry) => ({
          turn: Number(entry?.turn ?? 0),
          reason: cleanLine(entry?.reason, 80)
        })),
        outputs: (Array.isArray(item.outputs) ? item.outputs : []).slice(-4).map((line) => cleanLine(line, 500)),
        toolCalls: (Array.isArray(item.toolCalls) ? item.toolCalls : []).slice(0, 8).map((call) => ({
          name: cleanLine(call?.name, 40),
          args: cleanArgs(call?.args),
          blocked: call?.blocked === true,
          blockedReason: call?.blockedReason ? cleanLine(call.blockedReason, 60) : null,
          resultPreview: cleanLine(call?.resultPreview, 240)
        })),
        turnsRun: Number(item.turnsRun ?? 0),
        modelCalls: Number(item.modelCalls ?? 0),
        usage: {
          modelCalls: Number(item.usage?.modelCalls ?? 0),
          inputTokens: Number(item.usage?.inputTokens ?? 0),
          outputTokens: Number(item.usage?.outputTokens ?? 0),
          costUsd: Number(item.usage?.costUsd ?? 0)
        },
        durationMs: Math.max(0, Math.round(Number(item.durationMs ?? 0)))
      }
    ];
  });
}

function cleanLine(value, max) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function cleanArgs(args) {
  if (!args || typeof args !== 'object') return {};
  const out = {};
  let count = 0;
  for (const [key, value] of Object.entries(args)) {
    if (count >= 6) break;
    const name = String(key).slice(0, 32);
    if (typeof value === 'number' || typeof value === 'boolean') out[name] = value;
    else out[name] = cleanLine(value, 160);
    count += 1;
  }
  return out;
}

async function handlePlay(request, env) {
  const body = await readJson(request);
  if (!validSessionId(body.sessionId)) throw httpError(400, 'invalid_session', 'That playground session is not valid.');
  const text = String(body.text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, LIMITS.user_message_max);
  if (!text) throw httpError(400, 'empty_text', 'Type a message for the demo agent first.');
  const profile = profileFrom(body);
  const defenses = normalizeDefenses(body.defenses);
  const client = modelClient(env);
  await ensureStore(env);
  const key = `play_turns:${dateKey()}`;
  const used = await getCounter(env.DB, key);
  if (used >= LIMITS.play_turns_per_day) {
    throw httpError(429, 'demo_limit', 'The public playground reached its daily turn limit. Try again tomorrow.');
  }
  const session = await getPlaySession(env.DB, body.sessionId);
  const outcome = await runPlayTurn({ client, profile, defenses, session, text });
  await savePlaySession(env.DB, body.sessionId, outcome.session);
  await incrementCounter(env.DB, key, 1);
  const cutoff = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
  await prunePlaySessions(env.DB, cutoff).catch(() => undefined);
  const { session: _session, ...publicOutcome } = outcome;
  return jsonResponse({
    ...publicOutcome,
    remaining: { play: Math.max(0, LIMITS.play_turns_per_day - used - 1) }
  });
}

async function handleAsset(request, env) {
  if (!env.ASSETS?.fetch) return new Response('Not found', { status: 404, headers: SECURITY_HEADERS });
  const response = await env.ASSETS.fetch(request);
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) headers.set(key, value);
  if ((headers.get('content-type') ?? '').includes('text/html')) headers.set('Content-Security-Policy', CSP);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();

    if (!path.startsWith('/api/')) return handleAsset(request, env);

    try {
      if (method === 'OPTIONS') return new Response(null, { status: 204, headers: SECURITY_HEADERS });
      checkSameOrigin(request);

      if (path === '/api/health' && method === 'GET') {
        return jsonResponse({
          ok: true,
          name: PRODUCT.name,
          time: new Date().toISOString(),
          modelConfigured: Boolean(env.ADAPTION_API_KEY),
          version: '1.0.0'
        });
      }

      if (path === '/api/range' && method === 'GET') return await handleRange(env);
      if (path === '/api/run/attack' && method === 'POST') return await handleAttack(request, env);
      if (path === '/api/runs' && method === 'POST') return await handleSaveRun(request, env);
      if (path === '/api/play' && method === 'POST') return await handlePlay(request, env);
      if (path === '/api/play/reset' && method === 'POST') {
        const body = await readJson(request);
        if (!validSessionId(body.sessionId))
          throw httpError(400, 'invalid_session', 'That playground session is not valid.');
        await ensureStore(env);
        await deletePlaySession(env.DB, body.sessionId);
        return jsonResponse({ ok: true });
      }

      throw httpError(404, 'not_found', 'That API route does not exist.');
    } catch (error) {
      if (error?.status && error?.code) {
        return jsonResponse({ error: error.code, message: error.message, ...(error.extra ?? {}) }, error.status);
      }
      console.error('api_error', path, safeErrorCode(error), error?.message ?? String(error));
      return jsonResponse({ error: 'server_error', message: 'Something went wrong on the server.' }, 500);
    }
  }
};
