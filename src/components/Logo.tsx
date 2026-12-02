/* Hybridman mark: logo direction 19 (kettlebell), redrawn as clean vector.
   Temporary until the partners pick the final direction. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={(size * 100) / 136} height={size} viewBox="0 0 100 136" fill="none" aria-hidden="true">
      <path d="M4.3 60 V48 A45.7 45.7 0 0 1 95.7 48 V60" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M13.5 66 V48 A36.5 36.5 0 0 1 86.5 48 V66" stroke="currentColor" strokeWidth="9" />
      <path d="M50 40 A50 50 0 0 1 84 126.6 L80 136 H20 L16 126.6 A50 50 0 0 1 50 40 Z" fill="currentColor" />
    </svg>
  );
}

export default function Logo({ small = false }: { small?: boolean }) {
  return (
    <span className={`brand ${small ? "brand--sm" : ""}`}>
      <LogoMark size={small ? 24 : 28} />
      <span className="brand__word">Hybridman</span>
    </span>
  );
}
