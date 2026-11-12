import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { openUpgradeTab } from '../services/upgrade';
import BrandMark from '../components/BrandMark';
import { PLANS, formatMonthlyPrice } from '../landing/content';

/** Destino de Oportunidades para a conta no plano Padrão. */
export default function OportunidadesBloqueada() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const upgrade = async () => {
    setLoading(true);
    setError('');
    try {
      await openUpgradeTab();
      setLoading(false);
    } catch {
      setError('Não foi possível abrir a troca de plano. Tente novamente em instantes.');
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-page__form-side">
        <div className="login-card">
          <BrandMark size={44} />
          <h1 className="login-card__title">
            <Lock size={22} strokeWidth={2} aria-hidden="true" /> Oportunidades é do plano Ultimate
          </h1>
          <p className="login-card__subtitle">
            Seu plano atual é o {PLANS.STANDARD.name}. {PLANS.ULTIMATE.summary} Faça upgrade para o{' '}
            {PLANS.ULTIMATE.name} ({formatMonthlyPrice(PLANS.ULTIMATE.monthlyPrice)}/mês) e libere esta aba.
          </p>
          {error && (
            <div className="login-form__error" role="alert">
              <span>⚠</span>
              <span>{error}</span>
            </div>
          )}
          <button type="button" className="btn btn--primary login-form__submit" onClick={upgrade} disabled={loading}>
            {loading ? 'Abrindo…' : `Fazer upgrade para ${PLANS.ULTIMATE.name}`}
          </button>
          <p className="login-card__footer-note">
            <Link to="/dashboard" className="auth-link">Voltar ao Ranking</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
