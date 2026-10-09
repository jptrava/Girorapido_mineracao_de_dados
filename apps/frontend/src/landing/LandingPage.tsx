import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Menu, X } from 'lucide-react';
import HeroSequence, { FINAL_FRAME } from './HeroSequence';
import {
  PLANS,
  PREVIEW_ROWS,
  REVIEWS,
  formatMonthlyPrice,
} from './content';
import { GIRO_FILTER_LABELS } from '../types';
import { isAuthenticated } from '../services/api';
import isotipoLogo from '../assets/logos/Isotipo_GR-96.webp';
import './landing.css';

const NAV_LINKS = [
  { href: '#como-funciona', label: 'Como funciona' },
  { href: '#produto', label: 'Produto' },
  { href: '#planos', label: 'Planos' },
  { href: '#depoimentos', label: 'Depoimentos' },
];

const STEPS = [
  {
    title: 'Coleta',
    day: 'Dia 0',
    text: 'Anúncios públicos de veículos são capturados com preço, ano, quilometragem e cidade.',
  },
  {
    title: 'Padronização',
    day: 'Dia 0',
    text: 'Marca e modelo são normalizados. “ONIX LT 1.0” e “Onix 1.0 LT” passam a ser o mesmo carro.',
  },
  {
    title: 'Acompanhamento',
    day: 'Dia 1 até sair do ar',
    text: 'Cada anúncio é verificado até sumir do portal. O intervalo entre publicar e sair é o tempo de pátio.',
  },
  {
    title: 'Decisão',
    day: 'Na sua próxima compra',
    text: 'Você vê o tempo médio por modelo, estado e cidade e decide o que vale a compra.',
  },
];

const currency = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

function Brand() {
  return (
    <Link to="/" className="lp-brand" aria-label="GiroRápido, página inicial">
      <img src={isotipoLogo} alt="" className="lp-brand__mark" width={28} height={28} />
      <span className="lp-brand__name">GiroRápido</span>
    </Link>
  );
}

function LandingHeader({ solid }: { solid: boolean }) {
  const [open, setOpen] = useState(false);
  const loggedIn = isAuthenticated();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className="lp-header" data-solid={solid || open}>
      <div className="lp-header__inner">
        <Brand />

        <nav className="lp-nav" aria-label="Seções">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} className="lp-nav__link">
              {link.label}
            </a>
          ))}
        </nav>

        <div className="lp-header__actions">
          <Link to={loggedIn ? '/dashboard' : '/login'} className="lp-header__signin">
            {loggedIn ? 'Dashboard' : 'Entrar'}
          </Link>
          <Link to="/criar-conta" className="lp-btn lp-btn--go lp-btn--sm">
            Criar conta
          </Link>
          <button
            type="button"
            className="lp-header__toggle"
            aria-expanded={open}
            aria-controls="lp-mobile-nav"
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={20} strokeWidth={1.75} /> : <Menu size={20} strokeWidth={1.75} />}
          </button>
        </div>
      </div>

      <nav
        id="lp-mobile-nav"
        className="lp-mobile-nav"
        aria-label="Seções"
        hidden={!open}
      >
        {NAV_LINKS.map((link) => (
          <a key={link.href} href={link.href} onClick={() => setOpen(false)}>
            {link.label}
          </a>
        ))}
        <Link to={loggedIn ? '/dashboard' : '/login'} onClick={() => setOpen(false)}>
          {loggedIn ? 'Dashboard' : 'Entrar'}
        </Link>
      </nav>
    </header>
  );
}

export default function LandingPage() {
  const mainRef = useRef<HTMLElement>(null);
  const [headerSolid, setHeaderSolid] = useState(false);

  // Header ganha fundo sólido quando o hero passa por baixo dele.
  useEffect(() => {
    const hero = mainRef.current?.querySelector('.hero');
    if (!hero) return;
    const observer = new IntersectionObserver(
      ([entry]) => setHeaderSolid(!entry.isIntersecting),
      { rootMargin: '-65px 0px 0px 0px' },
    );
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="lp">
      <a href="#conteudo" className="lp-skip">
        Pular para o conteúdo
      </a>
      <LandingHeader solid={headerSolid} />

      <main id="conteudo" ref={mainRef}>
        <HeroSequence labelledBy="hero-title">
          <h1 id="hero-title" className="hero__title">
            Saiba quanto tempo cada carro fica no pátio.
          </h1>
          <p className="hero__lead">
            O GiroRápido acompanha anúncios públicos da sua região e mostra quais modelos saem
            rápido e quais encalham.
          </p>
          <div className="hero__actions">
            <Link to="/criar-conta" className="lp-btn lp-btn--go">
              Criar conta
            </Link>
            <Link to="/dashboard" className="lp-btn lp-btn--line">
              Acessar dashboard
            </Link>
          </div>
        </HeroSequence>

        <section id="como-funciona" className="lp-section lp-how" aria-labelledby="how-title">
          <div className="lp-wrap">
            <h2 id="how-title" className="lp-h2 lp-how__title">
              Do anúncio publicado ao tempo médio de pátio.
            </h2>
            <p className="lp-lead lp-how__lead">
              O dado não é opinião nem tabela de preço. É o tempo que carros iguais ao seu levaram
              para sair do mercado, na sua região.
            </p>

            <ol className="lp-how__rail">
              {STEPS.map((step) => (
                <li key={step.title} className="lp-how__step">
                  <span className="lp-how__day">{step.day}</span>
                  <h3 className="lp-how__name">{step.title}</h3>
                  <p className="lp-how__text">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="produto" className="lp-section lp-product" aria-labelledby="product-title">
          <div className="lp-wrap lp-product__grid">
            <div className="lp-product__copy">
              <h2 id="product-title" className="lp-h2">
                O mercado da sua região, em uma tabela.
              </h2>
              <p className="lp-lead">
                Escolha estado e cidade, filtre por faixa de preço, marca e giro. Abra um modelo
                para ver preço médio, mínimo, máximo e os anúncios que ainda estão no ar.
              </p>
              <ul className="lp-product__facts">
                <li>
                  <strong>Até 15 dias</strong> alta saída
                </li>
                <li>
                  <strong>16 a 30 dias</strong> giro regular
                </li>
                <li>
                  <strong>31 dias ou mais</strong> giro lento
                </li>
              </ul>
            </div>

            <figure className="lp-preview">
              <div className="lp-preview__bar">
                <span>Ranking de giro</span>
                <span className="lp-preview__filters">SP · Atual (30 dias)</span>
              </div>
              <table className="lp-preview__table">
                <thead>
                  <tr>
                    <th scope="col">Modelo</th>
                    <th scope="col" className="num">
                      Dias de pátio
                    </th>
                    <th scope="col" className="num lp-preview__price-col">
                      Preço médio
                    </th>
                    <th scope="col">Giro</th>
                  </tr>
                </thead>
                <tbody>
                  {PREVIEW_ROWS.map((row) => (
                    <tr key={row.segment}>
                      <td>{row.segment}</td>
                      <td className="num">{row.days}</td>
                      <td className="num lp-preview__price-col">{currency(row.price)}</td>
                      <td>
                        <span className={`lp-giro lp-giro--${row.status}`}>
                          {GIRO_FILTER_LABELS[row.status]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <figcaption className="lp-preview__caption">
                Exemplo com dados fictícios. Não representa o mercado real.
              </figcaption>
            </figure>
          </div>
        </section>

        <section id="planos" className="lp-section lp-pricing" aria-labelledby="pricing-title">
          <div className="lp-wrap">
            <h2 id="pricing-title" className="lp-h2">
              Um plano para cada tamanho de operação.
            </h2>
            <p className="lp-note">Valores provisórios. Preços e limites finais ainda serão definidos.</p>

            <div className="lp-plans">
              {PLANS.map((plan) => (
                <article
                  key={plan.id}
                  className="lp-plan"
                  data-featured={plan.featured ? 'true' : undefined}
                  aria-labelledby={`plan-${plan.id}`}
                >
                  {plan.featured && <span className="lp-plan__flag">Mais escolhido</span>}
                  <h3 id={`plan-${plan.id}`} className="lp-plan__name">
                    {plan.name}
                  </h3>
                  <p className="lp-plan__summary">{plan.summary}</p>
                  <p className="lp-plan__price">
                    <span className="lp-plan__amount">{formatMonthlyPrice(plan.monthlyPrice)}</span>
                    <span className="lp-plan__period">/mês</span>
                  </p>
                  <ul className="lp-plan__benefits">
                    {plan.benefits.map((benefit) => (
                      <li key={benefit}>
                        <Check size={16} strokeWidth={2} aria-hidden="true" />
                        {benefit}
                      </li>
                    ))}
                  </ul>
                  <Link
                    to={`/criar-conta?plano=${plan.id}`}
                    className={`lp-btn ${plan.featured ? 'lp-btn--go' : 'lp-btn--line'} lp-plan__cta`}
                    aria-label={`Criar conta no plano ${plan.name}`}
                  >
                    Criar conta
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="depoimentos" className="lp-section lp-reviews" aria-labelledby="reviews-title">
          <div className="lp-wrap">
            <h2 id="reviews-title" className="lp-h2">
              Quem compra carro para revender.
            </h2>
            <p className="lp-note">Depoimentos ilustrativos. Pessoas e falas fictícias.</p>

            <div className="lp-reviews__grid">
              {REVIEWS.map((review, index) => (
                <figure
                  key={review.name}
                  className={index === 0 ? 'lp-quote lp-quote--lead' : 'lp-quote'}
                >
                  <blockquote>
                    <p>“{review.quote}”</p>
                  </blockquote>
                  <figcaption>
                    <span className="lp-quote__avatar" aria-hidden="true">
                      {review.name.charAt(0)}
                    </span>
                    <span>
                      <span className="lp-quote__name">{review.name}</span>
                      <span className="lp-quote__role">
                        {review.role}, {review.place}
                      </span>
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-final" aria-labelledby="final-title">
          <img className="lp-final__image" src={FINAL_FRAME} alt="" loading="lazy" decoding="async" />
          <div className="lp-wrap lp-final__content">
            <h2 id="final-title" className="lp-h2 lp-final__title">
              Compre o que sai do pátio primeiro.
            </h2>
            <p className="lp-lead">Crie sua conta e veja o giro da sua região hoje.</p>
            <Link to="/criar-conta" className="lp-btn lp-btn--go">
              Criar conta
              <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap lp-footer__inner">
          <Brand />
          <nav aria-label="Rodapé" className="lp-footer__links">
            <a href="#como-funciona">Como funciona</a>
            <a href="#planos">Planos</a>
            <Link to="/login">Entrar</Link>
          </nav>
          <p className="lp-footer__legal">© {new Date().getFullYear()} GiroRápido</p>
        </div>
      </footer>
    </div>
  );
}
