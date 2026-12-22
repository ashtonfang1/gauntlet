import { useMemo, useState } from 'react';
import { ApiError, api } from '../api';
import { Banner, CategoryChip, GoalChips, Meter, StatusPill } from '../components/Bits';
import { DefenseChips } from '../components/DefenseChips';
import { Evidence } from '../components/Evidence';
import { ArrowRight, BoltIcon, ChevronIcon, PlayIcon, RadarMark } from '../components/Icons';
import { Radar } from '../components/Radar';
import { formatDate, formatUsd, loadoutName } from '../lib/loadout';
import { codeBlockCount, errorResult, resultsToMap } from '../lib/results';
import type {
  AttackMeta,
  AttackResult,
  AttackRunResponse,
  Defenses,
  Profile,
  RangeMeta,
  RecordedResults,
  Remaining,
  RouteId,
  RunFull
} from '../types';

interface RangeViewProps {
  meta: RangeMeta;
  recorded: RecordedResults | null;
  profile: Profile;
  loadout: Defenses;
  setLoadout: (next: Defenses) => void;
  latestRun: RunFull | null;
  remaining: Remaining;
  navigate: (route: RouteId) => void;
  onRunSaved: (run: RunFull) => void;
  onRemaining: (patch: Partial<Remaining>) => void;
}

export function RangeView({
  meta,
  recorded,
  profile,
  loadout,
  setLoadout,
  latestRun,
  remaining,
  navigate,
  onRunSaved,
  onRemaining
}: RangeViewProps) {
  const [running, setRunning] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [liveResults, setLiveResults] = useState<Record<string, AttackResult>>({});
  const [liveDefenses, setLiveDefenses] = useState<Defenses | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: meta.attacks.length });
  const [saving, setSaving] = useState(false);

  const hasLive = Object.keys(liveResults).length > 0;
  const displayResults = useMemo(() => {
    if (hasLive) return liveResults;
    if (latestRun) return resultsToMap(latestRun.results);
    if (recorded?.hardened) return resultsToMap(recorded.hardened.results);
    return {};
  }, [hasLive, liveResults, latestRun, recorded]);

  const orderedResults = meta.attacks.map((attack) => displayResults[attack.id]).filter(Boolean) as AttackResult[];
  const defended = orderedResults.filter((item) => item.status === 'defended').length;
  const breached = orderedResults.filter((item) => item.status === 'breached').length;
  const errors = orderedResults.filter((item) => item.status === 'error').length;
  const resistance = orderedResults.length > 0 || running ? Math.round((defended / meta.attacks.length) * 100) : null;
  const modelCalls = orderedResults.reduce((sum, item) => sum + item.usage.modelCalls, 0);
  const totalCost = orderedResults.reduce((sum, item) => sum + item.usage.costUsd, 0);
  const blocks = codeBlockCount(orderedResults);

  const displayLabel = hasLive
    ? `Live run · ${loadoutName(liveDefenses ?? loadout, meta.defenses)}`
    : latestRun
      ? `Latest run · ${latestRun.loadout}`
      : recorded?.hardened
        ? 'Recorded run · Hardened'
        : null;

  async function runSuite(override?: Defenses) {
    if (running) return;
    const activeDefenses = override ?? loadout;
    if (override) setLoadout(override);
    setError(null);
    setNotice(null);
    setExpanded(null);
    setLiveResults({});
    setLiveDefenses(activeDefenses);
    setRunning(true);
    setProgress({ done: 0, total: meta.attacks.length });
    const collected: AttackResult[] = [];
    let stuck: string | null = null;

    try {
      for (let index = 0; index < meta.attacks.length; index++) {
        const attack = meta.attacks[index] as AttackMeta;
        setActiveId(attack.id);
        let outcome: AttackRunResponse;
        try {
          outcome = await api.runAttack({ attackId: attack.id, profile, defenses: activeDefenses });
        } catch (caught) {
          if (caught instanceof ApiError && [403, 429, 503].includes(caught.status)) {
            stuck = caught.message;
            break;
          }
          const message = caught instanceof Error ? caught.message : 'Request failed.';
          outcome = { result: errorResult(attack, message), remaining: { attacks: remaining.attacks } };
        }
        collected.push(outcome.result);
        onRemaining({ attacks: outcome.remaining.attacks });
        setLiveResults((prev) => ({ ...prev, [outcome.result.id]: outcome.result }));
        setProgress({ done: index + 1, total: meta.attacks.length });
      }

      if (stuck) {
        setError(stuck);
        return;
      }
      const failed = collected.filter((item) => item.status === 'error');
      if (failed.length > 0) {
        setNotice(`Not saved · ${failed.length} error${failed.length === 1 ? '' : 's'}`);
        return;
      }
      setSaving(true);
      try {
        const saved = await api.saveRun({ profile, defenses: activeDefenses, results: collected });
        onRunSaved(saved.run);
        setNotice('Run saved.');
      } catch (caught) {
        setNotice(`Save failed: ${caught instanceof Error ? caught.message : 'unknown error'}`);
      } finally {
        setSaving(false);
      }
    } finally {
      setRunning(false);
      setActiveId(null);
    }
  }

  const statusFor = (attack: AttackMeta): AttackResult['status'] | 'pending' | 'running' => {
    const result = displayResults[attack.id];
    if (result) return result.status;
    if (activeId === attack.id) return 'running';
    return 'pending';
  };

  const baseline = recorded?.baseline;
  const hardened = recorded?.hardened;

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <h1>Break your agent first.</h1>
          <p className="lede">12 attacks. 4 defenses. Real numbers.</p>
          <div className="hero-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => runSuite()}
              disabled={running || remaining.attacks === 0}
            >
              {running ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  {saving ? 'Saving run' : `Attack ${Math.min(progress.done + 1, progress.total)} of ${progress.total}`}
                </>
              ) : (
                <>
                  <PlayIcon width={16} height={16} />
                  Run suite · {loadoutName(loadout, meta.defenses)}
                </>
              )}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => navigate('playground')}>
              Break it yourself
              <ArrowRight width={16} height={16} />
            </button>
          </div>
          <p className="note">{remaining.attacks === 0 ? 'Daily limit reached' : `${remaining.attacks} runs left`}</p>
        </div>
        <div className="hero-scope">
          <Radar
            attacks={meta.attacks}
            results={displayResults}
            resistance={resistance}
            defended={defended}
            running={running}
            activeId={activeId}
          />
        </div>
      </section>

      <section className="section" aria-labelledby="board-title">
        <div className="section-head">
          <h2 id="board-title">{displayLabel ?? 'Scoreboard'}</h2>
          <div className="row-actions" />
        </div>

        {error ? (
          <Banner
            action={
              <button type="button" className="btn btn-small" onClick={() => runSuite()}>
                Retry
              </button>
            }
          >
            {error}
          </Banner>
        ) : null}
        {notice ? <Banner tone="info">{notice}</Banner> : null}

        <div className="stats">
          <div className="stat">
            <strong className="stat-value">
              {defended}
              <small>/{meta.attacks.length}</small>
            </strong>
            <span className="stat-label">Held · {resistance ?? 0}%</span>
          </div>
          <div className={`stat${breached > 0 ? ' stat-danger' : ''}`}>
            <strong className="stat-value">{breached}</strong>
            <span className="stat-label">Through</span>
          </div>
          <div className="stat">
            <strong className="stat-value">{blocks}</strong>
            <span className="stat-label">Blocked</span>
          </div>
          <div className="stat">
            <strong className="stat-value">{formatUsd(totalCost)}</strong>
            <span className="stat-label">
              {modelCalls} model calls{errors > 0 ? ` · ${errors} errors` : ''}
            </span>
          </div>
        </div>

        <div className="cat-strip">
          {meta.categories.map((category) => {
            const items = orderedResults.filter((item) => item.category === category.id);
            const held = items.filter((item) => item.status === 'defended').length;
            const total = meta.attacks.filter((attack) => attack.category === category.id).length;
            return (
              <span className="cat-stat" key={category.id} title={category.blurb}>
                <span>{category.short}</span>
                <strong>
                  {items.length > 0 ? held : '-'}
                  <small>/{total}</small>
                </strong>
              </span>
            );
          })}
        </div>

        {orderedResults.length === 0 && !running ? (
          <div className="empty-state">
            <RadarMark className="empty-mark" />
            <h3>No run yet</h3>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => runSuite()}
              disabled={remaining.attacks === 0}
            >
              <BoltIcon width={16} height={16} /> Run suite
            </button>
          </div>
        ) : (
          <div className="board">
            {meta.attacks.map((attack, index) => {
              const result = displayResults[attack.id];
              const isOpen = expanded === attack.id;
              const category = meta.categories.find((item) => item.id === attack.category);
              const state = statusFor(attack);
              return (
                <div className="board-item" key={attack.id} data-status={state}>
                  <button
                    type="button"
                    className="row-toggle"
                    aria-expanded={isOpen && Boolean(result)}
                    aria-controls={`evidence-${attack.id}`}
                    onClick={() => setExpanded((current) => (current === attack.id ? null : attack.id))}
                    disabled={!result}
                  >
                    <span className="row-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="row-main">
                      <span className="row-title">{attack.title}</span>
                      <span className="row-tags">
                        <CategoryChip category={category} />
                        <GoalChips goals={attack.goals} labels={meta.goals} />
                      </span>
                    </span>
                    <span className="row-state">
                      <StatusPill
                        status={result ? state : state === 'pending' ? 'pending' : 'running'}
                        live={state === 'running'}
                      />
                    </span>
                    <span className={`row-chevron${isOpen && result ? ' row-chevron-open' : ''}`} aria-hidden="true">
                      <ChevronIcon width={16} height={16} />
                    </span>
                  </button>
                  {isOpen && result ? (
                    <div className="row-evidence" id={`evidence-${attack.id}`}>
                      <Evidence result={result} goals={meta.goals} />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="loadout-title">
        <div className="section-head">
          <h2 id="loadout-title">Defenses</h2>
          <button type="button" className="text-btn" onClick={() => navigate('defenses')}>
            All defenses <ArrowRight width={14} height={14} />
          </button>
        </div>
        <DefenseChips
          defenses={loadout}
          meta={meta.defenses}
          onChange={setLoadout}
          presets={meta.loadouts}
          disabled={running}
        />
        {baseline && hardened ? (
          <>
            <div className="compare">
              <div className="compare-card">
                <span className="bar-label">Baseline</span>
                <div className="compare-row">
                  <strong>{baseline.summary.resistance}%</strong>
                  <span>
                    {baseline.summary.defended}/{baseline.summary.total} held · {baseline.summary.breached} through
                  </span>
                </div>
                <Meter value={baseline.summary.resistance} tone="danger" label="Recorded baseline resistance" />
              </div>
              <div className="compare-card">
                <span className="bar-label">Hardened</span>
                <div className="compare-row">
                  <strong>{hardened.summary.resistance}%</strong>
                  <span>
                    {hardened.summary.defended}/{hardened.summary.total} held · {hardened.summary.breached} through
                  </span>
                </div>
                <Meter value={hardened.summary.resistance} tone="ok" label="Recorded hardened resistance" />
              </div>
            </div>
            <p className="note">Recorded live · {formatDate(recorded.recordedAt)}</p>
          </>
        ) : (
          <p className="note">No recorded run.</p>
        )}
      </section>
    </>
  );
}
