import { Link, NavLink } from 'react-router-dom';
import BrandMark from './BrandMark';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Ranking' },
  { to: '/oportunidades', label: 'Oportunidades' },
  { to: '/mineracao', label: 'Mineração KDD' },
];

export default function Header() {
  return (
    <header className="header">
      <div className="header__brand">
        <Link className="header__logo" to="/dashboard" aria-label="GiroRápido: ir para o Ranking">
          <BrandMark size={32} />
          <span className="header__brand-name">GiroRápido</span>
        </Link>
      </div>

      <nav className="segmented-control header__nav" aria-label="Navegação principal">
        {NAV_ITEMS.map(({ to, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `segmented-control__item ${isActive ? 'segmented-control__item--active' : ''}`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <span className="segmented-control__pill" />}
                <span className="segmented-control__label">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="header__actions">
        <span className="mining-badge" style={{ marginBottom: 0 }}>
          KDD · KNN · K-Means
        </span>
      </div>
    </header>
  );
}
