import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  FRAME_ASPECT,
  FrameSequence,
  clamp01,
  coverRect,
  pickSequenceOptions,
} from './frameSequence';

/** Frames descobertos em build: quantidade e nomes vêm da pasta, ordenados pelo nome. */
const FRAME_URLS: string[] = Object.entries(
  import.meta.glob<string>('/assets/car-frames/*.webp', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, url]) => url);

export const POSTER_FRAME = FRAME_URLS[0];
export const FINAL_FRAME = FRAME_URLS[FRAME_URLS.length - 1];

/** Anúncio ilustrativo exibido sobre a cena: dias anunciado acompanham o progresso. */
const EXAMPLE_DAYS = 21;

/** Suavização entre a posição do scroll e o frame exibido (0–1, maior = mais rápido). */
const FOLLOW = 0.22;

function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = () => setReduced(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

interface HeroSequenceProps {
  children: ReactNode;
  labelledBy: string;
}

export default function HeroSequence({ children, labelledBy }: HeroSequenceProps) {
  const reduced = useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const daysRef = useRef<HTMLSpanElement>(null);
  const statusRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (reduced || !section || !stage || !canvas || FRAME_URLS.length === 0) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let raf = 0;
    let active = false;
    let dirty = true;
    let current = -1;
    let drawnIndex = -1;
    let shownDays = -1;
    let sectionTop = 0;
    let scrollRange = 1;
    let dest = { x: 0, y: 0, w: 0, h: 0 };

    const store = new FrameSequence(FRAME_URLS, pickSequenceOptions(), () => {
      dirty = true;
      schedule();
    });
    const lastIndex = store.count - 1;

    // Medidas feitas só em resize, nunca dentro do loop de desenho.
    const measure = () => {
      sectionTop = section.getBoundingClientRect().top + window.scrollY;
      scrollRange = Math.max(1, section.offsetHeight - stage.offsetHeight);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(stage.clientWidth * dpr);
      const height = Math.round(stage.clientHeight * dpr);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        ctx.imageSmoothingQuality = 'high';
        drawnIndex = -1;
      }
      dest = coverRect(FRAME_ASPECT, width, height);
      store.setDecodeSize(dest.w, dest.h);
      dirty = true;
      schedule();
    };

    const tick = () => {
      raf = 0;
      const progress = clamp01((window.scrollY - sectionTop) / scrollRange);
      const target = progress * lastIndex;
      current = current < 0 ? target : current + (target - current) * FOLLOW;
      if (Math.abs(target - current) < 0.05) current = target;

      store.focus(current);
      const next = store.nearest(current);
      if (next && (next.index !== drawnIndex || dirty)) {
        const { image, sx, sy, sw, sh } = next.frame;
        ctx.drawImage(image, sx, sy, sw, sh, dest.x, dest.y, dest.w, dest.h);
        if (drawnIndex === -1) canvas.dataset.ready = 'true';
        drawnIndex = next.index;
        dirty = false;
      }

      const days = Math.round((current / lastIndex) * EXAMPLE_DAYS);
      if (days !== shownDays && daysRef.current && statusRef.current) {
        shownDays = days;
        daysRef.current.textContent = String(days);
        statusRef.current.textContent =
          days >= EXAMPLE_DAYS ? 'Saiu do ar · Alta saída' : 'Anúncio ativo';
      }

      // Continua enquanto o frame exibido ainda não alcançou o scroll.
      if (active && (current !== target || dirty)) schedule();
    };

    function schedule() {
      if (active && !raf) raf = requestAnimationFrame(tick);
    }

    const visibility = new IntersectionObserver(([entry]) => {
      active = entry.isIntersecting;
      if (active) schedule();
      else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });
    visibility.observe(section);

    const resize = new ResizeObserver(measure);
    resize.observe(stage);
    resize.observe(section);

    // O listener só agenda um frame; nenhum trabalho acontece no evento de scroll.
    window.addEventListener('scroll', schedule, { passive: true });

    return () => {
      window.removeEventListener('scroll', schedule);
      visibility.disconnect();
      resize.disconnect();
      if (raf) cancelAnimationFrame(raf);
      store.dispose();
      delete canvas.dataset.ready;
    };
  }, [reduced]);

  return (
    <section
      ref={sectionRef}
      className="hero"
      data-motion={reduced ? 'reduced' : 'full'}
      aria-labelledby={labelledBy}
    >
      <div ref={stageRef} className="hero__stage">
        <div className="hero__poster" aria-hidden="true">
          <img src={POSTER_FRAME} alt="" fetchPriority="high" decoding="async" />
        </div>
        <canvas ref={canvasRef} className="hero__canvas" aria-hidden="true" />
        <div className="hero__scrim" aria-hidden="true" />

        <div className="hero__content">{children}</div>

        {!reduced && (
          <div className="hero__readout" aria-hidden="true">
            <span className="hero__readout-label">Exemplo ilustrativo</span>
            <span className="hero__readout-model">Hatch 1.0 flex, 2021</span>
            <span className="hero__readout-days">
              <span ref={daysRef}>0</span> dias anunciado
            </span>
            <span ref={statusRef} className="hero__readout-status">
              Anúncio ativo
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
