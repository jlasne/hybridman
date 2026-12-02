/* Hybridman mark: logo direction 19 (kettlebell), the original artwork cut out.
   Temporary until the partners pick the final direction. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/mark-19-white.png" alt="" aria-hidden="true" width={Math.round((size * 232) / 310)} height={size} className="brand__mark" />
  );
}

export default function Logo({ small = false }: { small?: boolean }) {
  return (
    <span className={`brand ${small ? "brand--sm" : ""}`}>
      <LogoMark size={small ? 26 : 32} />
      <span className="brand__word">Hybridman</span>
    </span>
  );
}
