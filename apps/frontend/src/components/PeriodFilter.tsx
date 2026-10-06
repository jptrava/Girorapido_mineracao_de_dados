import { PERIOD_LABELS } from '../types';
import type { PeriodType } from '../types';
import SegmentedControl from './SegmentedControl';

interface PeriodFilterProps {
  value: PeriodType;
  onChange: (period: PeriodType) => void;
}

export default function PeriodFilter({ value, onChange }: PeriodFilterProps) {
  return (
    <SegmentedControl
      value={value}
      labels={PERIOD_LABELS}
      onChange={onChange}
      ariaLabel="Filtro de Período"
      pillId="activePeriodPill"
    />
  );
}
