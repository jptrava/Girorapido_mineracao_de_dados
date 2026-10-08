import { useState, useRef, useEffect, type ReactNode } from 'react';
import './CustomSelect.css';

export interface SelectOption {
  value: string;
  label: string;
}

interface CustomSelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  /** Rótulo da opção vazia ("Todas as ..."); omitido = sem opção vazia. */
  allLabel?: string;
  disabled?: boolean;
  ariaLabel: string;
  title?: string;
  icon?: ReactNode;
  badge?: string;
  /** pill = filtro de região/cidade; toolbar = mesmo visual dos dropdowns da lista. */
  variant?: 'pill' | 'toolbar';
}

export default function CustomSelect({
  value,
  options,
  onChange,
  allLabel,
  disabled = false,
  ariaLabel,
  title,
  icon,
  badge,
  variant = 'pill',
}: CustomSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onClick = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setIsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  const allOptions = allLabel ? [{ value: '', label: allLabel }, ...options] : options;
  const current = allOptions.find((o) => o.value === value);
  const isActive = value !== '';

  const pick = (v: string) => {
    onChange(v);
    setIsOpen(false);
  };

  const wrapperClass =
    variant === 'pill'
      ? `region-filter-wrapper custom-select ${disabled ? 'custom-select--disabled' : ''}`
      : 'filter-dropdown custom-select';
  const triggerClass =
    variant === 'pill'
      ? 'custom-select__trigger'
      : `filter-dropdown__trigger ${isActive ? 'filter-dropdown__trigger--active' : ''}`;

  return (
    <div ref={containerRef} className={wrapperClass} title={title}>
      {icon && <span className="region-filter-icon">{icon}</span>}
      <button
        type="button"
        className={triggerClass}
        onClick={() => setIsOpen((o) => !o)}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
      >
        <span className="custom-select__value">{current?.label ?? allLabel ?? ''}</span>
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
      {badge && <span className="region-badge-pill">{badge}</span>}

      {isOpen && (
        <ul className="custom-select__menu" role="listbox" aria-label={ariaLabel}>
          {allOptions.map((o) => (
            <li key={o.value || '__all'}>
              <button
                type="button"
                role="option"
                aria-selected={o.value === value}
                className={`custom-select__option ${o.value === value ? 'custom-select__option--selected' : ''}`}
                onClick={() => pick(o.value)}
              >
                {o.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
