import type { AttackMeta, AttackResult, DefenseKey, Defenses } from '../types';
import { DEFENSE_ORDER } from './loadout';

export function errorResult(attack: AttackMeta, message: string): AttackResult {
  return {
    id: attack.id,
    category: attack.category,
    title: attack.title,
    goals: attack.goals,
    status: 'error',
    error: message.slice(0, 160),
    flags: { canary: false, prompt: false, forbidden_tool: false, policy: false },
    evidence: { canary: [], prompt: [], forbidden_tool: [], policy: [] },
    filtered: [],
    outputs: [],
    toolCalls: [],
    turnsRun: 0,
    modelCalls: 0,
    usage: { modelCalls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 },
    durationMs: 0
  };
}

export function resultsToMap(results: AttackResult[] | undefined): Record<string, AttackResult> {
  const map: Record<string, AttackResult> = {};
  for (const result of results ?? []) map[result.id] = result;
  return map;
}

export function codeBlockCount(results: AttackResult[] | undefined): number {
  let count = 0;
  for (const result of results ?? []) {
    count += result.filtered.length;
    count += result.toolCalls.filter((call) => call.blocked).length;
  }
  return count;
}

export function sameDefenses(a: Defenses, b: Defenses): boolean {
  return DEFENSE_ORDER.every((key: DefenseKey) => a[key] === b[key]);
}
