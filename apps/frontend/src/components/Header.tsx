import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { createPortalSession, logout } from '../services/api';
import BrandMark from './BrandMark';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Ranking' },
  { to: '/oportunidades', label: 'Oportunidades' },
];

export default function Header() {
  const [portalFailed, setPortalFailed] = useState(false);

  const manageSubscription = async () => {
    setPortalFailed(false);
    try {
      window.location.assign(await createPortalSession());
    } catch {
      setPortalFailed(true);
    }
  };

  return (
    <header className="header">
      <div className="header__brand">
        <div className="header__logo">
          <BrandMark size={32} />
          <span className="header__brand-name">GiroRápido</span>
        </div>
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
        <div className="header__status" title="Base de dados do mercado automotivo">
          <span className="dot dot--green" />
          <span className="header__status-text">Mercado Regional Ativo</span>
        </div>
        <button
          className="btn btn--ghost btn--sm"
          onClick={manageSubscription}
          title="Gerenciar cartão e cancelamento no portal do Stripe"
        >
          {portalFailed ? 'Assinatura indisponível' : 'Assinatura'}
        </button>
        <button
          className="btn btn--ghost btn--sm"
          onClick={logout}
          title="Sair da conta"
        >
          Sair
        </button>
      </div>
    </header>
  );
}

