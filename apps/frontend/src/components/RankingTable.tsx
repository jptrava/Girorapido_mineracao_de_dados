import { motion } from 'motion/react';
import type { RankingItem } from '../types';

interface RankingTableProps {
  items: RankingItem[];
  onSelectModel: (model: string) => void;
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

function getPositionClass(position: number): string {
  if (position === 1) return 'position-badge position-badge--1';
  if (position === 2) return 'position-badge position-badge--2';
  if (position === 3) return 'position-badge position-badge--3';
  return 'position-badge position-badge--default';
}

function getGiroStatus(days: number | null | undefined): { label: string; className: string } {
  if (days == null) return { label: '—', className: 'giro-badge--normal' };
  if (days <= 15) return { label: 'Alta Saída', className: 'giro-badge--fast' };
  if (days <= 30) return { label: 'Giro Normal', className: 'giro-badge--normal' };
  return { label: 'Giro Lento', className: 'giro-badge--slow' };
}

export default function RankingTable({ items, onSelectModel }: RankingTableProps) {
  if (items.length === 0) {
    return (
      <div className="table-container">
        <div className="empty-state">
          <div className="empty-state__icon">
            <svg
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" />
              <circle cx="7" cy="17" r="2" />
              <path d="M9 17h6" />
              <circle cx="17" cy="17" r="2" />
            </svg>
          </div>
          <p className="empty-state__text">
            Nenhum veículo encontrado para esta região e período.
            <br />
            Selecione outro estado no filtro acima para visualizar o estoque regional.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="table-container">
      <table className="table" id="ranking-table">
        <thead>
          <tr>
            <th style={{ width: 60 }}>#</th>
            <th>Veículo / Modelo</th>
            <th>Tempo de Pátio</th>
            <th>Ofertas Monitoradas</th>
            <th>Preço Médio Anunciado</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, idx) => {
            const status = getGiroStatus(item.avgDaysOnMarket);
            return (
              <motion.tr
                key={`${item.position}-${item.brandModel}`}
                onClick={() => onSelectModel(item.brandModel)}
                title={`Ver detalhes e concorrência de ${item.brandModel}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(idx * 0.02, 0.35) }}
                whileHover={{ x: 3, transition: { duration: 0.12 } }}
              >
                <td>
                  <span className={getPositionClass(item.position)}>
                    {item.position}
                  </span>
                </td>
                <td>
                  <div className="table__model-cell">
                    <span className="car-icon">
                      <svg
                        width="16"
                        height="16"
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
                    <span className="model-name">{item.brandModel}</span>
                  </div>
                </td>
                <td>
                  <div className="table__giro-cell">
                    <span className="giro-days">
                      {item.avgDaysOnMarket != null ? `${Math.round(item.avgDaysOnMarket)} dias` : '—'}
                    </span>
                    {item.avgDaysOnMarket != null && (
                      <span className={`giro-badge ${status.className}`}>
                        {status.label}
                      </span>
                    )}
                  </div>
                </td>
                <td>
                  <span className="sample-value">
                    {item.sampleSize != null ? `${item.sampleSize} ofertas` : '—'}
                  </span>
                </td>
                <td>
                  <span className="price-value">{formatCurrency(item.avgPrice)}</span>
                </td>
              </motion.tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

