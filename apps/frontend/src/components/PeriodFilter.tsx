import { motion } from 'motion/react';
import { PERIOD_LABELS } from '../types';
import type { PeriodType } from '../types';

interface PeriodFilterProps {
  value: PeriodType;
  onChange: (period: PeriodType) => void;
}

export default function PeriodFilter({ value, onChange }: PeriodFilterProps) {
  const periods = Object.keys(PERIOD_LABELS) as PeriodType[];

  return (
    <div className="segmented-control" role="tablist" aria-label="Filtro de Período">
      {periods.map((period) => {
        const isActive = value === period;
        return (
          <button
            key={period}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`segmented-control__item ${isActive ? 'segmented-control__item--active' : ''}`}
            onClick={() => onChange(period)}
          >
            {isActive && (
              <motion.div
                layoutId="activePeriodPill"
                className="segmented-control__pill"
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
            <span className="segmented-control__label">{PERIOD_LABELS[period]}</span>
          </button>
        );
      })}
    </div>
  );
}
