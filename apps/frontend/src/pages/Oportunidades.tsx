import Header from '../components/Header';
import BackgroundAtmosphere from '../components/BackgroundAtmosphere';

export default function Oportunidades() {
  return (
    <>
      <BackgroundAtmosphere />
      <Header />

      <main className="dashboard">
        <div className="dashboard__header-row">
          <div>
            <h1 className="dashboard__title">Oportunidades de compra</h1>
            <p className="dashboard__subtitle">Anúncios de particular dos modelos que mais giram</p>
          </div>
        </div>

        <div className="empty-state">
          <p className="empty-state__text">Esta tela ainda está em construção.</p>
        </div>
      </main>
    </>
  );
}
