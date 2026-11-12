import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowDown, ArrowRight, Banknote, Check, Menu, Search, Timer, X } from 'lucide-react';
import { isAuthenticated } from '../services/api';
import { PLANS, formatMonthlyPrice } from './content';
import BrandMark from '../components/BrandMark';
import heroImagem from './img/hero.webp';
import porDoSol from './img/por-do-sol.webp';
import './landing.css';

/** Telas do pitch, na ordem da apresentação. O id é a âncora; o rótulo aparece no indicador lateral. */
const SLIDES = [
  { id: 'inicio', label: 'Início' },
  { id: 'hoje', label: 'Como é hoje' },
  { id: 'ranking', label: 'O que sai mais rápido' },
  { id: 'oportunidades', label: 'Oportunidades de compra' },
  { id: 'como-funciona', label: 'Como funciona' },
  { id: 'resultados', label: 'O que você ganha' },
  { id: 'para-quem', label: 'Para quem é' },
  { id: 'assinatura', label: 'Assinatura' },
  { id: 'comecar', label: 'Começar' },
] as const;

const NAV_LINKS = [
  { href: '#ranking', label: 'O que sai mais rápido' },
  { href: '#oportunidades', label: 'Oportunidades' },
  { href: '#como-funciona', label: 'Como funciona' },
  { href: '#assinatura', label: 'Assinatura' },
];

const PAINS = [
  { icon: Search, text: 'Você abre a FIPE e fica caçando anúncio.' },
  { icon: Timer, text: 'Nem todo carro barato é um carro que sai rápido.' },
  { icon: Banknote, text: 'Carro parado no pátio é dinheiro parado.' },
];

const STEPS = [
  'A gente acompanha os anúncios de lojas todos os dias.',
  'Descobre quais carros saem mais rápido no seu estado e na sua cidade.',
  'Busca os particulares desses carros em outras plataformas e te mostra as melhores margens.',
];

const BENEFITS = [
  'Menos tempo procurando carro.',
  'Compra com margem, de carro que tem saída.',
  'Menos dinheiro parado no pátio.',
  'Decisão com base no mercado, não só no feeling.',
];

const SIGNUP_PATH = '/create-account';
const EASE = [0.16, 1, 0.3, 1] as const;

/* ── Prints do sistema ─────────────────────────────────────────
   Gerados por `npm run prints:landing` em ./prints, a partir de um ambiente com dados
   reais. Enquanto a pasta não existe, as seções aparecem sem a imagem: a página nunca
   mostra tela montada à mão. */
interface PrintSize {
  largura: number;
  altura: number;
}

const PRINT_SIZES: Record<string, PrintSize> =
  Object.values(
    import.meta.glob<Record<string, PrintSize>>('./prints/manifest.json', { eager: true, import: 'default' }),
  )[0] ?? {};

const PRINT_URLS = import.meta.glob<string>('./prints/*.{webp,png}', {
  eager: true,
  query: '?url',
  import: 'default',
});

type PrintName = 'ranking' | 'oportunidades' | 'oportunidade-zoom';

function findPrint(name: PrintName) {
  const size = PRINT_SIZES[name];
  const webp = PRINT_URLS[`./prints/${name}.webp`];
  if (!size || !webp) return null;
  return { webp, png: PRINT_URLS[`./prints/${name}.png`] ?? webp, ...size };
}

function SystemPrint({
  name,
  alt,
  framed = true,
  eager = false,
  className = '',
}: {
  name: PrintName;
  alt: string;
  framed?: boolean;
  eager?: boolean;
  className?: string;
}) {
  const print = findPrint(name);
  if (!print) return null;
  return (
    <figure className={`lp-print ${framed ? 'lp-print--framed' : ''} ${className}`}>
      {framed && <div className="lp-print__bar" aria-hidden="true" />}
      <picture>
        <source srcSet={print.webp} type="image/webp" />
        <img
          src={print.png}
          alt={alt}
          width={print.largura}
          height={print.altura}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
        />
      </picture>
    </figure>
  );
}

/** Bloco que entra ao aparecer na tela; parado com movimento reduzido. */
function Reveal({
  children,
  className = '',
  delay = 0,
  as = 'div',
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  as?: 'div' | 'li';
}) {
  const reduce = useReducedMotion();
  const Tag = motion[as];
  return (
    <Tag
      className={`lp-reveal ${className}`}
      initial={reduce ? false : { opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.7, delay, ease: EASE }}
    >
      {children}
    </Tag>
  );
}

/**
 * Modo apresentação: acompanha a tela que está no centro da janela e leva à próxima
 * ou à anterior pelo teclado (setas, PageDown/PageUp e espaço).
 */
function usePitchNavigation() {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);

  const goTo = useCallback(
    (index: number) => {
      const slide = document.getElementById(SLIDES[index]?.id ?? '');
      slide?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    },
    [reduce],
  );

  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const slides = SLIDES.map((slide) => document.getElementById(slide.id));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = slides.indexOf(entry.target as HTMLElement);
          activeRef.current = index;
          setActive(index);
        }
      },
      // Faixa estreita no meio da janela: ativa é a tela que cruza o centro.
      { rootMargin: '-49% 0px -49% 0px' },
    );
    slides.forEach((slide) => slide && observer.observe(slide));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, select, textarea, [contenteditable]')) return;
      if (event.key === ' ' && target?.closest('button, a')) return;

      const forward = ['ArrowDown', 'PageDown'].includes(event.key) || (event.key === ' ' && !event.shiftKey);
      const back = ['ArrowUp', 'PageUp'].includes(event.key) || (event.key === ' ' && event.shiftKey);
      if (!forward && !back) return;

      // Tela mais alta que a janela (zoom, notebook pequeno): deixa a rolagem normal mostrar o resto.
      const rect = document.getElementById(SLIDES[activeRef.current].id)?.getBoundingClientRect();
      if (rect && forward && rect.bottom > window.innerHeight + 48) return;
      if (rect && back && rect.top < -48) return;

      const next = activeRef.current + (forward ? 1 : -1);
      if (next < 0 || next >= SLIDES.length) return;
      event.preventDefault();
      goTo(next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goTo]);

  return { active, goTo };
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
          <Link to={SIGNUP_PATH} className="lp-btn lp-btn--go lp-btn--sm">
            Começar agora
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
    <section id="inicio" className="lp-slide lp-hero" aria-labelledby="hero-title">
      <div className="lp-hero__card">
        <img className="lp-hero__image" src={heroImagem} alt="" fetchPriority="high" decoding="async" />
        <div className="lp-hero__scrim" aria-hidden="true" />
        <LandingNav />
        <div className="lp-hero__content">
          <motion.h1 id="hero-title" className="lp-hero__title" {...enter(0.05)}>
            Quem compra bem, vende bem.
          </motion.h1>
          <motion.p className="lp-hero__lead" {...enter(0.14)}>
            Saiba quais carros saem mais rápido e receba as melhores oportunidades de compra de particular,
            com a margem já calculada.
          </motion.p>
          <motion.div className="lp-hero__actions" {...enter(0.22)}>
            <Link to={SIGNUP_PATH} className="lp-btn lp-btn--go">
              Começar agora
              <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
            </Link>
            <a href="#hoje" className="lp-btn lp-btn--ghost">
              Ver como funciona
              <ArrowDown size={18} strokeWidth={1.75} aria-hidden="true" />
            </a>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

function Today() {
  return (
    <section id="hoje" className="lp-slide" aria-labelledby="hoje-title">
      <div className="lp-wrap lp-today">
        <Reveal>
          <h2 id="hoje-title" className="lp-h2 lp-h2--xl">
            Hoje, comprar bem dá trabalho.
          </h2>
        </Reveal>
        <ul className="lp-today__list">
          {PAINS.map(({ icon: Icon, text }, index) => (
            <Reveal key={text} as="li" className="lp-today__item" delay={0.08 * (index + 1)}>
              <Icon size={36} strokeWidth={1.5} aria-hidden="true" />
              <p>{text}</p>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Ranking() {
  const hasPrint = findPrint('ranking') !== null;
  return (
    <section id="ranking" className="lp-slide" aria-labelledby="ranking-title">
      <div className={`lp-wrap lp-wrap--wide lp-split ${hasPrint ? '' : 'lp-split--solo'}`}>
        <Reveal className="lp-split__copy">
          <h2 id="ranking-title" className="lp-h2">
            Veja o que está saindo mais rápido no seu estado.
          </h2>
          <p className="lp-lead">
            A gente acompanha os anúncios das lojas todos os dias e mostra os carros que mais giram. Por estado
            e também por cidade.
          </p>
          <ul className="lp-chips" aria-label="Filtros que você pode trocar">
            <li className="lp-chip lp-chip--on">Estado: SP</li>
            <li className="lp-chip">Todas as cidades</li>
            <li className="lp-chips__hint">Troque o estado ou escolha a sua cidade.</li>
          </ul>
        </Reveal>
        {hasPrint && (
          <Reveal className="lp-split__media" delay={0.1}>
            <SystemPrint
              name="ranking"
              alt="Tela de ranking do GiroRápido no estado de São Paulo: lista dos carros que vendem mais rápido, com dias para vender e preço de mercado."
            />
          </Reveal>
        )}
      </div>
    </section>
  );
}

function Opportunities() {
  const hasPrint = findPrint('oportunidades') !== null;
  return (
    <section id="oportunidades" className="lp-slide" aria-labelledby="oportunidades-title">
      <div className="lp-wrap lp-wrap--wide">
        <div className={`lp-spot ${hasPrint ? '' : 'lp-spot--solo'}`}>
          <Reveal className="lp-spot__copy">
            <h2 id="oportunidades-title" className="lp-h2">
              A oportunidade chega pronta.
            </h2>
            <p className="lp-lead">
              Para os 30 carros que mais saem, a gente busca anúncios de particular em outras plataformas e
              mostra os que têm a melhor margem para você. É só entrar em contato e fechar negócio.
            </p>
            <p className="lp-note">Margem estimada; preparo e quilometragem ficam por sua conta.</p>
          </Reveal>
          {hasPrint && (
            <Reveal className="lp-spot__media" delay={0.1}>
              <SystemPrint
                name="oportunidades"
                alt="Tela de oportunidades de compra do GiroRápido em São Paulo: anúncios de particular com preço, preço FIPE e margem estimada em destaque."
              />
              <SystemPrint
                name="oportunidade-zoom"
                framed={false}
                className="lp-spot__zoom"
                alt="Recorte de uma oportunidade: dados do carro, preço do anúncio, preço FIPE e a margem estimada em verde."
              />
            </Reveal>
          )}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="como-funciona" className="lp-slide lp-slide--tinted" aria-labelledby="how-title">
      <div className="lp-wrap">
        <Reveal>
          <h2 id="how-title" className="lp-h2 lp-h2--xl">
            Como funciona.
          </h2>
        </Reveal>
        <ol className="lp-steps">
          {STEPS.map((step, index) => (
            <Reveal key={step} as="li" className="lp-steps__item" delay={0.1 * index}>
              <span className="lp-steps__number" aria-hidden="true">
                {index + 1}
              </span>
              <p>{step}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Results() {
  return (
    <section id="resultados" className="lp-slide" aria-labelledby="results-title">
      <div className="lp-wrap">
        <Reveal>
          <h2 id="results-title" className="lp-h2 lp-h2--xl">
            Compre melhor. <span className="lp-h2__accent">Gire mais rápido.</span>
          </h2>
        </Reveal>
        <ul className="lp-gains">
          {BENEFITS.map((benefit, index) => (
            <Reveal key={benefit} as="li" className="lp-gains__item" delay={0.06 * index}>
              <Check size={28} strokeWidth={2} aria-hidden="true" />
              <p>{benefit}</p>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Audience() {
  return (
    <section id="para-quem" className="lp-slide" aria-labelledby="audience-title">
      <div className="lp-wrap lp-wrap--wide">
        <Reveal className="lp-banner">
          <img className="lp-banner__image" src={porDoSol} alt="" loading="lazy" decoding="async" />
          <div className="lp-banner__content">
            <h2 id="audience-title" className="lp-h2 lp-h2--xl">
              Feito para quem compra para revender.
            </h2>
            <p>
              Lojas e revendas de seminovos que compram por troca, leilão ou de particular e querem comprar
              melhor.
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Pricing() {
  return (
    <section id="assinatura" className="lp-slide" aria-labelledby="pricing-title">
      <div className="lp-wrap lp-pricing">
        <Reveal>
          <h2 id="pricing-title" className="lp-h2 lp-pricing__title">
            Dois planos. Todos os estados.
          </h2>
          <p className="lp-lead lp-pricing__lead">Sem limite de cidades ou consultas. Cancele quando quiser.</p>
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
                    <Check size={18} strokeWidth={2} aria-hidden="true" />
                    {benefit}
                  </li>
                ))}
              </ul>
              <Link
                to={`${SIGNUP_PATH}?plano=${id.toLowerCase()}`}
                className="lp-btn lp-btn--go lp-plan__cta"
              >
                Assinar {PLANS[id].name}
                <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCall() {
  return (
    <div id="comecar" className="lp-slide lp-final">
      <section className="lp-wrap lp-final__cta" aria-labelledby="final-title">
        <Reveal>
          <h2 id="final-title" className="lp-h2 lp-h2--xl">
            Pronto para comprar melhor?
          </h2>
          <p className="lp-lead">
            Comece hoje a ver o que sai mais rápido e as oportunidades de compra do seu estado.
          </p>
          <div className="lp-final__actions">
            <Link to={SIGNUP_PATH} className="lp-btn lp-btn--go lp-btn--lg">
              Começar agora
              <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" />
            </Link>
            <Link to="/login" className="lp-final__login">
              Já tenho conta
            </Link>
          </div>
        </Reveal>
      </section>
      <footer className="lp-footer">
        <div className="lp-wrap">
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
    </div>
  );
}

function PitchDots({ active, goTo }: { active: number; goTo: (index: number) => void }) {
  return (
    <nav className="lp-dots" aria-label="Telas da apresentação">
      {SLIDES.map((slide, index) => (
        <button
          key={slide.id}
          type="button"
          className="lp-dots__item"
          aria-label={slide.label}
          aria-current={active === index ? 'true' : undefined}
          title={slide.label}
          onClick={() => goTo(index)}
        />
      ))}
    </nav>
  );
}

export default function LandingPage() {
  const { active, goTo } = usePitchNavigation();

  return (
    <div className="lp">
      <a href="#hoje" className="lp-skip">
        Pular para o conteúdo
      </a>
      <PitchDots active={active} goTo={goTo} />
      <main>
        <Hero />
        <Today />
        <Ranking />
        <Opportunities />
        <HowItWorks />
        <Results />
        <Audience />
        <Pricing />
      </main>
      <FinalCall />
    </div>
  );
}
