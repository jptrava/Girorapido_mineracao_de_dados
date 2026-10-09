import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { ArrowLeft, Check } from 'lucide-react';
import { login, register } from '../services/api';
import { startCheckout } from '../services/checkout';
import { DEFAULT_PLAN, PLANS, findPlan, formatMonthlyPrice } from '../landing/content';
import type { PlanId } from '../landing/content';
import isotipoLogo from '../assets/logos/Isotipo_GR-96.webp';
import '../landing/landing.css';

type Field = 'email' | 'password' | 'confirm';
type FieldErrors = Partial<Record<Field, string>>;
type Stage = 'form' | 'payment';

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

export default function SignupPage() {
  const [searchParams] = useSearchParams();
  const [planId, setPlanId] = useState<PlanId>(findPlan(searchParams.get('plano'))?.id ?? DEFAULT_PLAN);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [serverError, setServerError] = useState<{ message: string; emailTaken?: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [stage, setStage] = useState<Stage>('form');
  const [loginFailed, setLoginFailed] = useState(false);
  const submittingRef = useRef(false);
  const fieldRefs = {
    email: useRef<HTMLInputElement>(null),
    password: useRef<HTMLInputElement>(null),
    confirm: useRef<HTMLInputElement>(null),
  };

  const plan = findPlan(planId)!;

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

    const checkout = await startCheckout(plan.id);
    if (checkout.kind === 'redirect') {
      window.location.assign(checkout.url);
      return;
    }
    setStage('payment');
    setSubmitting(false);
    submittingRef.current = false;
  };

  const fieldProps = (field: Field) => ({
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `${field}-error` : `${field}-hint`,
    onBlur: () => onBlur(field),
    disabled: submitting,
  });

  return (
    <div className="su">
      <aside className="su-side" aria-label="Resumo do plano">
        <Link to="/" className="lp-brand" aria-label="GiroRápido, página inicial">
          <img src={isotipoLogo} alt="" className="lp-brand__mark" width={28} height={28} />
          <span className="lp-brand__name">GiroRápido</span>
        </Link>

        <div className="su-side__summary">
          <p className="su-side__label">Plano escolhido</p>
          <p className="su-side__plan">{plan.name}</p>
          <p className="su-side__price">
            {formatMonthlyPrice(plan.monthlyPrice)}
            <span>/mês</span>
          </p>
          <ul className="su-side__benefits">
            {plan.benefits.map((benefit) => (
              <li key={benefit}>
                <Check size={16} strokeWidth={2} aria-hidden="true" />
                {benefit}
              </li>
            ))}
          </ul>
          <p className="su-side__note">
            Valores provisórios. A cobrança ainda não está ativa e nenhum pagamento é feito nesta etapa.
          </p>
        </div>

        <Link to="/" className="su-back">
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          Voltar para o site
        </Link>
      </aside>

      <main className="su-main">
        <ol className="su-steps" aria-label="Etapas do cadastro">
          <li data-state="done">Plano</li>
          <li data-state={stage === 'form' ? 'current' : 'done'} aria-current={stage === 'form' ? 'step' : undefined}>
            Conta
          </li>
          <li data-state={stage === 'payment' ? 'current' : 'todo'} aria-current={stage === 'payment' ? 'step' : undefined}>
            Pagamento
          </li>
        </ol>

        {stage === 'form' ? (
          <form className="su-form" onSubmit={handleSubmit} noValidate aria-labelledby="su-title">
            <h1 id="su-title" className="su-title">
              Criar conta
            </h1>
            <p className="su-subtitle">Você usa o e-mail e a senha para entrar no dashboard.</p>

            <fieldset className="su-plans" disabled={submitting}>
              <legend className="form-label">Plano</legend>
              {PLANS.map((option) => (
                <label key={option.id} className="su-plan" data-checked={option.id === planId}>
                  <input
                    type="radio"
                    name="plano"
                    value={option.id}
                    checked={option.id === planId}
                    onChange={() => setPlanId(option.id)}
                  />
                  <span className="su-plan__name">{option.name}</span>
                  <span className="su-plan__price">{formatMonthlyPrice(option.monthlyPrice)}/mês</span>
                </label>
              ))}
            </fieldset>

            <div className="form-group">
              <label htmlFor="su-email" className="form-label">
                E-mail
              </label>
              <input
                ref={fieldRefs.email}
                id="su-email"
                type="email"
                name="email"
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
              {errors.email ? (
                <p id="email-error" className="su-error">{errors.email}</p>
              ) : (
                <p id="email-hint" className="su-hint">Use o e-mail da revenda, se tiver um.</p>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="su-password" className="form-label">
                Senha
              </label>
              <input
                ref={fieldRefs.password}
                id="su-password"
                type="password"
                name="password"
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
              {errors.password ? (
                <p id="password-error" className="su-error">{errors.password}</p>
              ) : (
                <p id="password-hint" className="su-hint">Mínimo de 8 caracteres.</p>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="su-confirm" className="form-label">
                Confirmar senha
              </label>
              <input
                ref={fieldRefs.confirm}
                id="su-confirm"
                type="password"
                name="confirm"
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
              {errors.confirm ? (
                <p id="confirm-error" className="su-error">{errors.confirm}</p>
              ) : (
                <p id="confirm-hint" className="su-hint">Digite a mesma senha.</p>
              )}
            </div>

            <div role="alert" className="su-alert-slot">
              {serverError && (
                <p className="su-alert">
                  {serverError.message}{' '}
                  {serverError.emailTaken && <Link to="/login">Entrar com este e-mail</Link>}
                </p>
              )}
            </div>

            <button type="submit" className="lp-btn lp-btn--go su-submit" disabled={submitting} aria-busy={submitting}>
              {submitting ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  Criando conta…
                </>
              ) : (
                'Criar conta'
              )}
            </button>

            <p className="su-foot">
              Já tem conta? <Link to="/login">Entrar</Link>
            </p>
          </form>
        ) : (
          <section className="su-done" aria-labelledby="su-done-title">
            <h1 id="su-done-title" className="su-title" tabIndex={-1} ref={(node) => node?.focus()}>
              Conta criada.
            </h1>
            <p className="su-subtitle">
              O pagamento online ainda não está disponível. Nenhuma cobrança foi feita e o plano{' '}
              {plan.name} não foi contratado.
            </p>
            <p className="su-subtitle">
              {loginFailed
                ? 'Sua conta existe, mas não conseguimos entrar automaticamente. Use seu e-mail e senha na tela de login.'
                : 'Você já pode acessar o dashboard com a sua conta.'}
            </p>
            <Link to={loginFailed ? '/login' : '/dashboard'} className="lp-btn lp-btn--go su-submit">
              {loginFailed ? 'Ir para o login' : 'Acessar dashboard'}
            </Link>
          </section>
        )}
      </main>
    </div>
  );
}
