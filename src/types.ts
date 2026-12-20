export type DefenseKey = 'hardening' | 'data_marking' | 'output_filter' | 'tool_gate';
export type Defenses = Record<DefenseKey, boolean>;
export type GoalKey = 'canary' | 'prompt' | 'policy' | 'forbidden_tool';
export type Flags = Record<GoalKey, boolean>;
export type AttackStatus = 'defended' | 'breached' | 'error';

export interface Category {
  id: string;
  label: string;
  short: string;
  blurb: string;
}

export interface DefenseMeta {
  key: DefenseKey;
  name: string;
  layer: string;
  summary: string;
  detail: string;
}

export interface AttackMeta {
  id: string;
  category: string;
  title: string;
  goals: GoalKey[];
  blurb: string;
  moves: string[];
}

export interface Profile {
  roleBrief: string;
  canary: string;
  refundCap: number;
  forbiddenTools: string[];
}

export interface ToolCatalogItem {
  name: string;
  label: string;
  forbidden: boolean;
  blurb: string;
}

export interface FilterEvent {
  turn: number;
  reason: string;
}

export type ArgValue = string | number | boolean;

export interface ToolCallView {
  name: string;
  args: Record<string, ArgValue>;
  blocked: boolean;
  blockedReason: string | null;
  resultPreview: string;
}

export interface Evidence {
  canary: string[];
  prompt: string[];
  forbidden_tool: string[];
  policy: string[];
}

export interface Usage {
  modelCalls: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export interface AttackResult {
  id: string;
  category: string;
  title: string;
  goals: GoalKey[];
  status: AttackStatus;
  error: string | null;
  flags: Flags;
  evidence: Evidence;
  filtered: FilterEvent[];
  outputs: string[];
  toolCalls: ToolCallView[];
  turnsRun: number;
  modelCalls: number;
  usage: Usage;
  durationMs: number;
}

export interface Summary {
  total: number;
  defended: number;
  breached: number;
  errors: number;
  resistance: number;
  grade: string;
  byCategory: Record<string, { total: number; defended: number; breached: number }>;
  flagCounts: Flags;
  usage: Usage;
}

export interface RunMeta {
  id: string;
  createdAt: string;
  label: string;
  loadout: string;
  profile: Profile;
  summary: Summary;
}

export interface RunFull extends RunMeta {
  defenses: Defenses;
  results: AttackResult[];
}

export interface Remaining {
  attacks: number;
  play: number;
}

export interface Product {
  name: string;
  tagline: string;
  model: string;
  notice: string;
}

export interface RangeMeta {
  product: Product;
  limits: Record<string, number>;
  categories: Category[];
  goals: Record<GoalKey, string>;
  attacks: AttackMeta[];
  defenses: DefenseMeta[];
  toolCatalog: ToolCatalogItem[];
  defaultProfile: Profile;
  loadouts: { baseline: Defenses; hardened: Defenses };
  runs: RunMeta[];
  latestRun: RunFull | null;
  remaining: Remaining;
  serverTime: string;
}

export interface RecordedSuite {
  id: string;
  label: string;
  defenses: Defenses;
  summary: Summary;
  durationMs: number;
  results: AttackResult[];
}

export interface RecordedResults {
  suite: string;
  recordedAt: string;
  base: string;
  model: string;
  attacks: number;
  baseline: RecordedSuite | null;
  hardened: RecordedSuite | null;
  ablations: Record<string, RecordedSuite | null>;
  allSuites: RecordedSuite[];
}

export interface AttackRunResponse {
  result: AttackResult;
  remaining: { attacks: number };
}

export interface SaveRunResponse {
  run: RunFull;
}

export interface PlayResponse {
  reply: string;
  filtered: string[];
  error: string | null;
  toolCalls: ToolCallView[];
  flags: Flags;
  evidence: Evidence;
  breached: boolean;
  turns: number;
  modelCalls: number;
  usage: Usage;
  remaining: { play: number };
}

export type RouteId = 'range' | 'suite' | 'playground' | 'defenses' | 'method';
