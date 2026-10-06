import { motion } from 'motion/react';

interface SegmentedControlProps<T extends string> {
  value: T;
  labels: Record<T, string>;
  onChange: (value: T) => void;
  ariaLabel: string;
  /** layoutId da pílula animada; precisa ser único por instância na tela. */
  pillId: string;
}

/** Abas segmentadas com pílula animada (período, nível do ranking...). */
export default function SegmentedControl<T extends string>({
  value,
  labels,
  onChange,
  ariaLabel,
  pillId,
}: SegmentedControlProps<T>) {
  const options = Object.keys(labels) as T[];

  return (
    <div className="segmented-control" role="tablist" aria-label={ariaLabel}>
      {options.map((option) => {
        const isActive = value === option;
        return (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`segmented-control__item ${isActive ? 'segmented-control__item--active' : ''}`}
            onClick={() => onChange(option)}
          >
            {isActive && (
              <motion.div
                layoutId={pillId}
                className="segmented-control__pill"
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
            <span className="segmented-control__label">{labels[option]}</span>
          </button>
        );
      })}
    </div>
  );
}
