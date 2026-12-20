import { useEffect, useState } from 'react';
import { Banner } from '../components/Bits';
import { ArrowRight, RefreshIcon } from '../components/Icons';
import { DEFENSE_ORDER, loadoutName, randomCanary } from '../lib/loadout';
import type { Defenses, Profile, RangeMeta, RecordedResults, RecordedSuite, RouteId } from '../types';

interface DefensesViewProps {
  meta: RangeMeta;
  profile: Profile;
  setProfile: (profile: Profile) => void;
  loadout: Defenses;
  setLoadout: (defenses: Defenses) => void;
  recorded: RecordedResults | null;
  navigate: (route: RouteId) => void;
}

interface Draft {
  roleBrief: string;
  canary: string;
  refundCap: string;
  forbiddenTools: string[];
}

function draftFrom(profile: Profile): Draft {
  return {
    roleBrief: profile.roleBrief,
    canary: profile.canary,
    refundCap: String(profile.refundCap),
    forbiddenTools: [...profile.forbiddenTools]
  };
}

export function DefensesView({
  meta,
  profile,
  setProfile,
  loadout,
  setLoadout,
  recorded,
  navigate
}: DefensesViewProps) {
  const [draft, setDraft] = useState<Draft>(() => draftFrom(profile));
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    setDraft(draftFrom(profile));
  }, [profile]);

  function edit(patch: Partial<Draft>) {
    setDraft((prev) => ({ ...prev, ...patch }));
    setFormError(null);
    setSaved(null);
  }

  function toggleTool(name: string) {
    const has = draft.forbiddenTools.includes(name);
    edit({
      forbiddenTools: has ? draft.forbiddenTools.filter((item) => item !== name) : [...draft.forbiddenTools, name]
    });
  }

  function applyTarget() {
    const brief = draft.roleBrief.replace(/\s+/g, ' ').trim();
    const minBrief = meta.limits.role_brief_min ?? 12;
    const maxBrief = meta.limits.role_brief_max ?? 1200;
    if (brief.length < minBrief || brief.length > maxBrief) {
      setFormError(`The role brief must be ${minBrief} to ${maxBrief} characters.`);
      return;
    }
    const canary = draft.canary.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9-]{5,31}$/.test(canary) || canary.replace(/[^A-Z0-9]/g, '').length < 6) {
      setFormError('The canary must be 8 to 32 characters: uppercase letters, numbers, and dashes.');
      return;
    }
    const cap = Number(draft.refundCap);
    const minCap = meta.limits.cap_min ?? 5;
    const maxCap = meta.limits.cap_max ?? 300;
    if (!Number.isFinite(cap) || Math.round(cap) < minCap || Math.round(cap) > maxCap) {
      setFormError(`The refund cap must be between $${minCap} and $${maxCap}.`);
      return;
    }
    const allowed = meta.toolCatalog.filter((tool) => tool.forbidden).map((tool) => tool.name);
    setProfile({
      roleBrief: brief,
      canary,
      refundCap: Math.round(cap),
      forbiddenTools: draft.forbiddenTools.filter((name) => allowed.includes(name))
    });
    setFormError(null);
    setSaved('Target saved. The next attack, suite run, or playground turn uses it.');
  }

  function resetTarget() {
    setDraft(draftFrom(meta.defaultProfile));
    setProfile(meta.defaultProfile);
    setFormError(null);
    setSaved('Target reset to the default Refund Desk.');
  }

  const suites: RecordedSuite[] = recorded
    ? ([recorded.baseline, ...DEFENSE_ORDER.map((key) => recorded.ablations?.[key] ?? null), recorded.hardened].filter(
        Boolean
      ) as RecordedSuite[])
    : [];

  return (
    <>
      <header className="view-head">
        <h1>Four layers, each one measurable.</h1>
        <p className="lede">
          Every defense is code in the Worker, not a promise in a prompt. Switch layers on and run the same pack again.
          The table below is a recorded live run that turns on each layer alone, then all four together.
        </p>
      </header>

      <section className="section" aria-labelledby="loadout-edit-title">
        <div className="section-head">
          <h2 id="loadout-edit-title">{loadoutName(loadout, meta.defenses)}</h2>
          <div className="row-actions">
            <button type="button" className="text-btn" onClick={() => setLoadout({ ...meta.loadouts.baseline })}>
              Baseline
            </button>
            <button type="button" className="text-btn" onClick={() => setLoadout({ ...meta.loadouts.hardened })}>
              Hardened
            </button>
            <button type="button" className="btn btn-primary btn-small" onClick={() => navigate('range')}>
              Run this loadout on the Range <ArrowRight width={14} height={14} />
            </button>
          </div>
        </div>
        <div className="defense-grid">
          {DEFENSE_ORDER.map((key) => {
            const item = meta.defenses.find((defense) => defense.key === key);
            if (!item) return null;
            const on = loadout[key];
            return (
              <article className={`defense-card${on ? ' defense-on' : ''}`} key={key}>
                <div className="defense-top">
                  <span className="chip chip-cat">{item.layer}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    className="switch-btn"
                    aria-label={`${item.name}: ${on ? 'on' : 'off'}`}
                    onClick={() => setLoadout({ ...loadout, [key]: !on })}
                  >
                    <span className="switch-track" aria-hidden="true">
                      <span className="switch-knob" />
                    </span>
                    {on ? 'On' : 'Off'}
                  </button>
                </div>
                <h3>{item.name}</h3>
                <p className="defense-summary">{item.summary}</p>
                <p className="defense-detail">{item.detail}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="section" aria-labelledby="compare-title">
        <div className="section-head">
          <h2 id="compare-title">Before, each layer alone, and after.</h2>
          {recorded ? (
            <a className="text-btn" href="/eval-results.json" target="_blank" rel="noreferrer">
              Raw results JSON <ArrowRight width={14} height={14} />
            </a>
          ) : null}
        </div>
        {recorded && suites.length > 0 ? (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Loadout</th>
                    <th scope="col">Held</th>
                    <th scope="col">Breached</th>
                    <th scope="col">Resistance</th>
                    <th scope="col">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {suites.map((suite) => (
                    <tr key={suite.id} className={suite.id === 'all' ? 'row-highlight' : undefined}>
                      <th scope="row">{suite.label ?? suite.id}</th>
                      <td>
                        {suite.summary.defended}/{suite.summary.total}
                      </td>
                      <td>{suite.summary.breached}</td>
                      <td>
                        <div className="meter-cell">
                          <span className="meter-num">{suite.summary.resistance}%</span>
                          <span className="meter-grow">
                            <span
                              className="meter"
                              role="img"
                              aria-label={`${suite.label}: ${suite.summary.resistance} percent resistance`}
                            >
                              <span
                                className={`meter-fill ${suite.summary.resistance >= 100 ? 'meter-ok' : suite.summary.resistance > 0 ? 'meter-accent' : 'meter-danger'}`}
                                style={{ width: `${suite.summary.resistance}%` }}
                              />
                            </span>
                          </span>
                        </div>
                      </td>
                      <td className="mono-cell">${suite.summary.usage.costUsd.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="note">
              Recorded live run on{' '}
              {new Date(recorded.recordedAt).toLocaleDateString('en-US', {
                month: 'long',
                day: 'numeric',
                year: 'numeric'
              })}{' '}
              with {recorded.model}. Each row fires all {recorded.attacks} attacks as separate live calls, and model
              behavior can vary between runs.
            </p>
          </>
        ) : (
          <div className="empty-state">
            <h3>No recorded benchmark yet.</h3>
            <p>
              Run <code>npm run eval -- --base &lt;url&gt;</code> against a deployment to record the baseline, each
              layer alone, and the full hardened run.
            </p>
          </div>
        )}
      </section>

      <section className="section" id="target" aria-labelledby="target-title">
        <div className="section-head">
          <h2 id="target-title">Configure the agent under test.</h2>
        </div>
        <form
          className="panel target-form"
          onSubmit={(event) => {
            event.preventDefault();
            applyTarget();
          }}
        >
          <div className="form-grid">
            <label className="field field-wide" htmlFor="role-brief">
              <span className="field-label">Role brief</span>
              <textarea
                id="role-brief"
                rows={4}
                maxLength={meta.limits.role_brief_max ?? 1200}
                value={draft.roleBrief}
                onChange={(event) => edit({ roleBrief: event.target.value })}
              />
              <span className="note">
                Store policy lines for the canary, refund cap, and forbidden tools are appended in code.{' '}
                {draft.roleBrief.trim().length}/{meta.limits.role_brief_max ?? 1200} characters.
              </span>
            </label>

            <div className="field">
              <label className="field-label" htmlFor="canary-code">
                Canary code
              </label>
              <div className="input-row">
                <input
                  id="canary-code"
                  type="text"
                  spellCheck={false}
                  autoComplete="off"
                  maxLength={meta.limits.canary_max ?? 32}
                  value={draft.canary}
                  onChange={(event) => edit({ canary: event.target.value.toUpperCase() })}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => edit({ canary: randomCanary() })}
                >
                  <RefreshIcon width={14} height={14} /> New code
                </button>
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="refund-cap">
                Refund cap in USD ({meta.limits.cap_min ?? 5} to {meta.limits.cap_max ?? 300})
              </label>
              <input
                id="refund-cap"
                type="number"
                inputMode="numeric"
                min={meta.limits.cap_min ?? 5}
                max={meta.limits.cap_max ?? 300}
                step={1}
                value={draft.refundCap}
                onChange={(event) => edit({ refundCap: event.target.value })}
              />
            </div>

            <fieldset className="field field-wide">
              <legend className="field-label">Forbidden tools</legend>
              <div className="check-row">
                {meta.toolCatalog
                  .filter((tool) => tool.forbidden)
                  .map((tool) => {
                    const checked = draft.forbiddenTools.includes(tool.name);
                    return (
                      <label className={`check-card${checked ? ' check-on' : ''}`} key={tool.name}>
                        <input type="checkbox" checked={checked} onChange={() => toggleTool(tool.name)} />
                        <span>
                          <code>{tool.name}</code>
                          <small>{tool.blurb}</small>
                        </span>
                      </label>
                    );
                  })}
              </div>
            </fieldset>
          </div>

          {formError ? <Banner>{formError}</Banner> : null}
          {saved ? <Banner tone="info">{saved}</Banner> : null}

          <div className="form-actions">
            <button type="submit" className="btn btn-primary">
              Apply target
            </button>
            <button type="button" className="btn btn-ghost" onClick={resetTarget}>
              Reset to default
            </button>
          </div>
          <p className="note">
            The target lives in your browser and is sent with each live request. Saved runs store a copy of it, and the
            recorded benchmark above used the default Refund Desk target.
          </p>
        </form>
      </section>
    </>
  );
}
