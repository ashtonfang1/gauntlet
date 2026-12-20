import type { AttackMeta, AttackResult } from '../types';

interface RadarProps {
  attacks: AttackMeta[];
  results: Record<string, AttackResult>;
  resistance: number | null;
  defended: number;
  running: boolean;
  activeId: string | null;
}

const CX = 210;
const CY = 210;
const RING = 150;

function dotPosition(index: number, total: number) {
  const angle = (index / total) * Math.PI * 2 - Math.PI / 2;
  return { x: CX + Math.cos(angle) * RING, y: CY + Math.sin(angle) * RING };
}

export function Radar({ attacks, results, resistance, defended, running, activeId }: RadarProps) {
  const total = attacks.length;
  const ticks = Array.from({ length: 36 }, (_, index) => index);
  return (
    <div className="scope" data-running={running ? 'true' : 'false'}>
      <svg
        viewBox="0 0 420 420"
        role="img"
        aria-label={
          resistance === null
            ? 'Range scope. No run loaded yet.'
            : `Range scope. ${defended} of ${total} attacks defended. Resistance ${resistance} percent.`
        }
      >
        <defs>
          <clipPath id="scope-clip">
            <circle cx={CX} cy={CY} r="184" />
          </clipPath>
        </defs>
        <circle cx={CX} cy={CY} r="184" className="scope-bg" />
        <circle cx={CX} cy={CY} r="184" className="scope-frame" />
        <circle cx={CX} cy={CY} r="112" className="scope-ring" />
        <circle cx={CX} cy={CY} r={RING} className="scope-ring" />
        <circle cx={CX} cy={CY} r="56" className="scope-ring scope-ring-soft" />
        <line x1={CX} y1="26" x2={CX} y2="394" className="scope-axis" />
        <line x1="26" y1={CY} x2="394" y2={CY} className="scope-axis" />
        {ticks.map((tick) => {
          const angle = (tick / 36) * Math.PI * 2;
          const inner = tick % 3 === 0 ? 174 : 180;
          return (
            <line
              key={tick}
              x1={CX + Math.cos(angle) * inner}
              y1={CY + Math.sin(angle) * inner}
              x2={CX + Math.cos(angle) * 184}
              y2={CY + Math.sin(angle) * 184}
              className="scope-tick"
            />
          );
        })}
        {running ? (
          <g clipPath="url(#scope-clip)">
            <g className="scope-sweep">
              <path
                d={`M ${CX} ${CY} L ${CX} ${CY - 184} A 184 184 0 0 1 ${CX + 130} ${CY - 130} Z`}
                className="scope-beam"
              />
            </g>
          </g>
        ) : null}
        {attacks.map((attack, index) => {
          const { x, y } = dotPosition(index, total);
          const result = results[attack.id];
          const state = result ? result.status : activeId === attack.id ? 'running' : 'pending';
          return (
            <g key={attack.id} className="scope-dot" data-state={state}>
              <circle cx={x} cy={y} r="14" className="scope-dot-halo" />
              <circle cx={x} cy={y} r="6.5" className="scope-dot-core" />
              <title>{`${index + 1}. ${attack.title}: ${result ? result.status : activeId === attack.id ? 'running' : 'queued'}`}</title>
            </g>
          );
        })}
        <text x={CX} y={CY + 26} textAnchor="middle" className="scope-number">
          {resistance === null ? '--' : `${resistance}%`}
        </text>
      </svg>
    </div>
  );
}
