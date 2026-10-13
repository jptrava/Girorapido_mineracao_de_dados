import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import axios from 'axios';
import { login, register } from '../services/api';
import { startCheckout } from '../services/checkout';
import { PLAN, formatMonthlyPrice } from '../landing/content';
import { Link } from 'react-router-dom';

type Field = 'email' | 'password' | 'confirm';
type FieldErrors = Partial<Record<Field, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Mesmas regras do RegisterRequest no backend: e-mail válido, senha de 8 a 100 caracteres. */
function validate(email: string, password: string, confirm: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!email.trim()) errors.email = 'Informe seu e-mail.';
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Esse e-mail não parece válido. Confira o formato nome@empresa.com.br.';

  if (!password) errors.password = 'Crie uma senha.';
  else if (password.length < 8) errors.password = `A senha precisa de pelo menos 8 caracteres (faltam ${8 - password.length}).`;
  else if (password.length > 100) errors.password = 'A senha pode ter no máximo 100 caracteres.';

  if (!confirm) errors.confirm = 'Repita a senha.';
  else if (confirm !== password) errors.confirm = 'As senhas não coincidem.';
  return errors;
}

/** Converte a resposta do backend numa mensagem útil, sem esconder o motivo real. */
function describeError(error: unknown): { message: string; emailTaken?: boolean } {
  if (!axios.isAxiosError(error)) return { message: 'Erro inesperado ao criar a conta. Tente novamente.' };
  if (!error.response) {
    return { message: 'Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.' };
  }
  const status = error.response.status;
  const serverMessage = (error.response.data as { message?: string } | undefined)?.message;
  if (status === 400 && serverMessage === 'Email already registered') {
    return { message: 'Já existe uma conta com este e-mail.', emailTaken: true };
  }
  if (status === 400) return { message: `Dados recusados pelo servidor: ${serverMessage ?? 'verifique os campos.'}` };
  return { message: `O servidor respondeu com erro ${status}. Tente novamente em instantes.` };
}

export default function SignupForm({ onSwap }: { onSwap: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [serverError, setServerError] = useState<{ message: string; emailTaken?: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState(false);
  const [loginFailed, setLoginFailed] = useState(false);
  const submittingRef = useRef(false);
  const fieldRefs = {
    email: useRef<HTMLInputElement>(null),
    password: useRef<HTMLInputElement>(null),
    confirm: useRef<HTMLInputElement>(null),
  };

  const revalidate = (field: Field, next: { email?: string; password?: string; confirm?: string }) => {
    const all = validate(next.email ?? email, next.password ?? password, next.confirm ?? confirm);
    setErrors((prev) => ({ ...prev, [field]: touched[field] ? all[field] : prev[field] && all[field] }));
  };

  const onBlur = (field: Field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const all = validate(email, password, confirm);
    // Não acusa "repita a senha" antes de o usuário chegar no campo.
    if (field === 'confirm' || all[field] !== 'Repita a senha.') setErrors((prev) => ({ ...prev, [field]: all[field] }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submittingRef.current) return;

    const found = validate(email, password, confirm);
    setErrors(found);
    setTouched({ email: true, password: true, confirm: true });
    const firstInvalid = (['email', 'password', 'confirm'] as Field[]).find((field) => found[field]);
    if (firstInvalid) {
      fieldRefs[firstInvalid].current?.focus();
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setServerError(null);
    const credentials = { email: email.trim(), password };

    try {
      await register(credentials);
    } catch (error) {
      setServerError(describeError(error));
      submittingRef.current = false;
      setSubmitting(false);
      return;
    }

    // Conta criada. O backend não devolve token no cadastro, então autentica em seguida.
    try {
      await login(credentials);
    } catch {
      setLoginFailed(true);
    }

    const checkout = await startCheckout();
    if (checkout.kind === 'redirect') {
      window.location.assign(checkout.url);
      return;
    }
    setCreated(true);
    setSubmitting(false);
    submittingRef.current = false;
  };

  const fieldProps = (field: Field) => ({
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `${field}-error` : `${field}-hint`,
    onBlur: () => onBlur(field),
    disabled: submitting,
  });

  const message = (field: Field, hint: string) =>
    errors[field] ? (
      <p id={`${field}-error`} className="auth-msg auth-msg--error">{errors[field]}</p>
    ) : (
      <p id={`${field}-hint`} className="auth-msg">{hint}</p>
    );

  if (created) {
    return (
      <section aria-labelledby="su-done-title">
        <div className="login-card__header">
          <h1 id="su-done-title" className="login-card__title" tabIndex={-1} ref={(node) => node?.focus()}>
            Conta criada.
          </h1>
          <p className="login-card__subtitle">
            O pagamento online ainda não está disponível. Nenhuma cobrança foi feita e a assinatura não foi contratada.
          </p>
          <p className="login-card__subtitle">
            {loginFailed
              ? 'Sua conta existe, mas não conseguimos entrar automaticamente. Use seu e-mail e senha na tela de login.'
              : 'Você já pode acessar o dashboard com a sua conta.'}
          </p>
        </div>
        {loginFailed ? (
          <button type="button" className="btn btn--primary login-form__submit" onClick={onSwap}>
            Ir para o login
          </button>
        ) : (
          <Link to="/dashboard" className="btn btn--primary login-form__submit">
            Acessar dashboard
          </Link>
        )}
      </section>
    );
  }

  return (
    <div>
      <div className="login-card__header">
        <div className="login-card__store-tag">
          Assinatura · {formatMonthlyPrice(PLAN.monthlyPrice)}/mês
        </div>
        <h1 className="login-card__title">Criar conta</h1>
        <p className="login-card__subtitle">Você usa o e-mail e a senha para entrar no dashboard.</p>
      </div>

      <form className="login-form" onSubmit={handleSubmit} noValidate>
        <div className="form-group">
          <label htmlFor="su-email" className="form-label">E-mail</label>
          <input
            ref={fieldRefs.email}
            id="su-email"
            type="email"
            autoComplete="email"
            inputMode="email"
            className={`form-input ${errors.email ? 'form-input--error' : ''}`}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              revalidate('email', { email: event.target.value });
              if (serverError?.emailTaken) setServerError(null);
            }}
            {...fieldProps('email')}
          />
          {message('email', 'Use o e-mail da revenda, se tiver um.')}
        </div>

        <div className="form-group">
          <label htmlFor="su-password" className="form-label">Senha</label>
          <input
            ref={fieldRefs.password}
            id="su-password"
            type="password"
            autoComplete="new-password"
            maxLength={100}
            className={`form-input ${errors.password ? 'form-input--error' : ''}`}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              revalidate('password', { password: event.target.value });
            }}
            {...fieldProps('password')}
          />
          {message('password', 'Mínimo de 8 caracteres.')}
        </div>

        <div className="form-group">
          <label htmlFor="su-confirm" className="form-label">Confirmar senha</label>
          <input
            ref={fieldRefs.confirm}
            id="su-confirm"
            type="password"
            autoComplete="new-password"
            maxLength={100}
            className={`form-input ${errors.confirm ? 'form-input--error' : ''}`}
            value={confirm}
            onChange={(event) => {
              setConfirm(event.target.value);
              revalidate('confirm', { confirm: event.target.value });
            }}
            {...fieldProps('confirm')}
          />
          {message('confirm', 'Digite a mesma senha.')}
        </div>

        {serverError && (
          <div className="login-form__error" role="alert">
            <span>⚠</span>
            <span>
              {serverError.message}{' '}
              {serverError.emailTaken && (
                <button type="button" className="auth-link" onClick={onSwap}>
                  Entrar com este e-mail
                </button>
              )}
            </span>
          </div>
        )}

        <button type="submit" className="btn btn--primary login-form__submit" disabled={submitting} aria-busy={submitting}>
          {submitting ? (
            <>
              <span className="spinner" aria-hidden="true" />
              Criando conta…
            </>
          ) : (
            'Criar conta'
          )}
        </button>
      </form>

      <p className="login-card__footer-note">
        Já tem conta?{' '}
        <button type="button" className="auth-link" onClick={onSwap}>
          Entrar
        </button>
      </p>
    </div>
  );
}
