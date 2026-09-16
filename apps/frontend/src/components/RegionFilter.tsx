import { BRAZILIAN_STATES } from '../types';

interface RegionFilterProps {
  value: string;
  onChange: (region: string) => void;
}

export default function RegionFilter({ value, onChange }: RegionFilterProps) {
  const currentState = BRAZILIAN_STATES.find((s) => s.uf === value);

  return (
    <div className="region-filter-wrapper">
      <div className="region-filter-icon">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
      </div>
      <select
        id="region-filter"
        className="form-select region-select"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Selecionar Região"
      >
        {BRAZILIAN_STATES.map((state) => (
          <option key={state.uf} value={state.uf}>
            {state.name} ({state.uf})
          </option>
        ))}
      </select>
      <span className="region-badge-pill">{currentState?.uf ?? value}</span>
    </div>
  );
}
