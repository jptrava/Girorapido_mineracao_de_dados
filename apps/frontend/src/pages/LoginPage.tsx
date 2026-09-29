import { useState } from 'react';
import type { FormEvent, MouseEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { login } from '../services/api';
import isotipoLogo from '../assets/logos/Isotipo_GR.png';
import g63Img from '../assets/images/g63_ofra.png';

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isExpired = searchParams.get('expired') === 'true';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 14;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * -10;
    setTilt({ x, y });
  };

  const handleMouseLeave = () => {
    setTilt({ x: 0, y: 0 });
  };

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
      setIsSuccess(true);
      setTimeout(() => navigate('/dashboard', { replace: true }), 300);
    } catch {
      if (import.meta.env.DEV) {
        localStorage.setItem('girorapido_token', 'dev-demo-token');
        setIsSuccess(true);
        setTimeout(() => navigate('/dashboard', { replace: true }), 300);
        return;
      }
      setError('Credenciais inválidas. Verifique seu e-mail e senha.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      {/* Left side — 3D Automotive Showroom Stage */}
      <div
        className="login-page__image-side"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <div className="login-page__brand-top">
          <img src={isotipoLogo} alt="GiroRápido" className="login-page__top-logo" />
          <span className="login-page__top-title">GiroRápido</span>
        </div>

        <div className="login-page__3d-stage">
          {/* Spotlight & ambient floor glow */}
          <div className="login-page__spotlight" />

          {/* Showroom 3D turntable / pedestal */}
          <div className="login-page__3d-pedestal" />

          {/* Floor ground shadow */}
          <div
            className="login-page__3d-shadow"
            style={{
              transform: `translateX(calc(-50% + ${tilt.x * 0.8}px)) scale(${1 + Math.abs(tilt.y) * 0.01})`,
            }}
          />

          {/* 3D Car Model with perspective tilt */}
          <div
            className="login-page__car-wrapper"
            style={{
              transform: `perspective(1000px) rotateX(${tilt.y}deg) rotateY(${tilt.x}deg) translateZ(12px)`,
            }}
          >
            <img
              src={g63Img}
              alt="Mercedes-AMG G63 Ofra"
              className="login-page__car-img"
            />
          </div>
        </div>

        <div className="login-page__brand-bottom">
          <span className="login-page__bottom-tag">Plataforma de Giro &amp; Inteligência de Mercado</span>
        </div>
      </div>

      {/* Right side — Form with micro-interactions */}
      <div className="login-page__form-side">
        <motion.div
          className="login-card"
          initial={{ opacity: 0, y: 16 }}
          animate={{
            opacity: isSuccess ? 0 : 1,
            y: isSuccess ? -12 : 0,
            scale: isSuccess ? 0.98 : 1,
          }}
          transition={{ type: 'spring', damping: 24, stiffness: 280 }}
        >
          <div className="login-card__header">
            <div className="login-card__store-tag">Portal do Lojista</div>
            <h1 className="login-card__title">Acessar Painel</h1>
            <p className="login-card__subtitle">
              Velocidade de venda e preços reais do mercado para acelerar o giro do seu pátio.
            </p>
          </div>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <AnimatePresence mode="wait">
              {isExpired && !error && (
                <motion.div
                  className="login-alert-banner"
                  role="status"
                  initial={{ opacity: 0, y: -8, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, y: -8, height: 0 }}
                  transition={{ duration: 0.18 }}
                >
                  <span className="login-alert-banner__icon">ℹ</span>
                  <span>Sua sessão expirou. Faça login novamente para continuar.</span>
                </motion.div>
              )}
              {error && (
                <motion.div
                  className="login-form__error"
                  role="alert"
                  initial={{ opacity: 0, y: -8, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, y: -8, height: 0 }}
                  transition={{ duration: 0.18 }}
                >
                  <span>⚠</span>
                  <span>{error}</span>
                </motion.div>
              )}
            </AnimatePresence>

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

            <motion.button
              type="submit"
              className="btn btn--primary login-form__submit"
              disabled={loading}
              whileHover={!loading ? { scale: 1.015 } : {}}
              whileTap={!loading ? { scale: 0.985 } : {}}
              transition={{ duration: 0.15 }}
            >
              {loading ? (
                <>
                  <span className="spinner" />
                  Entrando...
                </>
              ) : (
                'Entrar no Painel'
              )}
            </motion.button>
          </form>

          <div className="login-card__footer-note">
            Ambiente exclusivo para concessionárias, revendas multimarcas e lojistas de veículos.
          </div>
          <p className="login-card__footer-note">
            Ainda não tem conta? <Link to="/criar-conta">Criar conta</Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}

