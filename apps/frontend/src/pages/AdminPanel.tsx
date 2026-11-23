import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import axios from 'axios';
import { CalendarCheck, CircleCheck, CreditCard, Plus, TriangleAlert, Users, X } from 'lucide-react';
import type { ReactNode } from 'react';
import AdminUsageChart from '../components/AdminUsageChart';
import BrandMark from '../components/BrandMark';
import Pagination from '../components/Pagination';
import SegmentedControl from '../components/SegmentedControl';
import { PLANS } from '../landing/content';
import {
  adminLogout, createAdminUser, getAdminMetrics, getAdminUsers, setAdminUserActive, setAdminUserPlan,
} from '../services/admin';
import type { AdminMetrics, AdminUser, AdminUserPage, AdminUserSort } from '../services/admin';
import type { PlanId } from '../types';

const PAGE_SIZE = 15;
const SEARCH_DEBOUNCE_MS = 300;

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');
const fmtDateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR') : '—');
const nf = (value: number) => value.toLocaleString('pt-BR');

const DAY_MS = 86_400_000;
const SORT_LABELS: Record<AdminUserSort, string> = { CREATED: 'Mais novas', LAST_ACCESS: 'Último acesso' };

/** "hoje, 14:32", "ontem" ou "há N dias", contando dias de calendário no fuso do navegador. */
function lastAccessLabel(iso: string | null): string {
  if (!iso) return 'Nunca';
  const date = new Date(iso);
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / DAY_MS);
  if (days <= 0) return `hoje, ${date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  return days === 1 ? 'ontem' : `há ${days} dias`;
}

function usageLabel(user: AdminUser): string {
  if (user.accesses30d === 0) return '—';
  const accesses = user.accesses30d === 1 ? '1 acesso' : `${nf(user.accesses30d)} acessos`;
  const days = user.activeDays30d === 1 ? '1 dia' : `${nf(user.activeDays30d)} dias`;
  return `${accesses} · ${days}`;
}

function statusLabel(user: AdminUser): string {
  if (!user.status) return 'Sem assinatura';
  return user.active ? 'Ativa' : user.status === 'canceled' ? 'Cancelada' : user.status;
}

/** "há 12 min", "há 3 h", "há 2 dias": quanto tempo faz, para ler de relance. */
function sinceLabel(iso: string | null): string {
  if (!iso) return 'nunca';
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 60) return minutes <= 1 ? 'agora há pouco' : `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'há 1 dia' : `há ${days} dias`;
}

const HOUR_MS = 3_600_000;
/** Métricas do ranking são refeitas a cada 30 min; mais de 2 h sem atualizar indica o worker parado. */
const METRICS_STALE_MS = 2 * HOUR_MS;
/** Coleta roda todo dia; 2 dias sem anúncio novo indica scraper parado. */
const LISTINGS_STALE_MS = 48 * HOUR_MS;

const isStale = (iso: string | null, limitMs: number) => !iso || Date.now() - new Date(iso).getTime() > limitMs;

interface KpiProps {
  icon: ReactNode;
  label: string;
  value: string;
  children: ReactNode;
  tone?: 'default' | 'attention';
}

function Kpi({ icon, label, value, children, tone = 'default' }: KpiProps) {
  return (
    <div className={`dashboard-kpi-card admin-kpi ${tone === 'attention' ? 'admin-kpi--attention' : ''}`}>
      <div className="dashboard-kpi-card__head">
        <span className="dashboard-kpi-card__icon">{icon}</span>
        <span className="dashboard-kpi-card__label">{label}</span>
      </div>
      <span className="dashboard-kpi-card__val">{value}</span>
      <span className="admin-kpi__sub">{children}</span>
    </div>
  );
}

/** Variação da semana contra a anterior, com seta e texto (nunca só cor). */
function WeekDelta({ current, previous }: { current: number; previous: number }) {
  const diff = current - previous;
  if (diff === 0) return <span className="admin-delta">igual à semana anterior</span>;
  const up = diff > 0;
  return (
    <span className={`admin-delta ${up ? 'admin-delta--up' : 'admin-delta--down'}`}>
      {up ? '▲' : '▼'} {up ? '+' : '−'}{nf(Math.abs(diff))} vs semana anterior
    </span>
  );
}

function HealthItem({ ok, label, value, detail }: { ok: boolean; label: string; value: string; detail: string }) {
  return (
    <div className="admin-health__item">
      <span className={`admin-health__status ${ok ? 'admin-health__status--ok' : 'admin-health__status--warn'}`}>
        {ok ? <CircleCheck size={16} aria-hidden="true" /> : <TriangleAlert size={16} aria-hidden="true" />}
        {ok ? 'Em dia' : 'Atenção'}
      </span>
      <span className="admin-health__label">{label}</span>
      <span className="admin-health__value">{value}</span>
      <span className="admin-health__detail">{detail}</span>
    </div>
  );
}

export default function AdminPanel() {
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [metricsError, setMetricsError] = useState(false);
  const [users, setUsers] = useState<AdminUserPage | null>(null);
  const [usersError, setUsersError] = useState(false);
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<AdminUserSort>('CREATED');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [actionError, setActionError] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [plan, setPlan] = useState<PlanId>('STANDARD');
  const [creating, setCreating] = useState(false);
  const [createMessage, setCreateMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const loadMetrics = useCallback(() => {
    getAdminMetrics().then((m) => { setMetrics(m); setMetricsError(false); }).catch(() => setMetricsError(true));
  }, []);

  const loadUsers = useCallback(() => {
    getAdminUsers(page, PAGE_SIZE, search, sort)
      .then((p) => { setUsers(p); setUsersError(false); })
      .catch(() => setUsersError(true));
  }, [page, search, sort]);

  useEffect(loadMetrics, [loadMetrics]);
  useEffect(loadUsers, [loadUsers]);

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchInput.trim()); setPage(0); }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const refresh = () => { loadMetrics(); loadUsers(); };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setCreating(true);
    setCreateMessage(null);
    try {
      const created = await createAdminUser({ email: email.trim(), password, plan });
      setCreateMessage({ ok: true, text: `Conta criada: ${created.email} (${PLANS[plan].name}).` });
      setEmail('');
      setPassword('');
      setPage(0);
      setSearchInput('');
      refresh();
    } catch (error) {
      const server = axios.isAxiosError(error) ? (error.response?.data as { message?: string } | undefined)?.message : undefined;
      setCreateMessage({
        ok: false,
        text: server === 'Email already registered' ? 'Já existe uma conta com este e-mail.'
          : axios.isAxiosError(error) && error.response?.status === 400 ? 'Dados inválidos: e-mail válido e senha de 8 a 100 caracteres.'
          : 'Não foi possível criar a conta. Tente novamente.',
      });
    } finally {
      setCreating(false);
    }
  };

  const act = async (action: () => Promise<void>) => {
    setActionError('');
    try {
      await action();
      refresh();
    } catch {
      setActionError('Não foi possível concluir a ação. Tente novamente.');
    }
  };

  const accounts = metrics?.accounts;
  const usage = metrics?.usage;
  const data = metrics?.data;
  const planTotal = accounts ? accounts.total : 0;
  const planSegments = accounts ? [
    { key: 'standard', label: PLANS.STANDARD.name, value: accounts.standardActive },
    { key: 'ultimate', label: PLANS.ULTIMATE.name, value: accounts.ultimateActive },
    { key: 'inactive', label: 'Sem assinatura ativa', value: accounts.inactive },
  ] : [];
  const pct = (value: number) => (planTotal > 0 ? Math.round((value / planTotal) * 100) : 0);
  const avgPerDay = usage && usage.daily.length > 0
    ? usage.daily.reduce((sum, d) => sum + d.users, 0) / usage.daily.length : 0;

  return (
    <main className="dashboard admin">
      <header className="admin__bar">
        <div className="admin__brand">
          <BrandMark size={32} />
          <h1 className="dashboard__title">Painel do admin</h1>
        </div>
        <button type="button" className="btn btn--ghost btn--sm" onClick={adminLogout}>Sair</button>
      </header>

      {metricsError && <div className="login-form__error" role="alert">⚠ Erro ao carregar as métricas.</div>}

      {accounts && usage && data && (
        <>
          <div className="dashboard-kpi-bar admin__kpis">
            <Kpi icon={<Users size={16} />} label="Usaram hoje" value={nf(usage.activeToday)}>
              contas que abriram o ranking hoje
            </Kpi>
            <Kpi icon={<CalendarCheck size={16} />} label="Usaram na semana" value={nf(usage.active7d)}>
              <WeekDelta current={usage.active7d} previous={usage.activePrevious7d} />
            </Kpi>
            <Kpi icon={<CreditCard size={16} />} label="Assinaturas ativas" value={nf(accounts.active)}>
              de {nf(accounts.total)} contas · {nf(accounts.new30d)} novas em 30 dias
            </Kpi>
            <Kpi icon={<TriangleAlert size={16} />} label="Assinantes parados" value={nf(usage.idleSubscribers)}
              tone={usage.idleSubscribers > 0 ? 'attention' : 'default'}>
              pagam, mas não abrem o painel há 14 dias ou mais
            </Kpi>
          </div>

          <div className="admin__charts">
            <section className="table-card admin__section admin__card" aria-labelledby="adm-usage-title">
              <div className="table-card__header">
                <h2 id="adm-usage-title" className="table-card__title">Contas que usaram, por dia</h2>
                <p className="table-card__subtitle">
                  Últimos 30 dias · média de {avgPerDay.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} por dia
                  · {nf(usage.active30d)} contas diferentes no período
                </p>
              </div>
              <AdminUsageChart daily={usage.daily} />
            </section>

            <section className="table-card admin__section admin__card" aria-labelledby="adm-plans-title">
              <div className="table-card__header">
                <h2 id="adm-plans-title" className="table-card__title">Contas por plano</h2>
                <p className="table-card__subtitle">
                  {nf(accounts.paid)} pagas no Stripe · {nf(accounts.granted)} criadas pelo admin
                </p>
              </div>
              <div className="admin-plans">
                <div className="admin-plans__meter" role="img"
                  aria-label={planSegments.map((s) => `${s.label}: ${s.value}`).join(', ')}>
                  {planSegments.filter((s) => s.value > 0).map((s) => (
                    <span key={s.key} className={`admin-plans__segment admin-plans__segment--${s.key}`}
                      style={{ flexGrow: s.value }} title={`${s.label}: ${nf(s.value)}`} />
                  ))}
                </div>
                <ul className="admin-plans__legend">
                  {planSegments.map((s) => (
                    <li key={s.key}>
                      <span className={`admin-plans__dot admin-plans__segment--${s.key}`} aria-hidden="true" />
                      <span className="admin-plans__name">{s.label}</span>
                      <span className="admin-plans__value">{nf(s.value)}</span>
                      <span className="admin-plans__pct">{pct(s.value)}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </div>

          <section className="table-card admin__section" aria-labelledby="adm-health-title">
            <div className="table-card__header">
              <h2 id="adm-health-title" className="table-card__title">Saúde dos dados</h2>
              <p className="table-card__subtitle">Se a coleta e o cálculo do ranking estão rodando.</p>
            </div>
            <div className="admin-health">
              <HealthItem ok={!isStale(data.lastMetricsUpdate, METRICS_STALE_MS)} label="Ranking recalculado"
                value={sinceLabel(data.lastMetricsUpdate)} detail={`${nf(data.rankedModels)} modelos no ranking`} />
              <HealthItem ok={!isStale(data.lastListingSeen, LISTINGS_STALE_MS)} label="Último anúncio coletado"
                value={sinceLabel(data.lastListingSeen)} detail={fmtDateTime(data.lastListingSeen)} />
              <HealthItem ok={data.activeListings > 0} label="Anúncios no ar"
                value={nf(data.activeListings)} detail={`${nf(data.ghostListings)} marcados como fantasma`} />
            </div>
          </section>
        </>
      )}

      <section className="table-card admin__section" aria-labelledby="adm-users-title">
        <div className="table-card__header">
          <div className="table-card__title-row">
            <h2 id="adm-users-title" className="table-card__title">Contas</h2>
            <button type="button" className={`btn btn--sm ${showCreate ? 'btn--ghost' : 'btn--primary'}`}
              onClick={() => setShowCreate((v) => !v)}
              aria-expanded={showCreate}>
              {showCreate ? <X size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
              {showCreate ? 'Fechar' : 'Nova conta'}
            </button>
          </div>
          <div className="admin__toolbar">
            <input type="search" className="form-input admin__search" placeholder="Buscar por e-mail"
              aria-label="Buscar por e-mail" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
            <SegmentedControl value={sort} labels={SORT_LABELS} ariaLabel="Ordenar contas" pillId="adminSortPill"
              onChange={(value) => { setSort(value); setPage(0); }} />
          </div>
        </div>
        {showCreate && (
          <div className="admin__create" aria-labelledby="adm-create-title">
            <h3 id="adm-create-title" className="admin__create-title">Criar conta sem pagamento</h3>
            <p className="table-card__subtitle">A conta já nasce ativa, sem cobrança no Stripe.</p>
            <form className="admin__form" onSubmit={handleCreate}>
              <div className="form-group">
                <label htmlFor="adm-new-email" className="form-label">E-mail</label>
                <input id="adm-new-email" type="email" className="form-input" required value={email}
                  onChange={(e) => setEmail(e.target.value)} disabled={creating} />
              </div>
              <div className="form-group">
                <label htmlFor="adm-new-password" className="form-label">Senha (8 a 100 caracteres)</label>
                <input id="adm-new-password" type="text" autoComplete="off" className="form-input" required minLength={8} maxLength={100}
                  value={password} onChange={(e) => setPassword(e.target.value)} disabled={creating} />
              </div>
              <div className="form-group">
                <label htmlFor="adm-new-plan" className="form-label">Plano</label>
                <select id="adm-new-plan" className="form-select" value={plan} onChange={(e) => setPlan(e.target.value as PlanId)} disabled={creating}>
                  <option value="STANDARD">{PLANS.STANDARD.name}</option>
                  <option value="ULTIMATE">{PLANS.ULTIMATE.name}</option>
                </select>
              </div>
              <button type="submit" className="btn btn--primary" disabled={creating} aria-busy={creating}>
                {creating ? 'Criando…' : 'Criar conta'}
              </button>
            </form>
            {createMessage && (
              <p className={createMessage.ok ? 'auth-msg' : 'auth-msg auth-msg--error'} role="status">
                {createMessage.text}
              </p>
            )}
          </div>
        )}
        {(usersError || actionError) && (
          <div className="login-form__error" role="alert" style={{ margin: '0 20px 12px' }}>
            ⚠ {actionError || 'Erro ao carregar as contas.'}
          </div>
        )}
        <div className="table-scroll-container">
          <table className="table">
            <thead>
              <tr>
                <th>E-mail</th><th>Plano</th><th>Status</th><th>Último acesso</th>
                <th title="Acessos e dias com uso nos últimos 30 dias">Uso (30 dias)</th>
                <th>Origem</th><th>Criada em</th><th>Período até</th><th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {users?.content.map((user) => (
                <tr key={user.id}>
                  <td>{user.email}</td>
                  <td>{user.plan ? PLANS[user.plan].name : '—'}</td>
                  <td>
                    <span className={`admin-status ${user.active ? 'admin-status--active' : 'admin-status--inactive'}`}>
                      {statusLabel(user)}
                    </span>
                  </td>
                  <td title={fmtDateTime(user.lastAccessAt)}>{lastAccessLabel(user.lastAccessAt)}</td>
                  <td>{usageLabel(user)}</td>
                  <td>{user.source === 'ADMIN' ? 'Admin' : user.source === 'STRIPE' ? 'Stripe' : '—'}</td>
                  <td>{fmtDate(user.createdAt)}</td>
                  <td>{fmtDate(user.currentPeriodEnd)}</td>
                  <td>
                    {user.source === 'ADMIN' ? (
                      <span className="admin__actions">
                        <button type="button" className="btn btn--ghost btn--sm"
                          onClick={() => act(() => setAdminUserActive(user.id, !user.active))}>
                          {user.active ? 'Desativar' : 'Reativar'}
                        </button>
                        <button type="button" className="btn btn--ghost btn--sm"
                          onClick={() => act(() => setAdminUserPlan(user.id, user.plan === 'ULTIMATE' ? 'STANDARD' : 'ULTIMATE'))}>
                          Mudar para {user.plan === 'ULTIMATE' ? PLANS.STANDARD.name : PLANS.ULTIMATE.name}
                        </button>
                      </span>
                    ) : (
                      <span className="admin__muted">Gerida pelo Stripe</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {users && users.content.length === 0 && <p className="admin__muted admin__empty">Nenhuma conta encontrada.</p>}
        </div>
        {users && <Pagination page={page} totalPages={users.totalPages} onPageChange={setPage} />}
      </section>
    </main>
  );
}
