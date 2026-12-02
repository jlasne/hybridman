/* Hybridman mark, direction A ("The Bridge"): two pillars for strength,
   joined by a gradient lane for the engine. Works from 16px to billboard. */
export function LogoMark({ size = 28, id = "lm" }: { size?: number; id?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="1">
          <stop offset="0" stopColor="#e0fbac" />
          <stop offset=".45" stopColor="#24c7d6" />
          <stop offset="1" stopColor="#0099ff" />
        </linearGradient>
      </defs>
      <rect x="4" y="3" width="6" height="26" rx="1.5" fill="#fff" />
      <rect x="22" y="3" width="6" height="26" rx="1.5" fill="#fff" />
      <rect x="2" y="13.5" width="28" height="5" rx="2.5" fill={`url(#${id})`} />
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
