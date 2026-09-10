import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { login } from '../services/api';
import isotipoLogo from '../assets/logos/Isotipo_GR.png';
import horizontalLogo from '../assets/logos/Horizontal_GR.jpeg';
import dealershipImg from '../assets/images/GiroRapido_loja1.jpeg';

export default function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError('Informe seu e-mail.');
      return;
    }
    if (!password.trim()) {
      setError('Informe sua senha.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('E-mail inválido.');
      return;
    }

    setLoading(true);
    try {
      await login({ email, password });
      navigate('/', { replace: true });
    } catch {
      setError('Credenciais inválidas. Verifique seu e-mail e senha.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      {/* Left side — Dealership Showroom & Lot Intelligence */}
      <div className="login-page__image-side">
        <img
          src={dealershipImg}
          alt="Concessionária e Pátio GiroRápido"
          className="login-page__bg-image"
        />
        <div className="login-page__image-overlay" />

        <div className="login-page__dealer-badge">
          <span className="dot dot--green" />
          Inteligência de Pátio para Lojistas
        </div>

        {/* Top Lot KPI Card */}
        <div className="login-page__glass-card login-page__glass-card--top">
          <div className="login-page__glass-badge">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 14v-4" />
              <path d="M3.34 19a10 10 0 1 1 17.32 0" />
            </svg>
            Giro de Pátio Médio
          </div>
          <div className="login-page__glass-val">18 dias</div>
          <div className="login-page__glass-sub">Média de saída do estoque na região</div>
        </div>

        {/* Center Brand Frame */}
        <div className="login-page__center-brand">
          <img
            src={isotipoLogo}
            alt="GiroRápido"
            className="login-page__isotipo-img"
          />
          <div className="login-page__brand-caption">
            <strong>GiroRápido</strong>
            <span>Monitor de Mercado Automotivo</span>
          </div>
        </div>

        {/* Bottom Lot KPI Card */}
        <div className="login-page__glass-card login-page__glass-card--bottom">
          <div className="login-page__glass-title">Mais Vendidos da Região</div>
          <div className="login-page__glass-row">
            <span>VW Polo 1.0 Flex</span>
            <span className="tag-giro">Giro Rápido</span>
          </div>
          <div className="login-page__glass-sub" style={{ marginTop: 6 }}>
            Alta procura em revendas e concessionárias
          </div>
        </div>
      </div>

      {/* Right side — Form */}
      <div className="login-page__form-side">
        <div className="login-card">
          <div className="login-card__header">
            <img
              src={horizontalLogo}
              alt="GiroRápido"
              className="login-card__logo-img"
            />
            <div className="login-card__store-tag">Portal do Lojista</div>
            <h1 className="login-card__title">Acessar Painel</h1>
            <p className="login-card__subtitle">
              Velocidade de venda e preços reais do mercado para acelerar o giro do seu pátio.
            </p>
          </div>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            {error && (
              <div className="login-form__error" role="alert">
                <span>⚠</span>
                <span>{error}</span>
              </div>
            )}

            <div className="form-group">
              <label htmlFor="login-email" className="form-label">
                E-mail de acesso
              </label>
              <input
                id="login-email"
                type="email"
                className={`form-input ${error && !email ? 'form-input--error' : ''}`}
                placeholder="lojista@revenda.com.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                autoFocus
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label htmlFor="login-password" className="form-label">
                Senha
              </label>
              <input
                id="login-password"
                type="password"
                className={`form-input ${error && !password ? 'form-input--error' : ''}`}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                disabled={loading}
              />
            </div>

            <button
              type="submit"
              className="btn btn--primary login-form__submit"
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="spinner" />
                  Entrando...
                </>
              ) : (
                'Entrar no Painel'
              )}
            </button>
          </form>

          <div className="login-card__footer-note">
            Ambiente exclusivo para concessionárias, revendas multimarcas e lojistas de veículos.
          </div>
        </div>
      </div>
    </div>
  );
}

