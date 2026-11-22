import { useState } from 'react';
import type { OpportunityItem, RankingRowKey } from '../types';
import { formatBRL } from '../utils/matrixUtils';

interface OpportunityCardProps {
  item: OpportunityItem;
  /** Sem ele o card não é clicável (lista de um modelo já selecionado). */
  onSelect?: (row: RankingRowKey) => void;
}

const DAY_MS = 86_400_000;

function formatKm(km: number): string {
  return km < 1000 ? `${km} km` : `${Math.round(km / 1000)} mil km`;
}

function daysAgo(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / DAY_MS);
  if (days <= 0) return 'hoje';
  return days === 1 ? 'há 1 dia' : `há ${days} dias`;
}

/** Card de um anúncio de particular: foto, dados do carro e margem estimada. */
export default function OpportunityCard({ item, onSelect }: OpportunityCardProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = item.imageUrl !== null && !imageFailed;
  const location = [item.city, item.neighborhood].filter(Boolean).join(' · ');
  const title = `${item.normalizedModel} ${item.vehicleYear}`;

  return (
    <article
      className={`opportunity-card ${onSelect ? 'opportunity-card--clickable' : ''}`}
      onClick={onSelect ? () => onSelect({ normalizedModel: item.normalizedModel, vehicleYear: item.vehicleYear }) : undefined}
    >
      <div className="opportunity-card__media">
        {showImage ? (
          <img
            className="opportunity-card__image"
            src={item.imageUrl ?? undefined}
            alt={title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <svg role="img" aria-label="Foto indisponível" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 17H3v-5l2-5a2 2 0 0 1 1.9-1.3h10.2A2 2 0 0 1 19 7l2 5v5h-2" />
            <path d="M3 12h18M9 17h6" />
            <circle cx="7" cy="17" r="2" />
            <circle cx="17" cy="17" r="2" />
          </svg>
        )}
      </div>

      <div className="opportunity-card__body">
        {/* Sem onClick próprio: o clique sobe para o card; o botão dá acesso pelo teclado. */}
        {onSelect ? (
          <button type="button" className="opportunity-card__title">{title}</button>
        ) : (
          <h3 className="opportunity-card__title">{item.version ?? title}</h3>
        )}
        {onSelect && item.version && <p className="opportunity-card__version">{item.version}</p>}

        {(item.verify || item.hasAuction === true || item.isSettled === false) && (
          <div className="opportunity-card__tags">
            {item.verify && (
              <span
                className="opportunity-card__tag opportunity-card__tag--warning"
                title="Desconto muito acima do normal: pode ser golpe ou erro de digitação"
              >
                Verifique
              </span>
            )}
            {item.hasAuction === true && (
              <span className="opportunity-card__tag opportunity-card__tag--danger">Leilão</span>
            )}
            {item.isSettled === false && (
              <span className="opportunity-card__tag opportunity-card__tag--warning">Não quitado</span>
            )}
          </div>
        )}

        <ul className="opportunity-card__facts">
          <li>{item.mileage === null ? 'Km não informada' : formatKm(item.mileage)}</li>
          {location && <li>{location}</li>}
          <li>Anunciado {daysAgo(item.publishedAt ?? item.firstSeenAt)}</li>
        </ul>
      </div>

      <div className="opportunity-card__panel">
        <div className="opportunity-card__price">
          <span>{formatBRL(item.price)}</span>
          {item.oldPrice !== null && item.oldPrice > item.price && <s>{formatBRL(item.oldPrice)}</s>}
        </div>

        <p className="opportunity-card__context">
          Preço FIPE {formatBRL(item.referencePrice)}
        </p>

        <span
          className="opportunity-card__label"
          title="Preço FIPE menos o preço do anúncio. Não desconta custos."
        >
          Margem estimada
        </span>
        <strong className={`opportunity-card__margin ${item.marginValue <= 0 ? 'opportunity-card__margin--none' : ''}`}>
          {item.marginValue > 0 && '+'}{formatBRL(item.marginValue)} <small>({item.marginPercent.toLocaleString('pt-BR')}%)</small>
        </strong>

        <a
          className="btn btn--primary btn--sm opportunity-card__link"
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
        >
          Ver oferta ↗
        </a>
      </div>
    </article>
  );
}
