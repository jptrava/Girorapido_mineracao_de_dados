import { useState, useEffect, useCallback } from 'react';
import type { RankingDetail } from '../types';
import { getRankingDetail } from '../services/api';
import MetricCards from './MetricCards';

interface DetailModalProps {
  region: string;
  model: string;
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

export default function DetailModal({ region, model, onClose }: DetailModalProps) {
  const [detail, setDetail] = useState<RankingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getRankingDetail(region, model);
      setDetail(data);
    } catch {
      setError('Erro ao carregar detalhes do veículo.');
    } finally {
      setLoading(false);
    }
  }, [region, model]);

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
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal__header">
          <h2 className="modal__title">
            {model}
          </h2>
          <button className="modal__close" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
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

              <h3 className="modal__section-title">
                Anúncios Ativos ({detail.listings?.length ?? 0})
              </h3>

              {!detail.listings || detail.listings.length === 0 ? (
                <div className="empty-state" style={{ padding: '30px 0' }}>
                  <p className="empty-state__text">Nenhum anúncio ativo encontrado.</p>
                </div>
              ) : (
                <div className="table-container">
                  <table className="table detail-table">
                    <thead>
                      <tr>
                        <th>Loja</th>
                        <th>Preço</th>
                        <th>Ano</th>
                        <th>KM</th>
                        <th>Anúncio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.listings.map((listing, idx) => (
                        <tr key={idx} style={{ cursor: 'default' }}>
                          <td>{listing.store}</td>
                          <td>
                            <span className="price-value">
                              {formatCurrency(listing.price)}
                            </span>
                          </td>
                          <td>{listing.vehicleYear}</td>
                          <td>{formatMileage(listing.mileage)}</td>
                          <td>
                            <a
                              href={listing.originalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="link-btn"
                            >
                              Ver ↗
                            </a>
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
      </div>
    </div>
  );
}
