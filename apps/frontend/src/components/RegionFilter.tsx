import { BRAZILIAN_STATES } from '../types';

interface RegionFilterProps {
  value: string;
  onChange: (region: string) => void;
}

export default function RegionFilter({ value, onChange }: RegionFilterProps) {
  return (
    <div className="filter-bar__item">
      <select
        id="region-filter"
        className="form-select filter-bar__select"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {BRAZILIAN_STATES.map((state) => (
          <option key={state.uf} value={state.uf}>
            Região: {state.name}/{state.uf}
          </option>
        ))}
      </select>
    </div>
  );
}
