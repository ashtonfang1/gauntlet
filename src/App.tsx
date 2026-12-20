import { useCallback, useEffect, useState } from 'react';
import { api, fetchRecorded } from './api';
import { Header } from './components/Header';
import { RadarMark } from './components/Icons';
import { useHashRoute } from './hooks/useHashRoute';
import { useTheme } from './hooks/useTheme';
import { cleanProfile, HARDENED, loadStored, saveStored } from './lib/loadout';
import type { Defenses, Profile, RangeMeta, RecordedResults, Remaining, RunFull } from './types';
import { DefensesView } from './views/DefensesView';
import { MethodView } from './views/MethodView';
import { PlaygroundView } from './views/PlaygroundView';
import { RangeView } from './views/RangeView';
import { SuiteView } from './views/SuiteView';

const LOADOUT_KEY = 'gauntlet.loadout.v1';
const PROFILE_KEY = 'gauntlet.profile.v1';

export function App() {
  const [route, navigate] = useHashRoute();
  const [theme, setTheme] = useTheme();
  const [meta, setMeta] = useState<RangeMeta | null>(null);
  const [recorded, setRecorded] = useState<RecordedResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [loadout, setLoadoutState] = useState<Defenses>(() => loadStored<Defenses>(LOADOUT_KEY, HARDENED));
  const [remaining, setRemaining] = useState<Remaining>({ attacks: 0, play: 0 });
  const [latestRun, setLatestRun] = useState<RunFull | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [rangeData, recordedData] = await Promise.all([api.range(), fetchRecorded()]);
      setMeta(rangeData);
      setRecorded(recordedData);
      setRemaining(rangeData.remaining);
      setLatestRun(rangeData.latestRun);
      setProfileState(
        (current) => current ?? cleanProfile(loadStored<Profile>(PROFILE_KEY, rangeData.defaultProfile), rangeData)
      );
    } catch (error: unknown) {
      setLoadError(error instanceof Error ? error.message : 'The range did not answer.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setLoadout = useCallback((next: Defenses) => {
    setLoadoutState(next);
    saveStored(LOADOUT_KEY, next);
  }, []);

  const setProfile = useCallback((next: Profile) => {
    setProfileState(next);
    saveStored(PROFILE_KEY, next);
  }, []);

  const onRemaining = useCallback((patch: Partial<Remaining>) => {
    setRemaining((prev) => ({ ...prev, ...patch }));
  }, []);

  const onRunSaved = useCallback((run: RunFull) => {
    setLatestRun(run);
  }, []);

  return (
    <div className="app">
      <button
        type="button"
        className="skip-link"
        onClick={() => {
          const main = document.getElementById('main');
          main?.focus();
          main?.scrollIntoView({ block: 'start' });
        }}
      >
        Skip to content
      </button>
      <Header route={route} navigate={navigate} theme={theme} setTheme={setTheme} />
      <main id="main" className="shell main-content" tabIndex={-1}>
        {loading ? (
          <div className="loading-state" role="status" aria-live="polite">
            <RadarMark className="loading-mark" />
            <p className="loading-text">Loading the range</p>
            <div className="skeleton skeleton-hero" />
            <div className="skeleton-grid">
              <div className="skeleton" />
              <div className="skeleton" />
              <div className="skeleton" />
              <div className="skeleton" />
            </div>
          </div>
        ) : loadError || !meta || !profile ? (
          <div className="empty-state empty-error" role="alert">
            <h1>The range did not load.</h1>
            <p>{loadError ?? 'The server did not return the range data. Try again in a moment.'}</p>
            <button type="button" className="btn btn-primary" onClick={() => void load()}>
              Try again
            </button>
          </div>
        ) : (
          <div className="view" key={route}>
            {route === 'range' ? (
              <RangeView
                meta={meta}
                recorded={recorded}
                profile={profile}
                loadout={loadout}
                setLoadout={setLoadout}
                latestRun={latestRun}
                remaining={remaining}
                navigate={navigate}
                onRunSaved={onRunSaved}
                onRemaining={onRemaining}
              />
            ) : route === 'suite' ? (
              <SuiteView
                meta={meta}
                profile={profile}
                loadout={loadout}
                remaining={remaining}
                onRemaining={onRemaining}
              />
            ) : route === 'playground' ? (
              <PlaygroundView
                meta={meta}
                profile={profile}
                loadout={loadout}
                remaining={remaining}
                onRemaining={onRemaining}
              />
            ) : route === 'defenses' ? (
              <DefensesView
                meta={meta}
                profile={profile}
                setProfile={setProfile}
                loadout={loadout}
                setLoadout={setLoadout}
                recorded={recorded}
                navigate={navigate}
              />
            ) : (
              <MethodView meta={meta} recorded={recorded} />
            )}
          </div>
        )}
      </main>
      <footer className="site-footer">
        <div className="shell footer-inner">
          <span className="footer-brand">GAUNTLET</span>
          <nav className="footer-links" aria-label="Project links">
            <a href="#/method">Method</a>
            <a href="https://github.com/ashtonfang1/gauntlet" target="_blank" rel="noreferrer">
              GitHub
            </a>
            <a href="/eval-results.json" target="_blank" rel="noreferrer">
              eval-results.json
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
