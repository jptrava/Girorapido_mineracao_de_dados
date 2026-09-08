import { logout } from '../services/api';
import isotipoLogo from '../assets/logos/Isotipo_GR.png';

export default function Header() {
  return (
    <header className="header">
      <div className="header__logo">
        <img
          src={isotipoLogo}
          alt="GiroRápido"
          className="header__logo-img"
        />
        <span>GiroRápido</span>
      </div>
      <div className="header__actions">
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
