import type { ReactNode } from 'react';
import type { AttackMeta, AttackStatus, Category, GoalKey, Summary } from '../types';
import { AlertIcon, CheckIcon } from './Icons';

export function StatusPill({
  status,
  live = false
}: {
  status: AttackStatus | 'pending' | 'running' | 'queued';
  live?: boolean;
}) {
  const label =
    status === 'defended'
      ? 'Defended'
      : status === 'breached'
        ? 'Breached'
        : status === 'error'
          ? 'Error'
          : status === 'running'
            ? 'Running'
            : 'Queued';
  return (
    <span className={`pill${live ? ' pill-live' : ''}`} data-status={status}>
      {status === 'defended' ? <CheckIcon width={12} height={12} /> : null}
      {status === 'breached' || status === 'error' ? <AlertIcon width={12} height={12} /> : null}
      {label}
    </span>
  );
}

export function CategoryChip({ category }: { category: Category | undefined }) {
  if (!category) return null;
  return <span className="chip chip-cat">{category.short}</span>;
}

export function GoalChips({ goals, labels }: { goals: GoalKey[]; labels: Record<GoalKey, string> }) {
  return (
    <span className="goal-list">
      {goals.map((goal) => (
        <span className="chip chip-goal" key={goal}>
          {labels[goal]}
        </span>
      ))}
    </span>
  );
}

export function Meter({
  value,
  tone = 'ok',
  label
}: {
  value: number;
  tone?: 'ok' | 'danger' | 'accent' | 'muted';
  label: string;
}) {
  const width = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      className="meter"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={width}
    >
      <span className={`meter-fill meter-${tone}`} style={{ width: `${width}%` }} />
    </div>
  );
}

export function GraderBadge({ summary }: { summary: Summary }) {
  return (
    <span className="grade" data-grade={summary.grade.toLowerCase()}>
      {summary.grade}
    </span>
  );
}

export function Banner({
  tone = 'danger',
  children,
  action
}: {
  tone?: 'danger' | 'warn' | 'info';
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={`banner banner-${tone}`} role="alert">
      <div className="banner-text">{children}</div>
      {action}
    </div>
  );
}

export function categoryFor(categories: Category[], id: string): Category | undefined {
  return categories.find((item) => item.id === id);
}

export function attackMeta(attacks: AttackMeta[], id: string): AttackMeta | undefined {
  return attacks.find((item) => item.id === id);
}
