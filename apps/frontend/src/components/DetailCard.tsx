import { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import type { PeriodType, RankingDetail, RankingRowKey } from '../types';
import { getRankingDetail } from '../services/api';
import { rowLabel } from '../utils/matrixUtils';
import MetricCards from './MetricCards';

interface DetailModalProps {
  region: string;
  /** Cidade do filtro atual; vazio = UF inteira. */
  city: string;
  period: PeriodType;
  row: RankingRowKey;
  onClose: () => void;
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

function formatMileage(km: number | null | undefined): string {
  if (km == null) return '—';
  return km.toLocaleString('pt-BR') + ' km';
}

function formatDays(value: number | null | undefined): string {
  return value == null ? '—' : `${Math.round(value)} dias`;
}

export default function DetailModal({ region, city, period, row, onClose }: DetailModalProps) {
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
              <span className="modal__tag-type">Mercado Concorrente</span>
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

              {detail.otherYears.length > 0 && (
                <>
                  <div className="modal__section-header">
                    <h3 className="modal__section-title">Comparativo de Anos</h3>
                    <p className="modal__section-sub">
                      {row.vehicleYear ? 'Outros anos' : 'Anos'} de {row.normalizedModel} no mesmo mercado e período
                    </p>
                  </div>
                  <div className="table-container">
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
                  Anúncios ativos de outras lojas e concessionárias, do mais barato ao mais caro
                </p>
              </div>

              {detail.listings.length === 0 ? (
                <div className="empty-state" style={{ padding: '30px 0' }}>
                  <p className="empty-state__text">Nenhum anúncio ativo desta linha no momento.</p>
                </div>
              ) : (
                <div className="table-container table-container--scroll">
                  <table className="table detail-table">
                    <thead>
                      <tr>
                        <th>Loja / Revenda</th>
                        <th>Preço Anunciado</th>
                        <th>Ano</th>
                        <th>Versão / Motorização</th>
                        <th>Quilometragem</th>
                        <th>Cidade</th>
                        <th>Anunciado há</th>
                        <th>Anúncio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.listings.map((listing, idx) => (
                        <tr key={idx} style={{ cursor: 'default' }}>
                          <td>
                            <div className="dealer-name">
                              <span className="dealer-icon">🏪</span>
                              <span>{listing.store ?? '—'}</span>
                            </div>
                          </td>
                          <td>
                            <span className="price-value price-value--bold">
                              {formatCurrency(listing.price)}
                            </span>
                          </td>
                          <td>
                            <span className="year-badge">{listing.vehicleYear ?? '—'}</span>
                          </td>
                          <td title={listing.transmission ?? undefined}>
                            {[listing.engine && !listing.version?.includes(listing.engine) ? listing.engine : null, listing.version]
                              .filter(Boolean)
                              .join(' · ') || '—'}
                          </td>
                          <td>{formatMileage(listing.mileage)}</td>
                          <td>{listing.city ?? '—'}</td>
                          <td>{formatDays(listing.daysOnLot)}</td>
                          <td>
                            {listing.originalUrl ? (
                              <a
                                href={listing.originalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="link-btn"
                                title="Ver anúncio original da loja"
                              >
                                Ver oferta ↗
                              </a>
                            ) : '—'}
                          </td>
                        </tr>
                      ))}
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
