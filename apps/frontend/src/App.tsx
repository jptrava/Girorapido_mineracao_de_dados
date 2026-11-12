import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { getToken, isJwtExpired, removeToken } from './services/api';
import { useOpportunitiesAccess } from './services/access';
import { isAdminAuthenticated } from './services/admin';
import LandingPage from './landing/LandingPage';

// Landing é a entrada pública; as demais páginas ficam fora do bundle inicial.
const AuthPage = lazy(() => import('./pages/AuthPage'));
const CheckoutSuccessPage = lazy(() => import('./pages/CheckoutSuccessPage'));
const SubscriptionPage = lazy(() => import('./pages/SubscriptionPage'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Oportunidades = lazy(() => import('./pages/Oportunidades'));
const AdminLogin = lazy(() => import('./pages/AdminLogin'));
const AdminPanel = lazy(() => import('./pages/AdminPanel'));
const OportunidadesBloqueada = lazy(() => import('./pages/OportunidadesBloqueada'));

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { pathname, search } = useLocation();
  const token = getToken();
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  if (isJwtExpired(token)) {
    removeToken();
    return <Navigate to={`/login?expired=true&next=${encodeURIComponent(pathname + search)}`} replace />;
  }
  return <>{children}</>;
}

/** Painel admin: sem token de admin válido, vai ao login do painel (o backend também exige ROLE_ADMIN). */
function AdminRoute({ children }: { children: React.ReactNode }) {
  return isAdminAuthenticated() ? <>{children}</> : <Navigate to="/painel/login" replace />;
}

/** Oportunidades é do plano Ultimate; o Padrão vê a tela de upgrade (o backend também recusa com 403). */
function UltimateRoute({ children }: { children: React.ReactNode }) {
  const access = useOpportunitiesAccess();
  if (access === null) return null;
  return access ? <>{children}</> : <OportunidadesBloqueada />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense
        fallback={
          <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }} aria-label="Carregando">
            <span className="spinner" style={{ width: 28, height: 28 }} />
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/create-account" element={<AuthPage />} />
          <Route path="/login" element={<AuthPage />} />
          <Route path="/checkout/sucesso" element={<CheckoutSuccessPage />} />
          <Route
            path="/assinatura"
            element={
              <ProtectedRoute>
                <SubscriptionPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/oportunidades"
            element={
              <ProtectedRoute>
                <UltimateRoute>
                  <Oportunidades />
                </UltimateRoute>
              </ProtectedRoute>
            }
          />
          <Route path="/painel/login" element={<AdminLogin />} />
          <Route
            path="/painel"
            element={
              <AdminRoute>
                <AdminPanel />
              </AdminRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
