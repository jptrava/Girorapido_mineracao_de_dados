import { PERIOD_LABELS } from '../types';
import type { PeriodType } from '../types';

interface PeriodFilterProps {
  value: PeriodType;
  onChange: (period: PeriodType) => void;
}

export default function PeriodFilter({ value, onChange }: PeriodFilterProps) {
  return (
    <div className="filter-bar__item">
      <select
        id="period-filter"
        className="form-select filter-bar__select"
        value={value}
        onChange={(e) => onChange(e.target.value as PeriodType)}
      >
        {(Object.keys(PERIOD_LABELS) as PeriodType[]).map((period) => (
          <option key={period} value={period}>
            Período: {PERIOD_LABELS[period]}
          </option>
        ))}
      </select>
    </div>
  );
}
