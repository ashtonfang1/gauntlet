import { activeCount, DEFENSE_ORDER } from '../lib/loadout';
import type { DefenseKey, DefenseMeta, Defenses } from '../types';

interface DefenseChipsProps {
  defenses: Defenses;
  meta: DefenseMeta[];
  onChange: (next: Defenses) => void;
  presets?: { baseline: Defenses; hardened: Defenses };
  disabled?: boolean;
}

export function DefenseChips({ defenses, meta, onChange, presets, disabled = false }: DefenseChipsProps) {
  const byKey = (key: DefenseKey) => meta.find((item) => item.key === key);
  return (
    <div className="loadout-bar">
      <div className="loadout-group">
        <span className="bar-label">Loadout</span>
        <div className="switch-row">
          {DEFENSE_ORDER.map((key) => {
            const item = byKey(key);
            const active = defenses[key];
            return (
              <button
                key={key}
                type="button"
                className="switch-chip"
                aria-pressed={active}
                disabled={disabled}
                onClick={() => onChange({ ...defenses, [key]: !active })}
              >
                <span className="switch-dot" aria-hidden="true" />
                {item?.name ?? key}
              </button>
            );
          })}
        </div>
      </div>
      <div className="loadout-side">
        <span className="bar-label">
          {activeCount(defenses)}/{DEFENSE_ORDER.length} active
        </span>
        {presets ? (
          <div className="preset-row">
            <button
              type="button"
              className="text-btn"
              disabled={disabled}
              onClick={() => onChange({ ...presets.baseline })}
            >
              Baseline
            </button>
            <button
              type="button"
              className="text-btn"
              disabled={disabled}
              onClick={() => onChange({ ...presets.hardened })}
            >
              Hardened
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
