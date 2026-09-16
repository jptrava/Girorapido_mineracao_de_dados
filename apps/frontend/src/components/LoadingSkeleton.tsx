export default function LoadingSkeleton() {
  const rows = Array.from({ length: 8 });

  return (
    <div className="table-container">
      <table className="table">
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
          {rows.map((_, i) => (
            <tr key={i} style={{ cursor: 'default' }}>
              <td>
                <div className="skeleton skeleton--badge" />
              </td>
              <td>
                <div className="skeleton skeleton--text" style={{ width: `${55 + Math.random() * 30}%` }} />
              </td>
              <td>
                <div className="skeleton skeleton--text" style={{ width: '60px' }} />
              </td>
              <td>
                <div className="skeleton skeleton--text" style={{ width: '40px' }} />
              </td>
              <td>
                <div className="skeleton skeleton--text" style={{ width: '90px' }} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
