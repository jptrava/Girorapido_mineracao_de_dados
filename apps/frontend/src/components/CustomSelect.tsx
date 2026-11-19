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
  /** Mostra um campo de busca no topo do menu, filtrando as opções localmente. */
  searchable?: boolean;
}

const normalize = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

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
  searchable = false,
}: CustomSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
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

  const query = normalize(searchQuery.trim());
  // Busca no rótulo e no valor: no seletor de estado, "rj" acha "Rio de Janeiro".
  const visible = query
    ? allOptions.filter((o) => o.value && (normalize(o.label).includes(query) || normalize(o.value).includes(query)))
    : allOptions;

  const pick = (v: string) => {
    onChange(v);
    setIsOpen(false);
    setSearchQuery('');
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
        onClick={() => {
          setIsOpen((o) => !o);
          setSearchQuery('');
        }}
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
        <div className="custom-select__menu">
          {searchable && (
            <input
              type="text"
              autoFocus
              className="custom-select__search"
              placeholder="Buscar..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label={`Buscar em ${ariaLabel}`}
            />
          )}
          <ul className="custom-select__list" role="listbox" aria-label={ariaLabel}>
          {visible.map((o) => (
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
          {visible.length === 0 && <li className="custom-select__empty">Nenhum resultado</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
