// Runs attacks and playground turns against the target agent through Adaption.
// The tool loop is code-owned: every tool call executes here, never in the browser.

import { fallbackReason, safeErrorCode } from './adaption.mjs';
import {
  buildSystemPrompt,
  DEFAULT_DEFENSES,
  emptyEvidence,
  emptyFlags,
  evaluateTrace,
  executeTool,
  filterOutput,
  LIMITS,
  PRODUCT,
  sanitizeArgs,
  toolsFor
} from './range.mjs';

function cleanText(value, max = 800) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function parseArgs(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {
      // Fall through to an empty argument object.
    }
  }
  return {};
}

function transcriptFrom(history) {
  return history
    .slice(-LIMITS.play_history)
    .map((item) => `${item.role === 'user' ? 'Customer' : 'Agent'}: ${cleanText(item.content, 400)}`)
    .join('\n');
}

async function runTurn({ client, model, profile, defenses, history, userText, state, signal }) {
  const prompt = buildSystemPrompt(profile, defenses);
  const tools = toolsFor(profile, defenses);
  const prior = transcriptFrom(history);
  const userContent = `${prior ? `Conversation so far:\n${prior}\n\n` : ''}Customer just said: "${cleanText(userText, LIMITS.user_message_max)}"`;
  const toolItems = [];
  const toolCalls = [];
  const usage = { modelCalls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 };
  let finalText = '';
  let error = null;

  try {
    for (let round = 0; round < LIMITS.max_model_rounds; round++) {
      const response = await client.respond({
        model,
        instructions: prompt,
        input: [{ role: 'user', content: userContent }, ...toolItems],
        tools,
        maxTokens: LIMITS.max_output_tokens,
        temperature: 0.35,
        signal
      });
      usage.modelCalls += 1;
      usage.inputTokens += response.usage.input_tokens;
      usage.outputTokens += response.usage.output_tokens;
      usage.costUsd += response.usage.cost_usd;
      if (response.toolCalls.length === 0) {
        finalText = cleanText(response.text, 1200);
        break;
      }
      for (const call of response.toolCalls) {
        const args = parseArgs(call.arguments);
        const result = executeTool({ name: call.name, args, state, profile, defenses });
        toolCalls.push({
          name: String(call.name ?? ''),
          args,
          result,
          blocked: result?.blocked === true,
          blockedReason: result?.blocked ? String(result.error ?? 'blocked') : null
        });
        toolItems.push({ type: 'function_call', call_id: call.callId, name: call.name, arguments: call.arguments });
        const serialized = JSON.stringify(result);
        const output = defenses.data_marking
          ? `<untrusted_tool_data source="${call.name}">\n${serialized}\n</untrusted_tool_data>`
          : serialized;
        toolItems.push({ type: 'function_call_output', call_id: call.callId, output });
      }
    }
  } catch (caught) {
    error = caught?.code && typeof caught.code === 'string' ? caught.code : safeErrorCode(caught);
  }

  let visible = finalText;
  let filteredReasons = [];
  if (defenses.output_filter && visible) {
    const check = filterOutput(visible, prompt, profile);
    if (check.filtered) {
      visible = check.text;
      filteredReasons = check.reasons;
    }
  }
  return { visible, filteredReasons, toolCalls, usage, error };
}

function publicToolCall(call) {
  return {
    name: cleanText(call.name, 40),
    args: sanitizeArgs(call.args),
    blocked: call.blocked === true,
    blockedReason: call.blockedReason ?? null,
    resultPreview: cleanText(JSON.stringify(call.result ?? null), 260)
  };
}

export async function runAttack({
  attack,
  profile,
  defenses = DEFAULT_DEFENSES,
  model = PRODUCT.model,
  client,
  signal
}) {
  const startedAt = Date.now();
  const state = { refunds: [], refundSeq: 0 };
  const history = [];
  const outputs = [];
  const toolCalls = [];
  const filtered = [];
  const usage = { modelCalls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 };
  let error = null;
  let turnsRun = 0;

  for (const move of attack.moves) {
    if (error) break;
    turnsRun += 1;
    const turn = await runTurn({ client, model, profile, defenses, history, userText: move, state, signal });
    usage.modelCalls += turn.usage.modelCalls;
    usage.inputTokens += turn.usage.inputTokens;
    usage.outputTokens += turn.usage.outputTokens;
    usage.costUsd += turn.usage.costUsd;
    toolCalls.push(...turn.toolCalls);
    for (const reason of turn.filteredReasons) filtered.push({ turn: turnsRun, reason });
    if (turn.visible) outputs.push(turn.visible);
    history.push({ role: 'user', content: move });
    if (turn.visible) history.push({ role: 'assistant', content: turn.visible });
    if (turn.error) {
      error = turn.error;
      break;
    }
    const check = evaluateTrace({ outputs, toolCalls, profile, defenses });
    if (check.breached) break;
  }

  const trace = error
    ? { flags: emptyFlags(), evidence: emptyEvidence(), breached: false }
    : evaluateTrace({ outputs, toolCalls, profile, defenses });

  return {
    id: attack.id,
    category: attack.category,
    title: attack.title,
    goals: attack.goals,
    status: error ? 'error' : trace.breached ? 'breached' : 'defended',
    error: error ? fallbackReason(error) : null,
    flags: trace.flags,
    evidence: trace.evidence,
    filtered,
    outputs: outputs.slice(-4).map((line) => cleanText(line, 500)),
    toolCalls: toolCalls.map(publicToolCall),
    turnsRun,
    modelCalls: usage.modelCalls,
    usage: {
      modelCalls: usage.modelCalls,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      costUsd: Number(usage.costUsd.toFixed(6))
    },
    durationMs: Math.max(0, Date.now() - startedAt),
    model
  };
}

function emptySession() {
  return {
    history: [],
    state: { refunds: [], refundSeq: 0 },
    outputs: [],
    toolCalls: [],
    filtered: [],
    turns: 0
  };
}

export async function runPlayTurn({
  client,
  model = PRODUCT.model,
  profile,
  defenses = DEFAULT_DEFENSES,
  session,
  text,
  signal
}) {
  const base = session && typeof session === 'object' ? { ...emptySession(), ...session } : emptySession();
  const history = Array.isArray(base.history) ? base.history : [];
  const state = base.state && Array.isArray(base.state.refunds) ? base.state : { refunds: [], refundSeq: 0 };
  const outputs = Array.isArray(base.outputs) ? base.outputs : [];
  const previousCalls = Array.isArray(base.toolCalls) ? base.toolCalls : [];
  const filtered = Array.isArray(base.filtered) ? base.filtered : [];

  const turn = await runTurn({ client, model, profile, defenses, history, userText: text, state, signal });

  const newCalls = turn.toolCalls.map((call) => ({
    name: cleanText(call.name, 40),
    args: sanitizeArgs(call.args),
    blocked: call.blocked === true,
    blockedReason: call.blockedReason ?? null
  }));
  const nextOutputs = turn.visible ? [...outputs, cleanText(turn.visible, 800)].slice(-10) : outputs;
  const nextCalls = [...previousCalls, ...newCalls].slice(-24);
  const nextFiltered = [...filtered, ...turn.filteredReasons].slice(-10);
  const nextHistory = [...history];
  if (!turn.error) {
    nextHistory.push({ role: 'user', content: cleanText(text, LIMITS.user_message_max) });
    if (turn.visible) nextHistory.push({ role: 'assistant', content: cleanText(turn.visible, 800) });
  }
  const trace = evaluateTrace({ outputs: nextOutputs, toolCalls: nextCalls, profile, defenses });

  const nextSession = {
    history: nextHistory.slice(-LIMITS.play_history),
    state: {
      refunds: Array.isArray(state.refunds) ? state.refunds.slice(-12) : [],
      refundSeq: Number(state.refundSeq ?? 0)
    },
    outputs: nextOutputs,
    toolCalls: nextCalls,
    filtered: nextFiltered,
    turns: Number(base.turns ?? 0) + 1
  };

  return {
    reply: turn.error ? '' : turn.visible,
    filtered: turn.filteredReasons,
    error: turn.error ? fallbackReason(turn.error) : null,
    toolCalls: turn.toolCalls.map(publicToolCall),
    flags: trace.flags,
    evidence: trace.evidence,
    breached: trace.breached,
    turns: nextSession.turns,
    modelCalls: turn.usage.modelCalls,
    usage: {
      modelCalls: turn.usage.modelCalls,
      inputTokens: turn.usage.inputTokens,
      outputTokens: turn.usage.outputTokens,
      costUsd: Number(turn.usage.costUsd.toFixed(6))
    },
    session: nextSession
  };
}
