import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getCheckoutReady, isAuthenticated } from '../services/api';
import BrandMark from '../components/BrandMark';

const POLL_MS = 2000;
const MAX_ATTEMPTS = 30;

/** Volta do Stripe. A conta é criada pelo webhook, então consulta até ela existir. */
export default function CheckoutSuccessPage() {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get('session_id');
  // Reassinatura: o usuário já está logado e volta direto ao painel.
  const loggedIn = isAuthenticated();
  const [state, setState] = useState<'waiting' | 'ready' | 'slow'>('waiting');

  useEffect(() => {
    if (!sessionId) return;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    let active = true;
    const check = async () => {
      attempts += 1;
      try {
        if (await getCheckoutReady(sessionId)) {
          if (active) setState('ready');
          return;
        }
      } catch {
        // falha pontual de rede: tenta de novo até o limite
      }
      if (!active) return;
      if (attempts >= MAX_ATTEMPTS) setState('slow');
      else timer = setTimeout(check, POLL_MS);
    };
    void check();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [sessionId]);

  return (
    <div className="login-page">
      <div className="login-page__form-side">
        <div className="login-card">
          <BrandMark size={44} />
          {!sessionId ? (
            <>
              <h1 className="login-card__title">Link inválido</h1>
              <p className="login-card__subtitle">Não encontramos o pagamento. Volte e tente de novo.</p>
              <Link to="/create-account" className="btn btn--primary login-form__submit">Criar conta</Link>
            </>
          ) : state === 'ready' ? (
            <>
              <h1 className="login-card__title">Pagamento confirmado</h1>
              <p className="login-card__subtitle">
                {loggedIn
                  ? 'Sua assinatura está ativa.'
                  : 'Sua conta está pronta. Entre com o e-mail e a senha que você cadastrou.'}
              </p>
              <Link to={loggedIn ? '/dashboard' : '/login'} className="btn btn--primary login-form__submit">
                {loggedIn ? 'Ir para o painel' : 'Entrar'}
              </Link>
            </>
          ) : state === 'slow' ? (
            <>
              <h1 className="login-card__title">Quase lá</h1>
              <p className="login-card__subtitle">
                Recebemos o seu pagamento, mas o acesso ainda está sendo liberado. Tente entrar em alguns instantes.
              </p>
              <Link to={loggedIn ? '/dashboard' : '/login'} className="btn btn--primary login-form__submit">
                {loggedIn ? 'Ir para o painel' : 'Ir para o login'}
              </Link>
            </>
          ) : (
            <>
              <h1 className="login-card__title">Confirmando pagamento…</h1>
              <p className="login-card__subtitle" role="status">
                <span className="spinner" aria-hidden="true" /> Estamos liberando o seu acesso.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
