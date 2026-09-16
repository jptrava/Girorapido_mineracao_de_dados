import { logout } from '../services/api';
import isotipoLogo from '../assets/logos/Isotipo_GR.png';

export default function Header() {
  return (
    <header className="header">
      <div className="header__brand">
        <div className="header__logo">
          <img
            src={isotipoLogo}
            alt="GiroRápido"
            className="header__logo-img"
          />
          <span className="header__brand-name">GiroRápido</span>
        </div>
        <span className="header__badge">Painel do Lojista</span>
      </div>

      <div className="header__actions">
        <div className="header__status" title="Base de dados do mercado automotivo">
          <span className="dot dot--green" />
          <span className="header__status-text">Mercado Regional Ativo</span>
        </div>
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

