import { useEffect, useState } from 'react';
import { createPortalSession, createResubscribeCheckout, getSubscription, logout } from '../services/api';
import type { SubscriptionInfo } from '../services/api';
import BrandMark from '../components/BrandMark';

/** Destino do 402: a conta existe, mas a assinatura não está ativa. */
export default function SubscriptionPage() {
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getSubscription()
      .then(setSubscription)
      .catch(() => setError('Não foi possível consultar a sua assinatura. Tente novamente em instantes.'));
  }, []);

  const canResubscribe = subscription?.canResubscribe ?? null;
  const periodEnd = subscription?.currentPeriodEnd
    ? new Date(subscription.currentPeriodEnd).toLocaleDateString('pt-BR')
    : null;

  const go = async (getUrl: () => Promise<string>) => {
    setLoading(true);
    setError('');
    try {
      window.location.assign(await getUrl());
    } catch {
      setError('Não foi possível abrir o pagamento. Tente novamente em instantes.');
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-page__form-side">
        <div className="login-card">
          <BrandMark size={44} />
          <h1 className="login-card__title">Assinatura inativa</h1>
          <p className="login-card__subtitle">
            {canResubscribe
              ? 'Sua assinatura foi encerrada e o acesso ao ranking está bloqueado. Assine de novo para voltar.'
              : 'Sua assinatura não está ativa, então o acesso ao ranking está bloqueado. Regularize o pagamento para voltar.'}
          </p>
          {periodEnd && (
            <p className="login-card__subtitle">
              {canResubscribe ? 'Último período pago até' : 'Período atual até'} {periodEnd}.
            </p>
          )}
          {error && (
            <div className="login-form__error" role="alert">
              <span>⚠</span>
              <span>{error}</span>
            </div>
          )}
          {canResubscribe !== null && (
            <button
              type="button"
              className="btn btn--primary login-form__submit"
              onClick={() => go(canResubscribe ? createResubscribeCheckout : createPortalSession)}
              disabled={loading}
            >
              {loading ? 'Abrindo…' : canResubscribe ? 'Assinar novamente' : 'Gerenciar assinatura'}
            </button>
          )}
          <p className="login-card__footer-note">
            <button type="button" className="auth-link" onClick={logout}>Sair</button>
          </p>
        </div>
      </div>
    </div>
  );
}
