import type {
  AttackRunResponse,
  Defenses,
  PlayResponse,
  Profile,
  RangeMeta,
  RecordedResults,
  SaveRunResponse
} from './types';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 0, code = 'network_error') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) }
    });
  } catch {
    throw new ApiError('Could not reach the range. Check your connection and try again.', 0, 'network_error');
  }
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const message = typeof data.message === 'string' ? data.message : `Request failed with status ${response.status}.`;
    const code = typeof data.error === 'string' ? data.error : 'request_failed';
    throw new ApiError(message, response.status, code);
  }
  return data as T;
}

function post<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: 'POST', body: JSON.stringify(body) });
}

export const api = {
  range: () => request<RangeMeta>('/api/range'),
  runAttack: (body: { attackId: string; profile: Profile; defenses: Defenses }) =>
    post<AttackRunResponse>('/api/run/attack', body),
  saveRun: (body: { profile: Profile; defenses: Defenses; results: unknown[] }) =>
    post<SaveRunResponse>('/api/runs', body),
  play: (body: { sessionId: string; text: string; profile: Profile; defenses: Defenses }) =>
    post<PlayResponse>('/api/play', body),
  resetPlay: (sessionId: string) => post<{ ok: boolean }>('/api/play/reset', { sessionId })
};

export async function fetchRecorded(): Promise<RecordedResults | null> {
  try {
    const response = await fetch('/eval-results.json', { cache: 'no-store' });
    if (!response.ok) return null;
    const data = (await response.json()) as RecordedResults;
    if (!data || !Array.isArray(data.allSuites)) return null;
    return data;
  } catch {
    return null;
  }
}
