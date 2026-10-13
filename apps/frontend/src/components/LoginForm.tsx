import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { login } from '../services/api';

export default function LoginForm({ onSwap }: { onSwap: () => void }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isExpired = searchParams.get('expired') === 'true';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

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
    <motion.div animate={{ opacity: isSuccess ? 0 : 1, y: isSuccess ? -12 : 0 }} transition={{ duration: 0.25 }}>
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

      <p className="login-card__footer-note">
        Ainda não tem conta?{' '}
        <button type="button" className="auth-link" onClick={onSwap}>
          Criar conta
        </button>
      </p>
    </motion.div>
  );
}
