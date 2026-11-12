import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ArrowUpRight, Check, Menu, RotateCcw, Search, X } from 'lucide-react';
import { PLANS, PREVIEW_ROWS, REVIEWS, formatMonthlyPrice } from './content';
import { BRAZILIAN_STATES, GIRO_FILTER_LABELS } from '../types';
import type { GiroFilter } from '../types';
import { isAuthenticated } from '../services/api';
import BrandMark from '../components/BrandMark';
import heroImagem from './img/hero.webp';
import carroLateral from './img/carro-lateral.webp';
import carroTraseira from './img/carro-traseira.webp';
import porDoSol from './img/por-do-sol.webp';
import './landing.css';

const NAV_LINKS = [
  { href: '#recursos', label: 'Recursos' },
  { href: '#ranking', label: 'Ranking' },
  { href: '#como-funciona', label: 'Como funciona' },
  { href: '#planos', label: 'Planos' },
];

const STEPS = [
  {
    title: 'Coleta',
    text: 'Anúncios públicos de veículos entram com preço, ano, quilometragem e cidade.',
  },
  {
    title: 'Padronização',
    text: 'Marca e modelo são normalizados: "ONIX LT 1.0" e "Onix 1.0 LT" viram o mesmo carro.',
  },
  {
    title: 'Acompanhamento',
    text: 'Cada anúncio é verificado até sair do ar. Esse intervalo é o tempo de pátio.',
  },
  {
    title: 'Decisão',
    text: 'Você vê o tempo médio por modelo, estado e cidade antes de dar o lance.',
  },
];

const BRANDS = ['Chevrolet', 'Fiat', 'Volkswagen', 'Hyundai', 'Toyota', 'Jeep', 'Renault', 'Honda'];

const PRICE_RANGES = [
  { value: 'ate-50', label: 'Até R$ 50 mil' },
  { value: '50-100', label: 'R$ 50 a 100 mil' },
  { value: '100-150', label: 'R$ 100 a 150 mil' },
  { value: 'acima-150', label: 'Acima de R$ 150 mil' },
];

const RANKING_FILTERS: GiroFilter[] = ['all', 'fast', 'normal', 'slow'];

const EASE = [0.16, 1, 0.3, 1] as const;

const currency = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

/** Bloco que entra ao aparecer na tela; parado com movimento reduzido. */
function Reveal({
  children,
  className,
  delay = 0,
  as = 'div',
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  as?: 'div' | 'li' | 'figure';
}) {
  const reduce = useReducedMotion();
  const Tag = motion[as];
  return (
    <Tag
      className={className}
      initial={reduce ? false : { opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.7, delay, ease: EASE }}
    >
      {children}
    </Tag>
  );
}

function Brand() {
  return (
    <Link to="/" className="lp-brand" aria-label="GiroRápido, página inicial">
      <BrandMark size={28} />
      <span className="lp-brand__name">GiroRápido</span>
    </Link>
  );
}

function LandingNav() {
  const [open, setOpen] = useState(false);
  const loggedIn = isAuthenticated();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className="lp-nav" data-open={open}>
      <div className="lp-nav__bar">
        <Brand />
        <nav className="lp-nav__links" aria-label="Seções">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
        </nav>
        <div className="lp-nav__actions">
          <Link to={loggedIn ? '/dashboard' : '/login'} className="lp-nav__signin">
            {loggedIn ? 'Dashboard' : 'Entrar'}
          </Link>
          <Link to="/create-account" className="lp-btn lp-btn--go lp-btn--sm">
            Criar conta
          </Link>
          <button
            type="button"
            className="lp-nav__toggle"
            aria-expanded={open}
            aria-controls="lp-menu"
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={20} strokeWidth={1.75} /> : <Menu size={20} strokeWidth={1.75} />}
          </button>
        </div>
      </div>
      <nav id="lp-menu" className="lp-nav__menu" aria-label="Seções" hidden={!open}>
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

/** Barra de consulta do hero: escolhe região e leva ao ranking (login antes, se preciso). */
function HeroSearch() {
  const navigate = useNavigate();
  const [period, setPeriod] = useState<'30' | '7'>('30');

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    navigate(isAuthenticated() ? '/dashboard' : '/login');
  };

  return (
    <form
      className="lp-search"
      onSubmit={submit}
      onReset={() => setPeriod('30')}
      aria-label="Consultar o giro da sua região"
    >
      <fieldset className="lp-search__period">
        <legend className="lp-sr-only">Período</legend>
        {(['30', '7'] as const).map((value) => (
          <label key={value} className="lp-search__pill" data-active={period === value}>
            <input
              type="radio"
              name="periodo"
              value={value}
              checked={period === value}
              onChange={() => setPeriod(value)}
            />
            Últimos {value} dias
          </label>
        ))}
      </fieldset>

      <div className="lp-search__fields">
        <label className="lp-field">
          <span className="lp-field__label">Estado</span>
          <select name="uf" defaultValue="SP">
            {BRAZILIAN_STATES.map((state) => (
              <option key={state.uf} value={state.uf}>
                {state.name}
              </option>
            ))}
          </select>
        </label>
        <label className="lp-field">
          <span className="lp-field__label">Marca</span>
          <select name="marca" defaultValue="">
            <option value="">Todas as marcas</option>
            {BRANDS.map((brand) => (
              <option key={brand} value={brand}>
                {brand}
              </option>
            ))}
          </select>
        </label>
        <label className="lp-field">
          <span className="lp-field__label">Faixa de preço</span>
          <select name="preco" defaultValue="">
            <option value="">Qualquer valor</option>
            {PRICE_RANGES.map((range) => (
              <option key={range.value} value={range.value}>
                {range.label}
              </option>
            ))}
          </select>
        </label>
        <div className="lp-search__buttons">
          <button type="submit" className="lp-round lp-round--go" aria-label="Ver o giro">
            <Search size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button type="reset" className="lp-round" aria-label="Limpar filtros">
            <RotateCcw size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
    </form>
  );
}

function Hero() {
  const reduce = useReducedMotion();
  const enter = (delay: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 24 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.8, delay, ease: EASE },
        };

  return (
    <section className="lp-hero" aria-labelledby="hero-title">
      <div className="lp-hero__card">
        <img className="lp-hero__image" src={heroImagem} alt="" fetchPriority="high" decoding="async" />
        <div className="lp-hero__scrim" aria-hidden="true" />
        <LandingNav />
        <div className="lp-hero__content">
          <motion.p className="lp-eyebrow" {...enter(0.05)}>
            Para lojistas de seminovos
          </motion.p>
          <motion.h1 id="hero-title" className="lp-hero__title" {...enter(0.12)}>
            Saiba quais carros saem rápido do pátio.
          </motion.h1>
          <motion.p className="lp-hero__lead" {...enter(0.2)}>
            Tempo médio de venda por modelo, estado e cidade, calculado a partir de anúncios reais.
          </motion.p>
        </div>
        <motion.div
          className="lp-hero__search"
          initial={reduce ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.4, ease: EASE }}
        >
          <HeroSearch />
        </motion.div>
      </div>
    </section>
  );
}

function Bento() {
  return (
    <section id="recursos" className="lp-section" aria-labelledby="bento-title">
      <div className="lp-wrap">
        <Reveal>
          <h2 id="bento-title" className="lp-h2">
            Preço de tabela não diz o que vende. <span className="lp-h2__muted">O tempo de pátio diz.</span>
          </h2>
        </Reveal>

        <div className="lp-bento">
          <Reveal className="lp-bento__cell lp-bento__photo" delay={0.05}>
            <img src={carroLateral} alt="Carro preto em estrada no deserto ao entardecer" loading="lazy" decoding="async" />
          </Reveal>
          <Reveal className="lp-bento__cell lp-bento__accent" delay={0.1}>
            <span className="lp-bento__big">30 min</span>
            <p>O ranking é recalculado a cada meia hora com os anúncios que entraram e saíram.</p>
          </Reveal>
          <Reveal className="lp-bento__cell lp-bento__dark" delay={0.15}>
            <BrandMark size={44} />
            <h3>Feito para quem compra para revender</h3>
            <p>
              Antes do lance, você vê quanto tempo o mesmo modelo, no mesmo ano, levou para vender na
              sua cidade.
            </p>
          </Reveal>
          <Reveal className="lp-bento__cell lp-bento__sources" delay={0.2}>
            <h3>Anúncios da OLX e da Webmotors</h3>
            <p>Cada anúncio é acompanhado até sair do ar.</p>
          </Reveal>
          <Reveal className="lp-bento__cell lp-bento__tall" delay={0.25}>
            <img src={carroTraseira} alt="" loading="lazy" decoding="async" />
            <p className="lp-bento__overlay">Comprou certo quando o carro sai em 15 dias.</p>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function Banner() {
  return (
    <section className="lp-section lp-section--tight" aria-labelledby="banner-title">
      <div className="lp-wrap">
        <Reveal className="lp-banner">
          <img className="lp-banner__image" src={porDoSol} alt="" loading="lazy" decoding="async" />
          <div className="lp-banner__content">
            <h2 id="banner-title" className="lp-banner__title">
              Antes do lance, veja o giro.
            </h2>
            <p>Abra um modelo e compare com os anúncios que ainda estão no ar na sua região.</p>
            <Link to="/create-account" className="lp-btn lp-btn--go">
              Criar conta
              <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Ranking() {
  const [filter, setFilter] = useState<GiroFilter>('all');
  const reduce = useReducedMotion();
  const rows = PREVIEW_ROWS.filter((row) => filter === 'all' || row.status === filter);

  return (
    <section id="ranking" className="lp-section" aria-labelledby="ranking-title">
      <div className="lp-wrap">
        <div className="lp-ranking__head">
          <Reveal>
            <h2 id="ranking-title" className="lp-h2">
              O mercado da sua região, em uma lista.
            </h2>
          </Reveal>
          <div className="lp-tabs" role="group" aria-label="Filtrar por faixa de giro">
            {RANKING_FILTERS.map((value) => (
              <button
                key={value}
                type="button"
                className="lp-tabs__item"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {GIRO_FILTER_LABELS[value]}
              </button>
            ))}
          </div>
        </div>

        <motion.ul className="lp-cards" layout={!reduce}>
          <AnimatePresence mode="popLayout" initial={false}>
            {rows.map((row) => (
              <motion.li
                key={row.segment}
                layout={!reduce}
                className="lp-card"
                initial={reduce ? false : { opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduce ? undefined : { opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.35, ease: EASE }}
              >
                <div className="lp-card__top">
                  <span className={`lp-giro lp-giro--${row.status}`}>{GIRO_FILTER_LABELS[row.status]}</span>
                </div>
                <p className="lp-card__days">
                  {row.days}
                  <span> dias</span>
                </p>
                <h3 className="lp-card__name">{row.segment}</h3>
                <dl className="lp-card__specs">
                  <div>
                    <dt>Preço médio</dt>
                    <dd>{currency(row.price)}</dd>
                  </div>
                  <div>
                    <dt>Região</dt>
                    <dd>SP</dd>
                  </div>
                </dl>
              </motion.li>
            ))}
          </AnimatePresence>
        </motion.ul>
        <p className="lp-note">Exemplo com dados fictícios. Não representa o mercado real.</p>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="como-funciona" className="lp-how" aria-labelledby="how-title">
      <div className="lp-wrap lp-how__grid">
        <div className="lp-how__media">
          <img src={carroLateral} alt="" loading="lazy" decoding="async" />
        </div>
        <div className="lp-how__copy">
          <Reveal>
            <h2 id="how-title" className="lp-h2">
              Do anúncio publicado ao tempo médio de pátio.
            </h2>
          </Reveal>
          <ol className="lp-how__steps">
            {STEPS.map((step, index) => (
              <Reveal key={step.title} as="li" className="lp-how__step" delay={index * 0.06}>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

function Pricing() {
  return (
    <section id="planos" className="lp-section" aria-labelledby="pricing-title">
      <div className="lp-wrap lp-pricing">
        <Reveal className="lp-pricing__copy">
          <h2 id="pricing-title" className="lp-h2">
            Dois planos. Todos os estados.
          </h2>
          <p className="lp-lead">Sem limite de cidades ou consultas. Cancele quando quiser.</p>
        </Reveal>
        <div className="lp-plans">
          {(['STANDARD', 'ULTIMATE'] as const).map((id, index) => (
            <Reveal key={id} className="lp-plan" delay={0.1 * (index + 1)}>
              <h3 className="lp-plan__name">{PLANS[id].name}</h3>
              <p className="lp-plan__summary">{PLANS[id].summary}</p>
              <p className="lp-plan__price">
                <span className="lp-plan__amount">{formatMonthlyPrice(PLANS[id].monthlyPrice)}</span>
                <span className="lp-plan__period">/mês</span>
              </p>
              <ul className="lp-plan__benefits">
                {PLANS[id].benefits.map((benefit) => (
                  <li key={benefit}>
                    <Check size={16} strokeWidth={2} aria-hidden="true" />
                    {benefit}
                  </li>
                ))}
              </ul>
              <Link to={`/create-account?plano=${id.toLowerCase()}`} className="lp-btn lp-btn--go lp-plan__cta">
                Assinar {PLANS[id].name}
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function Reviews() {
  const [lead, ...rest] = REVIEWS;
  return (
    <section className="lp-section" aria-labelledby="reviews-title">
      <div className="lp-wrap">
        <Reveal>
          <p className="lp-eyebrow">Depoimentos</p>
          <h2 id="reviews-title" className="lp-h2">
            Quem compra carro para revender.
          </h2>
          <p className="lp-note">Depoimentos ilustrativos. Pessoas e falas fictícias.</p>
        </Reveal>
        <div className="lp-reviews">
          <Reveal as="figure" className="lp-quote lp-quote--lead">
            <blockquote>
              <p>“{lead.quote}”</p>
            </blockquote>
            <Attribution name={lead.name} role={lead.role} place={lead.place} />
          </Reveal>
          <div className="lp-reviews__side">
            {rest.map((review, index) => (
              <Reveal key={review.name} as="figure" className="lp-quote" delay={0.08 * (index + 1)}>
                <blockquote>
                  <p>“{review.quote}”</p>
                </blockquote>
                <Attribution name={review.name} role={review.role} place={review.place} />
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Attribution({ name, role, place }: { name: string; role: string; place: string }) {
  return (
    <figcaption className="lp-quote__by">
      <span className="lp-quote__avatar" aria-hidden="true">
        {name
          .split(' ')
          .map((part) => part[0])
          .slice(0, 2)
          .join('')}
      </span>
      <span>
        <span className="lp-quote__name">{name}</span>
        <span className="lp-quote__role">
          {role}, {place}
        </span>
      </span>
    </figcaption>
  );
}

function Footer() {
  return (
    <footer className="lp-footer">
      <div className="lp-wrap">
        <div className="lp-footer__cta">
          <h2 className="lp-footer__title">Compre o que sai do pátio primeiro.</h2>
          <Link to="/create-account" className="lp-btn lp-btn--go">
            Criar conta
            <ArrowUpRight size={18} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
        <p className="lp-footer__wordmark" aria-hidden="true">
          Giro<span>Rápido</span>
        </p>
        <div className="lp-footer__bottom">
          <Brand />
          <nav aria-label="Rodapé" className="lp-footer__links">
            {NAV_LINKS.map((link) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
            <Link to="/login">Entrar</Link>
          </nav>
          <p className="lp-footer__legal">© {new Date().getFullYear()} GiroRápido</p>
        </div>
      </div>
    </footer>
  );
}

export default function LandingPage() {
  return (
    <div className="lp">
      <a href="#conteudo" className="lp-skip">
        Pular para o conteúdo
      </a>
      <main id="conteudo">
        <Hero />
        <Bento />
        <Banner />
        <Ranking />
        <HowItWorks />
        <Pricing />
        <Reviews />
      </main>
      <Footer />
    </div>
  );
}
