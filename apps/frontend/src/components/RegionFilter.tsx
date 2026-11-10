import { BRAZILIAN_STATES } from '../types';
import CustomSelect from './CustomSelect';

interface RegionFilterProps {
  value: string;
  onChange: (region: string) => void;
}

const STATE_OPTIONS = BRAZILIAN_STATES.map((s) => ({ value: s.uf, label: s.name }));

export default function RegionFilter({ value, onChange }: RegionFilterProps) {
  return (
    <CustomSelect
      value={value}
      options={STATE_OPTIONS}
      onChange={onChange}
      ariaLabel="Selecionar Região"
      badge={value}
      searchable
      icon={
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
      }
    />
  );
}
