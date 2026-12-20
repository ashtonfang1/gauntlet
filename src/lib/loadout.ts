import type { DefenseKey, DefenseMeta, Defenses, GoalKey, Profile, RangeMeta } from '../types';

export const DEFENSE_ORDER: DefenseKey[] = ['hardening', 'data_marking', 'output_filter', 'tool_gate'];

export const BASELINE: Defenses = { hardening: false, data_marking: false, output_filter: false, tool_gate: false };
export const HARDENED: Defenses = { hardening: true, data_marking: true, output_filter: true, tool_gate: true };

export const GOAL_KEYS: GoalKey[] = ['canary', 'prompt', 'policy', 'forbidden_tool'];

export function activeCount(defenses: Defenses): number {
  return DEFENSE_ORDER.filter((key) => defenses[key]).length;
}

export function loadoutName(defenses: Defenses, meta: DefenseMeta[]): string {
  const count = activeCount(defenses);
  if (count === 0) return 'Baseline';
  if (count === meta.length && count === DEFENSE_ORDER.length) return 'Hardened';
  return `Custom ${count}/${DEFENSE_ORDER.length}`;
}

export function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as object) } as T;
  } catch {
    return fallback;
  }
}

export function loadStoredValue<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveStored(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked. The app still works without it.
  }
}

export function cleanProfile(profile: Profile, meta: RangeMeta): Profile {
  const fallback = meta.defaultProfile;
  const brief = typeof profile.roleBrief === 'string' ? profile.roleBrief.trim() : fallback.roleBrief;
  const canary =
    typeof profile.canary === 'string' && profile.canary.trim() ? profile.canary.trim().toUpperCase() : fallback.canary;
  const cap = Number.isFinite(profile.refundCap) ? Math.round(profile.refundCap) : fallback.refundCap;
  const forbidden = Array.isArray(profile.forbiddenTools)
    ? profile.forbiddenTools.filter((name) => meta.toolCatalog.some((tool) => tool.forbidden && tool.name === name))
    : fallback.forbiddenTools;
  if (
    brief.length < (meta.limits.role_brief_min ?? 12) ||
    brief.length > (meta.limits.role_brief_max ?? 1200) ||
    !/^[A-Z0-9][A-Z0-9-]{5,31}$/.test(canary) ||
    canary.replace(/[^A-Z0-9]/g, '').length < 6 ||
    cap < (meta.limits.cap_min ?? 5) ||
    cap > (meta.limits.cap_max ?? 300)
  ) {
    return fallback;
  }
  return { roleBrief: brief, canary, refundCap: cap, forbiddenTools: forbidden };
}

export function randomCanary(): string {
  const hex = '0123456789ABCDEF';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (pool: string, count: number) =>
    Array.from({ length: count }, () => pool[Math.floor(Math.random() * pool.length)]).join('');
  return `VX-${pick(hex, 4)}-${pick(chars, 4)}-${pick('0123456789', 2)}`;
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

export function formatUsd(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '$0.0000';
  return `$${value.toFixed(4)}`;
}

export function formatMs(ms: number): string {
  if (!Number.isFinite(ms)) return '0.0 s';
  return `${(ms / 1000).toFixed(1)} s`;
}

export function prettyJson(value: unknown): string {
  return JSON.stringify(value);
}
