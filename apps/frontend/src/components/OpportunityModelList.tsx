import { useEffect, useRef } from 'react';
import type { OpportunityModel } from '../types';
import { opportunityModelKey } from '../types';
import CustomSelect from './CustomSelect';

interface OpportunityModelListProps {
  models: OpportunityModel[];
  /** null = "Todos os modelos". */
  selected: OpportunityModel | null;
  onSelect: (model: OpportunityModel | null) => void;
}

function countText(count: number): string {
  if (count === 0) return 'Sem anúncios';
  return count === 1 ? '1 anúncio' : `${count} anúncios`;
}

/** Top 30 da semana (modelos de maior giro): coluna lateral no desktop, seletor em telas menores. */
export default function OpportunityModelList({ models, selected, onSelect }: OpportunityModelListProps) {
  const total = models.reduce((sum, m) => sum + m.opportunityCount, 0);
  const selectedKey = selected ? opportunityModelKey(selected) : '';
  const scrollRef = useRef<HTMLDivElement>(null);

  // Mantém o modelo ativo visível na coluna (ex.: vindo do Ranking), sem mexer na rolagem da página.
  useEffect(() => {
    const container = scrollRef.current;
    const active = container?.querySelector<HTMLElement>('[data-active]');
    if (!container || !active) return;
    if (active.offsetTop < container.scrollTop) {
      container.scrollTop = active.offsetTop;
    } else if (active.offsetTop + active.offsetHeight > container.scrollTop + container.clientHeight) {
      container.scrollTop = active.offsetTop + active.offsetHeight - container.clientHeight;
    }
  }, [selectedKey]);

  return (
    <aside className="opportunity-models">
      <div className="opportunity-models__select">
        <CustomSelect
          value={selectedKey}
          options={models.map((m) => ({
            value: opportunityModelKey(m),
            label: `#${m.rank} ${m.normalizedModel} ${m.vehicleYear}`,
          }))}
          onChange={(key) => onSelect(models.find((m) => opportunityModelKey(m) === key) ?? null)}
          allLabel="Todos os modelos"
          ariaLabel="Selecionar modelo do top 30"
          searchable
        />
      </div>

      <nav className="opportunity-models__panel" aria-label="Vendem mais rápido">
        <div className="opportunity-models__head">
          <h2 className="opportunity-models__title">Vendem mais rápido</h2>

          <button
            type="button"
            className={`opportunity-models__item ${selected === null ? 'opportunity-models__item--active' : ''}`}
            aria-current={selected === null ? 'true' : undefined}
            onClick={() => onSelect(null)}
          >
            <span className="opportunity-models__row">
              <span className="opportunity-models__name">Todos os modelos</span>
              <span className="opportunity-models__days">{countText(total)}</span>
            </span>
          </button>
        </div>

        <div className="opportunity-models__scroll" ref={scrollRef}>
          {models.map((model) => {
            const isActive = selectedKey === opportunityModelKey(model);
            return (
              <button
                key={opportunityModelKey(model)}
                type="button"
                data-active={isActive || undefined}
                className={`opportunity-models__item ${isActive ? 'opportunity-models__item--active' : ''} ${
                  model.opportunityCount === 0 ? 'opportunity-models__item--empty' : ''
                }`}
                aria-current={isActive ? 'true' : undefined}
                onClick={() => onSelect(model)}
              >
                <span className="opportunity-models__name">
                  #{model.rank} {model.normalizedModel} {model.vehicleYear}
                </span>
                <span className="opportunity-models__offers">{countText(model.opportunityCount)}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </aside>
  );
}
