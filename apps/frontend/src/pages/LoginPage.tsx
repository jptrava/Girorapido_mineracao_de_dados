import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { login } from '../services/api';
import isotipoLogo from '../assets/logos/Isotipo_GR.png';
import horizontalLogo from '../assets/logos/Horizontal_GR.jpeg';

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
      {/* Left side — Floating Brand Hero */}
      <div className="login-page__image-side">
        <div className="login-page__ambient-glow login-page__ambient-glow--purple" />
        <div className="login-page__ambient-glow login-page__ambient-glow--green" />

        {/* Floating Glassmorphic Metric Cards */}
        <div className="login-page__glass-card login-page__glass-card--top">
          <div className="login-page__glass-badge">
            <span className="dot dot--green" />
            Liquidez Automotiva
          </div>
          <div className="login-page__glass-val">4.8 dias</div>
          <div className="login-page__glass-sub">Média de velocidade de giro</div>
        </div>

        <div className="login-page__glass-card login-page__glass-card--bottom">
          <div className="login-page__glass-title">Inteligência de Estoque</div>
          <div className="login-page__glass-row">
            <span>VW Polo 1.0 Flex</span>
            <span className="tag-giro">Alta Procura</span>
          </div>
        </div>

        {/* Center Floating Isotipo Pear Logo */}
        <div className="login-page__isotipo-wrapper">
          <img
            src={isotipoLogo}
            alt="GiroRápido — Marca"
            className="login-page__isotipo-floating"
          />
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
            <h1 className="login-card__title">Entrar</h1>
            <p className="login-card__subtitle">
              Inteligência de liquidez automotiva para otimizar seu estoque.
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
                E-mail
              </label>
              <input
                id="login-email"
                type="email"
                className={`form-input ${error && !email ? 'form-input--error' : ''}`}
                placeholder="seu@email.com"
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
                'Entrar'
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

