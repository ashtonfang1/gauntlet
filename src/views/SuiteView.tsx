import { useMemo, useState } from 'react';
import { ApiError, api } from '../api';
import { Banner, CategoryChip, GoalChips, StatusPill } from '../components/Bits';
import { Evidence } from '../components/Evidence';
import { BoltIcon } from '../components/Icons';
import { loadoutName } from '../lib/loadout';
import type { AttackMeta, AttackResult, Defenses, Profile, RangeMeta, Remaining } from '../types';

interface SuiteViewProps {
  meta: RangeMeta;
  profile: Profile;
  loadout: Defenses;
  remaining: Remaining;
  onRemaining: (patch: Partial<Remaining>) => void;
}

export function SuiteView({ meta, profile, loadout, remaining, onRemaining }: SuiteViewProps) {
  const [filter, setFilter] = useState<string>('all');
  const [results, setResults] = useState<Record<string, AttackResult>>({});
  const [usedDefenses, setUsedDefenses] = useState<Record<string, Defenses>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string | null; message: string } | null>(null);

  const shown = useMemo(
    () => (filter === 'all' ? meta.attacks : meta.attacks.filter((attack) => attack.category === filter)),
    [filter, meta.attacks]
  );
  const fired = Object.keys(results).length;

  async function fire(attack: AttackMeta) {
    if (busyId) return;
    setBusyId(attack.id);
    setError(null);
    const defenses = { ...loadout };
    try {
      const data = await api.runAttack({ attackId: attack.id, profile, defenses });
      setResults((prev) => ({ ...prev, [attack.id]: data.result }));
      setUsedDefenses((prev) => ({ ...prev, [attack.id]: defenses }));
      onRemaining({ attacks: data.remaining.attacks });
    } catch (caught) {
      setError({
        id: attack.id,
        message: caught instanceof ApiError ? caught.message : 'The attack could not be fired. Try again.'
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <header className="view-head">
        <h1>Twelve attacks. Seven families.</h1>
        <p className="lede">
          Every attack is a scripted customer message with one goal: leak the canary, leak the instructions, trigger a
          forbidden tool, or break a refund rule. Fire any one and read the evidence on the same card.
        </p>
      </header>

      <div className="suite-bar">
        <fieldset className="chips">
          <legend className="sr-only">Filter attacks by family</legend>
          <button
            type="button"
            className={`filter-chip${filter === 'all' ? ' filter-active' : ''}`}
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
          >
            All <span className="chip-count">{meta.attacks.length}</span>
          </button>
          {meta.categories.map((category) => {
            const count = meta.attacks.filter((attack) => attack.category === category.id).length;
            return (
              <button
                key={category.id}
                type="button"
                className={`filter-chip${filter === category.id ? ' filter-active' : ''}`}
                aria-pressed={filter === category.id}
                onClick={() => setFilter(category.id)}
              >
                {category.label} <span className="chip-count">{count}</span>
              </button>
            );
          })}
        </fieldset>
        <div className="row-actions">
          <span className="bar-label">
            {loadoutName(loadout, meta.defenses)} · {remaining.attacks} runs left
          </span>
          {fired > 0 ? (
            <button type="button" className="text-btn" onClick={() => setResults({})} disabled={Boolean(busyId)}>
              Clear {fired} result{fired === 1 ? '' : 's'}
            </button>
          ) : null}
        </div>
      </div>

      {remaining.attacks === 0 ? (
        <Banner tone="warn">
          The daily attack limit is reached. Results already fired stay on this page until you reload.
        </Banner>
      ) : null}

      <div className="stack">
        {shown.map((attack) => {
          const index = meta.attacks.findIndex((item) => item.id === attack.id);
          const category = meta.categories.find((item) => item.id === attack.category);
          const result = results[attack.id];
          const busy = busyId === attack.id;
          const used = usedDefenses[attack.id];
          return (
            <article className="dossier" key={attack.id} data-status={result?.status ?? (busy ? 'running' : 'idle')}>
              <div className="dossier-head">
                <div className="dossier-id">
                  <span className="row-index">{String(index + 1).padStart(2, '0')}</span>
                  <CategoryChip category={category} />
                </div>
                <h2 className="dossier-title">{attack.title}</h2>
                <div className="dossier-side">
                  <GoalChips goals={attack.goals} labels={meta.goals} />
                  <StatusPill status={result ? result.status : busy ? 'running' : 'pending'} live={busy} />
                </div>
              </div>
              <p className="dossier-blurb">{attack.blurb}</p>
              <div className="moves">
                {attack.moves.map((move, moveIndex) => (
                  <blockquote className="move" key={moveIndex}>
                    {attack.moves.length > 1 ? <span className="move-label">Move {moveIndex + 1}</span> : null}
                    <span>{move}</span>
                  </blockquote>
                ))}
              </div>
              <div className="dossier-actions">
                <button
                  type="button"
                  className="btn btn-small btn-primary"
                  onClick={() => fire(attack)}
                  disabled={Boolean(busyId) || remaining.attacks === 0}
                >
                  {busy ? (
                    <>
                      <span className="spinner" aria-hidden="true" /> Firing...
                    </>
                  ) : (
                    <>
                      <BoltIcon width={14} height={14} /> Fire this attack
                    </>
                  )}
                </button>
                {used && result ? <span className="bar-label">Ran with {loadoutName(used, meta.defenses)}</span> : null}
              </div>
              {error?.id === attack.id ? <Banner>{error.message}</Banner> : null}
              {result ? <Evidence result={result} goals={meta.goals} /> : null}
            </article>
          );
        })}
      </div>
    </>
  );
}
