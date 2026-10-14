interface BrandMarkProps {
  size?: number;
  className?: string;
}

/** Isotipo do GiroRápido: velocímetro minimalista. */
export default function BrandMark({ size = 32, className }: BrandMarkProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      strokeLinecap="round"
      role="img"
      aria-label="GiroRápido"
    >
      <path d="M9.48 45A26 26 0 1 1 54.52 45" stroke="currentColor" strokeOpacity="0.25" strokeWidth="5" />
      <path d="M9.48 45A26 26 0 0 1 48.71 12.08" stroke="var(--accent-bright)" strokeWidth="5" />
      <path d="M32 32 43.57 18.21" stroke="currentColor" strokeWidth="4" />
      <circle cx="32" cy="32" r="4.5" fill="var(--accent-bright)" />
    </svg>
  );
}
