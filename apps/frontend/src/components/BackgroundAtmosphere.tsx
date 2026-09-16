import { useEffect, useRef, useState } from 'react';

export default function BackgroundAtmosphere() {
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [isReducedMotion, setIsReducedMotion] = useState(false);
  const targetPos = useRef({ x: 0, y: 0 });
  const currentPos = useRef({ x: 0, y: 0 });
  const animFrameId = useRef<number | null>(null);

  useEffect(() => {
    // Check user preference for reduced motion
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setIsReducedMotion(mediaQuery.matches);

    const handleMediaChange = (e: MediaQueryListEvent) => {
      setIsReducedMotion(e.matches);
    };

    mediaQuery.addEventListener('change', handleMediaChange);
    return () => mediaQuery.removeEventListener('change', handleMediaChange);
  }, []);

  useEffect(() => {
    if (isReducedMotion) return;

    const handleMouseMove = (e: MouseEvent) => {
      // Normalize mouse coordinates: -1 (left/top) to +1 (right/bottom)
      const x = (e.clientX / window.innerWidth - 0.5) * 2;
      const y = (e.clientY / window.innerHeight - 0.5) * 2;
      targetPos.current = { x, y };
    };

    // Smooth inertia interpolation (lerp) loop
    const updateMotion = () => {
      const lerpFactor = 0.04;
      currentPos.current.x += (targetPos.current.x - currentPos.current.x) * lerpFactor;
      currentPos.current.y += (targetPos.current.y - currentPos.current.y) * lerpFactor;

      setMousePos({
        x: Number(currentPos.current.x.toFixed(4)),
        y: Number(currentPos.current.y.toFixed(4)),
      });

      animFrameId.current = requestAnimationFrame(updateMotion);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    animFrameId.current = requestAnimationFrame(updateMotion);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      if (animFrameId.current) {
        cancelAnimationFrame(animFrameId.current);
      }
    };
  }, [isReducedMotion]);

  // Subtle parallax transform offsets
  const parallaxLayer1 = isReducedMotion
    ? 'none'
    : `translate3d(${mousePos.x * 24}px, ${mousePos.y * 18}px, 0)`;

  const parallaxLayer2 = isReducedMotion
    ? 'none'
    : `translate3d(${mousePos.x * -18}px, ${mousePos.y * -14}px, 0)`;

  const parallaxLayer3 = isReducedMotion
    ? 'none'
    : `translate3d(${mousePos.x * 12}px, ${mousePos.y * -10}px, 0)`;

  return (
    <div className="bg-atmosphere" aria-hidden="true">
      {/* Dynamic Ambient Luminous Orbs (Aurora Mesh) */}
      <div
        className="bg-atmosphere__orb bg-atmosphere__orb--plum"
        style={{ transform: parallaxLayer1 }}
      />
      <div
        className="bg-atmosphere__orb bg-atmosphere__orb--green"
        style={{ transform: parallaxLayer2 }}
      />
      <div
        className="bg-atmosphere__orb bg-atmosphere__orb--accent"
        style={{ transform: parallaxLayer3 }}
      />

      {/* Subtle Precision Telemetry Grid */}
      <div className="bg-atmosphere__grid" />

      {/* Matte Film Grain Texture Overlay */}
      <div className="bg-atmosphere__noise" />

      {/* Radial Depth Vignette */}
      <div className="bg-atmosphere__vignette" />
    </div>
  );
}
