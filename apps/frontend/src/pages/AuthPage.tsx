import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import BrandMark from '../components/BrandMark';
import LoginForm from '../components/LoginForm';
import SignupForm from '../components/SignupForm';

const PATHS = { login: '/login', signup: '/create-account' } as const;
const SPRING = { type: 'spring', damping: 30, stiffness: 220 } as const;

/** Login e cadastro na mesma tela: os painéis trocam de lado conforme a rota. */
export default function AuthPage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const mode = pathname === PATHS.signup ? 'signup' : 'login';

  const swap = () => navigate(PATHS[mode === 'login' ? 'signup' : 'login'], { replace: true });

  return (
    <div className="login-page">
      <motion.div
        layout
        transition={SPRING}
        className="login-page__image-side"
        style={{ order: mode === 'login' ? 0 : 1 }}
      >
        <div className="login-page__brand-top">
          <BrandMark size={38} className="login-page__top-logo" />
          <span className="login-page__top-title">GiroRápido</span>
        </div>

        <div className="login-page__3d-stage">
          <div className="login-page__spotlight" />
          <div className="login-page__3d-pedestal" />
          <div className="login-page__3d-shadow" />
          <div className="login-page__car-wrapper">
            <BrandMark size={260} className="login-page__car-img" />
          </div>
        </div>

        <div className="login-page__brand-bottom">
          <span className="login-page__bottom-tag">Plataforma de Giro &amp; Inteligência de Mercado</span>
        </div>
      </motion.div>

      <motion.div
        layout
        transition={SPRING}
        className="login-page__form-side"
        style={{ order: mode === 'login' ? 1 : 0 }}
      >
        <Link to="/" className="login-page__back">
          <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
          Voltar ao início
        </Link>
        <div className="login-card">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={mode}
              initial={{ opacity: 0, x: mode === 'login' ? 24 : -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: mode === 'login' ? -24 : 24 }}
              transition={{ duration: 0.18 }}
            >
              {mode === 'login' ? <LoginForm onSwap={swap} /> : <SignupForm onSwap={swap} />}
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>

      <motion.button
        type="button"
        className="auth-swap"
        onClick={swap}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
      >
        {mode === 'login' ? 'Criar conta' : 'Já tenho conta'}
      </motion.button>
    </div>
  );
}
