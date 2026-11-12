import { useState } from 'react';
import type { FormEvent } from 'react';
import axios from 'axios';
import { Navigate, useNavigate } from 'react-router-dom';
import BrandMark from '../components/BrandMark';
import { adminLogin, isAdminAuthenticated } from '../services/admin';

/** Login do administrador (rota separada do login de lojista). */
export default function AdminLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (isAdminAuthenticated()) return <Navigate to="/painel" replace />;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError('Informe e-mail e senha.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await adminLogin(email.trim(), password);
      navigate('/painel', { replace: true });
    } catch (e) {
      const status = axios.isAxiosError(e) ? e.response?.status : undefined;
      setError(
        status === 403 ? 'Esta conta não tem acesso de administrador.'
          : status === 400 ? 'E-mail ou senha incorretos.'
          : 'Não foi possível entrar. Tente novamente em instantes.',
      );
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-page__form-side">
        <div className="login-card">
          <BrandMark size={44} />
          <div className="login-card__header">
            <div className="login-card__store-tag">Administração</div>
            <h1 className="login-card__title">Painel do admin</h1>
          </div>
          <form className="login-form" onSubmit={handleSubmit} noValidate>
            {error && (
              <div className="login-form__error" role="alert">
                <span>⚠</span>
                <span>{error}</span>
              </div>
            )}
            <div className="form-group">
              <label htmlFor="adm-email" className="form-label">E-mail</label>
              <input id="adm-email" type="email" autoComplete="username" className="form-input"
                value={email} onChange={(e) => setEmail(e.target.value)} disabled={loading} />
            </div>
            <div className="form-group">
              <label htmlFor="adm-password" className="form-label">Senha</label>
              <input id="adm-password" type="password" autoComplete="current-password" className="form-input"
                value={password} onChange={(e) => setPassword(e.target.value)} disabled={loading} />
            </div>
            <button type="submit" className="btn btn--primary login-form__submit" disabled={loading} aria-busy={loading}>
              {loading ? 'Entrando…' : 'Entrar'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
