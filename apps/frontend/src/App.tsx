import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { getToken, isJwtExpired, removeToken } from './services/api';
import LandingPage from './landing/LandingPage';

// Landing é a entrada pública; as demais páginas ficam fora do bundle inicial.
const AuthPage = lazy(() => import('./pages/AuthPage'));
const CheckoutSuccessPage = lazy(() => import('./pages/CheckoutSuccessPage'));
const SubscriptionPage = lazy(() => import('./pages/SubscriptionPage'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Oportunidades = lazy(() => import('./pages/Oportunidades'));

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
                <Oportunidades />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
