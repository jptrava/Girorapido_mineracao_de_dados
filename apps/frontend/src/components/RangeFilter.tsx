import { useState, useRef, useEffect } from 'react';
import type { RangePreset } from '../types';

export interface RangeValue {
  min: number | null;
  max: number | null;
}

/** Texto curto da faixa: "a – b", "≥ a", "≤ b" ou '' quando vazia. */
export function formatRange({ min, max }: RangeValue, format: (v: number) => string = String): string {
  if (min != null && max != null) return `${format(min)} – ${format(max)}`;
  if (min != null) return `≥ ${format(min)}`;
  if (max != null) return `≤ ${format(max)}`;
  return '';
}

/** Rótulo do atalho quando a faixa coincide com um; senão, a faixa formatada. */
export function rangeLabel(value: RangeValue, presets: RangePreset[], format: (v: number) => string = String): string {
  const preset = presets.find((p) => p.min === value.min && p.max === value.max);
  return preset ? preset.label : formatRange(value, format);
}

function parseInput(raw: string): number | null {
  if (raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

interface RangeFilterProps {
  label: string;
  value: RangeValue;
  presets: RangePreset[];
  onChange: (value: RangeValue) => void;
  format?: (v: number) => string;
  step?: number;
  unit?: string;
  align?: 'left' | 'right';
}

/**
 * Filtro de faixa: atalhos de 1 clique que preenchem min/max, e inputs livres
 * que podem ser editados depois (o valor digitado é o que vale).
 */
export default function RangeFilter({
  label,
  value,
  presets,
  onChange,
  format = String,
  step = 1,
  unit,
  align = 'left',
}: RangeFilterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const summary = rangeLabel(value, presets, format);

  useEffect(() => {
    if (!isOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const fieldLabel = unit ? `${label} (${unit})` : label;

  return (
    <div className="filter-dropdown" ref={containerRef}>
      <button
        type="button"
        className={`filter-dropdown__trigger ${summary ? 'filter-dropdown__trigger--active' : ''}`}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
      >
        <span className="filter-dropdown__label">
          {label}
          {summary && <span className="filter-dropdown__active-indicator">: {summary}</span>}
        </span>
        <svg
          className={`filter-dropdown__chevron ${isOpen ? 'filter-dropdown__chevron--open' : ''}`}
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {isOpen && (
        <div
          className={`filter-dropdown__popover range-filter__popover ${align === 'right' ? 'filter-dropdown__popover--right' : ''}`}
          role="dialog"
          aria-label={`Filtro de ${label}`}
        >
          {presets.map((preset) => {
            const isSelected = preset.min === value.min && preset.max === value.max;
            return (
              <button
                key={preset.label}
                type="button"
                className={`filter-dropdown__chip ${isSelected ? 'filter-dropdown__chip--selected' : ''}`}
                onClick={() => onChange(isSelected ? { min: null, max: null } : { min: preset.min, max: preset.max })}
                aria-pressed={isSelected}
              >
                {preset.label}
              </button>
            );
          })}

          <div className="filter-advanced-range range-filter__inputs">
            <input
              type="number"
              inputMode="numeric"
              placeholder="Mín."
              className="filter-advanced-input"
              value={value.min ?? ''}
              onChange={(e) => onChange({ ...value, min: parseInput(e.target.value) })}
              step={step}
              min={0}
              aria-label={`${fieldLabel} mínimo`}
            />
            <span className="filter-advanced-range-separator">até</span>
            <input
              type="number"
              inputMode="numeric"
              placeholder="Máx."
              className="filter-advanced-input"
              value={value.max ?? ''}
              onChange={(e) => onChange({ ...value, max: parseInput(e.target.value) })}
              step={step}
              min={0}
              aria-label={`${fieldLabel} máximo`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
