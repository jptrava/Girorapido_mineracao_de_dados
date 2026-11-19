import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { createPortalSession, logout } from '../services/api';
import { useOpportunitiesAccess } from '../services/access';
import BrandMark from './BrandMark';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Ranking' },
  { to: '/oportunidades', label: 'Oportunidades' },
];

/** Tempo que o aviso de falha do portal fica no botão. */
const PORTAL_ERROR_MS = 4000;

export default function Header() {
  const [portalFailed, setPortalFailed] = useState(false);
  const opportunitiesLocked = useOpportunitiesAccess() === false;

  const manageSubscription = async () => {
    setPortalFailed(false);
    try {
      window.location.assign(await createPortalSession());
    } catch {
      setPortalFailed(true);
      setTimeout(() => setPortalFailed(false), PORTAL_ERROR_MS);
    }
  };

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
                {to === '/oportunidades' && opportunitiesLocked && (
                  <Lock size={13} strokeWidth={2} aria-label="Exclusivo do plano Ultimate" style={{ marginLeft: 6 }} />
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="header__actions">
        <button
          className="btn btn--ghost btn--sm"
          onClick={manageSubscription}
          title="Gerenciar cartão e cancelamento no portal do Stripe"
        >
          {portalFailed ? 'Assinatura indisponível' : 'Assinatura ↗'}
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

