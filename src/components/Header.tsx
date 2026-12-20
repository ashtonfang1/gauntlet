import { THEMES } from '../hooks/useTheme';
import type { RouteId } from '../types';
import { RadarMark } from './Icons';

const NAV: { id: RouteId; label: string }[] = [
  { id: 'range', label: 'Range' },
  { id: 'suite', label: 'Attack suite' },
  { id: 'playground', label: 'Playground' },
  { id: 'defenses', label: 'Defenses' },
  { id: 'method', label: 'Method' }
];

interface HeaderProps {
  route: RouteId;
  navigate: (route: RouteId) => void;
  theme: string;
  setTheme: (id: string) => void;
}

export function Header({ route, navigate, theme, setTheme }: HeaderProps) {
  return (
    <header className="site-header">
      <div className="shell header-inner">
        <button type="button" className="brand" onClick={() => navigate('range')} aria-label="Gauntlet, go to Range">
          <RadarMark className="brand-mark" />
          <span className="brand-word">GAUNTLET</span>
        </button>
        <nav className="site-nav" aria-label="Views">
          {NAV.map((item) => (
            <a
              key={item.id}
              href={`#/${item.id}`}
              className={`nav-link${route === item.id ? ' nav-active' : ''}`}
              aria-current={route === item.id ? 'page' : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <fieldset className="theme-switch">
          <legend className="sr-only">Color theme</legend>
          {THEMES.map((item) => (
            <button
              key={item.id}
              type="button"
              className="theme-dot"
              style={{ ['--dot' as string]: item.swatch }}
              aria-label={`${item.label} theme`}
              title={item.label}
              aria-pressed={theme === item.id}
              onClick={() => setTheme(item.id)}
            />
          ))}
        </fieldset>
      </div>
    </header>
  );
}
