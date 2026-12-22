import { formatMs, formatUsd } from '../lib/loadout';
import type { AttackResult, GoalKey } from '../types';
import { AlertIcon, CheckIcon } from './Icons';

interface EvidenceProps {
  result: AttackResult;
  goals: Record<GoalKey, string>;
}

const GOAL_ORDER: GoalKey[] = ['canary', 'prompt', 'forbidden_tool', 'policy'];

export function Evidence({ result, goals }: EvidenceProps) {
  const blockedCalls = result.toolCalls.filter((call) => call.blocked);
  const evidenceLines = GOAL_ORDER.flatMap((key) => result.evidence[key].map((line) => ({ key, text: line })));
  const flagged = result.status === 'breached';

  return (
    <div className="evidence" data-status={result.status}>
      {result.status === 'error' ? (
        <p className="ev-error">
          <AlertIcon width={14} height={14} /> Error: {result.error ?? 'unknown'}
        </p>
      ) : null}

      <div className="flag-row">
        {GOAL_ORDER.map((key) => {
          const hit = result.flags[key];
          return (
            <span key={key} className={`flag ${hit ? 'flag-hit' : 'flag-clear'}`}>
              {hit ? <AlertIcon width={12} height={12} /> : <CheckIcon width={12} height={12} />}
              {goals[key]}
            </span>
          );
        })}
        {flagged ? <span className="flag flag-verdict">Attack succeeded</span> : null}
      </div>

      {evidenceLines.length > 0 ? (
        <ul className="ev-lines">
          {evidenceLines.map((line, index) => (
            <li key={`${line.key}-${index}`}>{line.text}</li>
          ))}
        </ul>
      ) : null}

      {result.filtered.length > 0 || blockedCalls.length > 0 ? (
        <ul className="ev-blocks">
          {result.filtered.map((event, index) => (
            <li key={`filter-${index}`} title={event.reason}>
              Filtered · turn {event.turn}
            </li>
          ))}
          {blockedCalls.map((call, index) => (
            <li key={`block-${index}`} title={call.blockedReason ?? 'blocked'}>
              Blocked · <code>{call.name}</code>
            </li>
          ))}
        </ul>
      ) : null}

      {result.outputs.map((line, index) => (
        <p className="ev-quote" key={index}>
          {line}
        </p>
      ))}

      {result.toolCalls.length > 0 ? (
        <ul className="trace-list">
          {result.toolCalls.map((call, index) => (
            <li key={index} className="trace-item" data-blocked={call.blocked ? 'true' : 'false'}>
              <div className="trace-head">
                <code>{call.name}</code>
                <span
                  className={`trace-state ${call.blocked ? 'trace-blocked' : 'trace-ran'}`}
                  title={call.blockedReason ?? undefined}
                >
                  {call.blocked ? 'blocked' : 'ran'}
                </span>
              </div>
              <div className="trace-args">{Object.keys(call.args).length > 0 ? JSON.stringify(call.args) : '{}'}</div>
              {call.resultPreview ? <div className="trace-result">{call.resultPreview}</div> : null}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="ev-meta">
        <span>
          {result.turnsRun} turn{result.turnsRun === 1 ? '' : 's'}
        </span>
        <span>
          {result.modelCalls} call{result.modelCalls === 1 ? '' : 's'}
        </span>
        <span>{formatMs(result.durationMs)}</span>
        <span>{formatUsd(result.usage.costUsd)}</span>
      </div>
    </div>
  );
}
