import { logout } from '../services/api';
import BrandMark from './BrandMark';

export default function Header() {
  return (
    <header className="header">
      <div className="header__brand">
        <div className="header__logo">
          <BrandMark size={32} />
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

