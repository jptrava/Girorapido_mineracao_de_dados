import { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Lock } from 'lucide-react';
import { openUpgradeTab } from '../services/upgrade';
import type { PeriodType, RankingDetail, RankingRowKey } from '../types';
import { getOpportunityModels, getRankingDetail } from '../services/api';
import { rowLabel } from '../utils/matrixUtils';
import MetricCards from './MetricCards';

interface DetailModalProps {
  region: string;
  /** Cidade do filtro atual; vazio = UF inteira. */
  city: string;
  period: PeriodType;
  row: RankingRowKey;
  onClose: () => void;
  /** Mostra o atalho para as oportunidades de particular do modelo (só no Ranking). */
  showOpportunities?: boolean;
  /** Plano Padrão: mostra o botão com cadeado, só para indicar que a feature existe no Ultimate. */
  opportunitiesLocked?: boolean;
}

function formatCurrency(value: number | null | undefined): string {
  if (value == null) return '—';
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

/** "45 mil km" / "800 km": leitura rápida na linha compacta. */
function formatMileage(km: number | null | undefined): string {
  if (km == null) return '—';
  if (km < 1000) return `${km.toLocaleString('pt-BR')} km`;
  return `${Math.round(km / 1000).toLocaleString('pt-BR')} mil km`;
}

/** Abaixo disso a diferença para o preço de mercado é ruído: "no preço de mercado". */
const MARKET_TOLERANCE = 0.02;

/** Selo do preço da oferta comparado ao preço de mercado da linha. */
function marketBadge(price: number, marketPrice: number | null | undefined) {
  if (marketPrice == null || marketPrice <= 0) return null;
  const diff = (price - marketPrice) / marketPrice;
  const pct = Math.round(Math.abs(diff) * 100);
  if (Math.abs(diff) < MARKET_TOLERANCE) {
    return { label: 'No preço de mercado', className: 'market-badge--even' };
  }
  return diff < 0
    ? { label: `▼ ${pct}% abaixo do mercado`, className: 'market-badge--below' }
    : { label: `▲ ${pct}% acima do mercado`, className: 'market-badge--above' };
}

function openListing(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

function formatDays(value: number | null | undefined): string {
  return value == null ? '—' : `${Math.round(value)} dias`;
}

export default function DetailModal({ region, city, period, row, onClose, showOpportunities = false, opportunitiesLocked = false }: DetailModalProps) {
  const [opportunityCount, setOpportunityCount] = useState(0);
  const [upgradeFailed, setUpgradeFailed] = useState(false);
  const [detail, setDetail] = useState<RankingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getRankingDetail(region, row, city, period);
      setDetail(data);
    } catch {
      setError('Erro ao carregar detalhes do veículo.');
    } finally {
      setLoading(false);
    }
  }, [region, row, city, period]);

  // Só modelo + ano do top 30 tem oportunidades; se a consulta falhar, o atalho não aparece.
  useEffect(() => {
    if (!showOpportunities || !row.vehicleYear) return;
    let isCurrent = true;
    getOpportunityModels(region)
      .then((models) => {
        const target = models.find(
          (m) => m.normalizedModel === row.normalizedModel && m.vehicleYear === row.vehicleYear
        );
        if (isCurrent) setOpportunityCount(target?.opportunityCount ?? 0);
      })
      .catch(() => { if (isCurrent) setOpportunityCount(0); });
    return () => {
      isCurrent = false;
    };
  }, [showOpportunities, region, row]);

  useEffect(() => {
    void fetchDetail();
  }, [fetchDetail]);

  // Close on Escape key
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <motion.div
      className="modal-overlay"
      onClick={onClose}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <motion.div
        className="modal"
        onClick={(e: React.MouseEvent) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ type: 'spring', damping: 26, stiffness: 320 }}
      >
        <div className="modal__header">
          <div className="modal__title-box">
            <div className="modal__pre-title">
              <span className="modal__tag-region">Região: {region}{city && ` · ${city}`}</span>
            </div>
            <h2 className="modal__title">
              <span className="modal__car-icon">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" />
                  <circle cx="7" cy="17" r="2" />
                  <path d="M9 17h6" />
                  <circle cx="17" cy="17" r="2" />
                </svg>
              </span>
              {rowLabel(row)}
            </h2>
          </div>
          <motion.button
            className="modal__close"
            onClick={onClose}
            aria-label="Fechar"
            whileHover={{ scale: 1.12, rotate: 90 }}
            whileTap={{ scale: 0.92 }}
            transition={{ duration: 0.15 }}
          >
            ✕
          </motion.button>
        </div>

        <div className="modal__body">
          {loading && (
            <div style={{ padding: '40px 0', textAlign: 'center' }}>
              <span className="spinner" style={{ width: 28, height: 28 }} />
            </div>
          )}

          {error && (
            <div className="login-form__error" style={{ marginBottom: 16 }}>
              ⚠ {error}
            </div>
          )}

          {!loading && !error && detail && (
            <>
              <MetricCards detail={detail} />

              {opportunitiesLocked && (
                <button
                  type="button"
                  className="btn btn--blue btn--sm modal__opportunity-link"
                  onClick={() => openUpgradeTab().catch(() => setUpgradeFailed(true))}
                  title="Exclusivo do plano Ultimate: abre a página de upgrade"
                >
                  <Lock size={14} strokeWidth={2} aria-hidden="true" />
                  {upgradeFailed ? 'Upgrade indisponível' : 'Oportunidades'}
                  <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
                </button>
              )}

              {opportunityCount > 0 && (
                <Link
                  className="btn btn--primary btn--sm modal__opportunity-link"
                  to={`/oportunidades?${new URLSearchParams({
                    uf: region,
                    modelo: row.normalizedModel,
                    ano: String(row.vehicleYear),
                  })}`}
                >
                  Ver {opportunityCount === 1 ? '1 oportunidade' : `${opportunityCount} oportunidades`} de particular
                </Link>
              )}

              {detail.otherYears.length > 0 && (
                <>
                  <div className="modal__section-header">
                    <h3 className="modal__section-title">Comparativo de Anos</h3>
                    <p className="modal__section-sub">
                      {row.vehicleYear ? 'Outros anos' : 'Anos'} de {row.normalizedModel} no mesmo mercado e período
                    </p>
                  </div>
                  <div className="table-container table-container--limitado">
                    <table className="table detail-table">
                      <thead>
                        <tr>
                          <th>Ano</th>
                          <th>Preço de Mercado</th>
                          <th>Dias para Vender</th>
                          <th>Vendas</th>
                          <th>Estoque</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.otherYears.map((y) => (
                          <tr key={y.vehicleYear} style={{ cursor: 'default' }}>
                            <td><span className="year-badge">{y.vehicleYear}</span></td>
                            <td><span className="price-value">{formatCurrency(y.medianPriceActive)}</span></td>
                            <td>{formatDays(y.medianDaysOnLot)}</td>
                            <td>{y.soldCount}</td>
                            <td>{y.activeCount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              <div className="modal__section-header">
                <h3 className="modal__section-title">
                  Ofertas Concorrentes ({detail.listings.length < detail.listingsTotal
                    ? `mostrando ${detail.listings.length} de ${detail.listingsTotal}`
                    : detail.listingsTotal})
                </h3>
                <p className="modal__section-sub">
                  Anúncios ativos de outras lojas e concessionárias, do mais barato ao mais caro. Clique na linha para abrir o anúncio.
                </p>
              </div>

              {detail.listings.length === 0 ? (
                <div className="empty-state" style={{ padding: '30px 0' }}>
                  <p className="empty-state__text">Nenhum anúncio ativo desta linha no momento.</p>
                </div>
              ) : (
                <div className="table-container table-container--scroll">
                  <table className="table detail-table offers-table">
                    <thead>
                      <tr>
                        <th>Loja / Versão</th>
                        <th>Preço</th>
                        <th>Ano · Km / Local</th>
                        <th aria-label="Anúncio" />
                      </tr>
                    </thead>
                    <tbody>
                      {detail.listings.map((listing, idx) => {
                        const url = listing.originalUrl;
                        const badge = marketBadge(listing.price, detail.metrics.medianPriceActive);
                        const version = [
                          listing.engine && !listing.version?.includes(listing.engine) ? listing.engine : null,
                          listing.version,
                        ].filter(Boolean).join(' · ');
                        return (
                          <tr
                            key={idx}
                            className={url ? 'offers-table__row--link' : undefined}
                            onClick={url ? () => openListing(url) : undefined}
                            title={url ? 'Abrir anúncio original em outra aba' : undefined}
                          >
                            <td>
                              <div className="offer-cell">
                                <span className="offer-cell__main dealer-name">
                                  <span className="dealer-icon">🏪</span>
                                  <span>{listing.store ?? 'Loja não informada'}</span>
                                </span>
                                <span className="offer-cell__sub" title={listing.transmission ?? undefined}>
                                  {version || '—'}
                                </span>
                              </div>
                            </td>
                            <td>
                              <div className="offer-cell">
                                <span className="offer-cell__main price-value price-value--bold">
                                  {formatCurrency(listing.price)}
                                </span>
                                {badge && (
                                  <span className={`market-badge ${badge.className}`}>{badge.label}</span>
                                )}
                              </div>
                            </td>
                            <td>
                              <div className="offer-cell">
                                <span className="offer-cell__main">
                                  <span className="year-badge">{listing.vehicleYear ?? '—'}</span>
                                  {' · '}
                                  {formatMileage(listing.mileage)}
                                </span>
                                <span className="offer-cell__sub">
                                  {listing.city ?? '—'} · há {formatDays(listing.daysOnLot)}
                                </span>
                              </div>
                            </td>
                            <td className="offers-table__action">
                              {url ? (
                                <a
                                  href={url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="link-btn"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  Ver oferta ↗
                                </a>
                              ) : (
                                <span className="offer-cell__sub">Sem link</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
