import { logout } from '../services/api';

export default function Header() {
  return (
    <header className="header">
      <div className="header__logo">
        <span className="header__logo-icon">⚡</span>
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
