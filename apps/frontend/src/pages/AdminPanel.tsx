import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import axios from 'axios';
import BrandMark from '../components/BrandMark';
import Pagination from '../components/Pagination';
import { PLANS, formatMonthlyPrice } from '../landing/content';
import {
  adminLogout, createAdminUser, getAdminMetrics, getAdminUsers, setAdminUserActive, setAdminUserPlan,
} from '../services/admin';
import type { AdminMetrics, AdminUser, AdminUserPage } from '../services/admin';
import type { PlanId } from '../types';

const PAGE_SIZE = 15;
const SEARCH_DEBOUNCE_MS = 300;

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');
const fmtDateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR') : '—');
const nf = (value: number) => value.toLocaleString('pt-BR');

function statusLabel(user: AdminUser): string {
  if (!user.status) return 'Sem assinatura';
  return user.active ? 'Ativa' : user.status === 'canceled' ? 'Cancelada' : user.status;
}

export default function AdminPanel() {
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [metricsError, setMetricsError] = useState(false);
  const [users, setUsers] = useState<AdminUserPage | null>(null);
  const [usersError, setUsersError] = useState(false);
  const [page, setPage] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [actionError, setActionError] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [plan, setPlan] = useState<PlanId>('STANDARD');
  const [creating, setCreating] = useState(false);
  const [createMessage, setCreateMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const loadMetrics = useCallback(() => {
    getAdminMetrics().then((m) => { setMetrics(m); setMetricsError(false); }).catch(() => setMetricsError(true));
  }, []);

  const loadUsers = useCallback(() => {
    getAdminUsers(page, PAGE_SIZE, search)
      .then((p) => { setUsers(p); setUsersError(false); })
      .catch(() => setUsersError(true));
  }, [page, search]);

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
  const data = metrics?.data;
  const cards: { label: string; value: string; sub: string }[] = accounts && data ? [
    { label: 'Contas', value: nf(accounts.total), sub: `${nf(accounts.active)} ativas · ${nf(accounts.inactive)} inativas` },
    { label: 'Padrão ativas', value: nf(accounts.standardActive), sub: formatMonthlyPrice(PLANS.STANDARD.monthlyPrice) + '/mês' },
    { label: 'Ultimate ativas', value: nf(accounts.ultimateActive), sub: formatMonthlyPrice(PLANS.ULTIMATE.monthlyPrice) + '/mês' },
    { label: 'Origem', value: `${nf(accounts.paid)} pagas`, sub: `${nf(accounts.granted)} criadas pelo admin` },
    { label: 'Contas novas', value: nf(accounts.new7d), sub: `últimos 7 dias · ${nf(accounts.new30d)} em 30 dias` },
    { label: 'Anúncios ativos', value: nf(data.activeListings), sub: `${nf(data.ghostListings)} fantasma · ${nf(data.rankedModels)} modelos no ranking` },
    { label: 'Métricas do ranking', value: fmtDate(data.lastMetricsUpdate), sub: `Última atualização ${fmtDateTime(data.lastMetricsUpdate)}` },
    { label: 'Último anúncio visto', value: fmtDate(data.lastListingSeen), sub: fmtDateTime(data.lastListingSeen) },
  ] : [];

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
      <div className="metrics-grid">
        {cards.map((card) => (
          <div key={card.label} className="metric-card">
            <div className="metric-card__header"><span className="metric-card__label">{card.label}</span></div>
            <span className="metric-card__value">{card.value}</span>
            <span className="metric-card__sub">{card.sub}</span>
          </div>
        ))}
      </div>

      <section className="table-card admin__section" aria-labelledby="adm-create-title">
        <div className="table-card__header">
          <h2 id="adm-create-title" className="table-card__title">Criar conta sem pagamento</h2>
        </div>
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
          <p className={createMessage.ok ? 'auth-msg' : 'auth-msg auth-msg--error'} role="status" style={{ padding: '0 20px 16px' }}>
            {createMessage.text}
          </p>
        )}
      </section>

      <section className="table-card admin__section" aria-labelledby="adm-users-title">
        <div className="table-card__header">
          <h2 id="adm-users-title" className="table-card__title">Contas</h2>
          <input type="search" className="form-input admin__search" placeholder="Buscar por e-mail"
            aria-label="Buscar por e-mail" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        </div>
        {(usersError || actionError) && (
          <div className="login-form__error" role="alert" style={{ margin: '0 20px 12px' }}>
            ⚠ {actionError || 'Erro ao carregar as contas.'}
          </div>
        )}
        <div className="table-scroll-container">
          <table className="table">
            <thead>
              <tr>
                <th>E-mail</th><th>Plano</th><th>Status</th><th>Origem</th><th>Criada em</th><th>Período até</th><th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {users?.content.map((user) => (
                <tr key={user.id}>
                  <td>{user.email}</td>
                  <td>{user.plan ? PLANS[user.plan].name : '—'}</td>
                  <td>{statusLabel(user)}</td>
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
