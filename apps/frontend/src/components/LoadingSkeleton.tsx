export default function LoadingSkeleton() {
  const kpis = Array.from({ length: 4 });
  const rows = Array.from({ length: 7 });

  return (
    <div className="dashboard-skeleton-layout" aria-busy="true" aria-label="Carregando dados do pátio">
      {/* KPI Bar Skeleton */}
      <div className="dashboard-kpi-bar" style={{ marginBottom: 20 }}>
        {kpis.map((_, i) => (
          <div key={i} className="metric-card">
            <div className="metric-card__header">
              <div className="skeleton skeleton--text" style={{ width: '60%', height: 12 }} />
              <div className="skeleton skeleton--badge" style={{ width: 32, height: 32, borderRadius: 8 }} />
            </div>
            <div className="skeleton skeleton--text" style={{ width: '45%', height: 26, margin: '10px 0 6px' }} />
            <div className="skeleton skeleton--text" style={{ width: '75%', height: 11 }} />
          </div>
        ))}
      </div>

      {/* Side-by-side Analytics Grid Skeleton */}
      <div className="dashboard__analytics-grid">
        {/* Left: Matrix Panel Skeleton */}
        <div className="matrix-panel" style={{ minHeight: 540 }}>
          <div className="matrix-panel__header">
            <div>
              <div className="skeleton skeleton--text" style={{ width: 180, height: 18, marginBottom: 8 }} />
              <div className="skeleton skeleton--text" style={{ width: 260, height: 12 }} />
            </div>
            <div className="skeleton skeleton--text" style={{ width: 220, height: 28, borderRadius: 16 }} />
          </div>

          <div
            className="skeleton"
            style={{
              flex: 1,
              width: '100%',
              minHeight: 340,
              borderRadius: 8,
              margin: '16px 0',
            }}
          />

          <div className="matrix-panel__footer">
            <div className="skeleton skeleton--text" style={{ width: 240, height: 14 }} />
            <div className="skeleton skeleton--text" style={{ width: 140, height: 14 }} />
          </div>
        </div>

        {/* Right: Table Card Skeleton */}
        <div className="table-card" style={{ minHeight: 540 }}>
          <div className="table-card__header">
            <div className="table-card__title-row">
              <div>
                <div className="skeleton skeleton--text" style={{ width: 140, height: 18, marginBottom: 8 }} />
                <div className="skeleton skeleton--text" style={{ width: 190, height: 12 }} />
              </div>
            </div>
            <div className="skeleton skeleton--text" style={{ width: '100%', height: 34, borderRadius: 6 }} />
          </div>

          <div className="table-scroll-container">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 44 }}>#</th>
                  <th>Modelo</th>
                  <th>Tempo de Pátio</th>
                  <th>Ofertas</th>
                  <th style={{ textAlign: 'right' }}>Preço Médio</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((_, i) => (
                  <tr key={i} style={{ cursor: 'default' }}>
                    <td>
                      <div className="skeleton skeleton--badge" style={{ width: 24, height: 24 }} />
                    </td>
                    <td>
                      <div className="skeleton skeleton--text" style={{ width: `${50 + (i % 3) * 15}%`, height: 14 }} />
                    </td>
                    <td>
                      <div className="skeleton skeleton--text" style={{ width: 70, height: 14 }} />
                    </td>
                    <td>
                      <div className="skeleton skeleton--text" style={{ width: 40, height: 14 }} />
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="skeleton skeleton--text" style={{ width: 85, height: 14, marginLeft: 'auto' }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="table-card__footer">
            <div style={{ padding: '12px 16px', display: 'flex', justifyContent: 'center' }}>
              <div className="skeleton skeleton--text" style={{ width: 180, height: 26, borderRadius: 6 }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
