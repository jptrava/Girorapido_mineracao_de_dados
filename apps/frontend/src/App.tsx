import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Oportunidades = lazy(() => import('./pages/Oportunidades'));
const MineracaoKdd = lazy(() => import('./pages/MineracaoKdd'));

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
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/oportunidades" element={<Oportunidades />} />
          <Route path="/mineracao" element={<MineracaoKdd />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
