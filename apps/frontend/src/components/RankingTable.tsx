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

function getGiroClass(days: number | null | undefined): string {
  if (days == null) return 'giro-value giro-value--normal';
  if (days <= 15) return 'giro-value giro-value--fast';
  if (days <= 30) return 'giro-value giro-value--normal';
  return 'giro-value giro-value--slow';
}

export default function RankingTable({ items, onSelectModel }: RankingTableProps) {
  if (items.length === 0) {
    return (
      <div className="table-container">
        <div className="empty-state">
          <div className="empty-state__icon">📊</div>
          <p className="empty-state__text">
            Nenhum veículo encontrado para esta região e período.
            <br />
            Tente selecionar outra região.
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
            <th style={{ width: 60 }}></th>
            <th>Modelo</th>
            <th>Giro médio</th>
            <th>Amostra</th>
            <th>Preço médio</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr
              key={`${item.position}-${item.brandModel}`}
              onClick={() => onSelectModel(item.brandModel)}
              title={`Ver detalhes de ${item.brandModel}`}
            >
              <td>
                <span className={getPositionClass(item.position)}>
                  {item.position}
                </span>
              </td>
              <td>
                <span className="model-name">{item.brandModel}</span>
              </td>
              <td>
                <span className={getGiroClass(item.avgDaysOnMarket)}>
                  {item.avgDaysOnMarket != null ? `${Math.round(item.avgDaysOnMarket)} dias` : '—'}
                </span>
              </td>
              <td>
                <span className="sample-value">{item.sampleSize ?? '—'}</span>
              </td>
              <td>
                <span className="price-value">{formatCurrency(item.avgPrice)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

