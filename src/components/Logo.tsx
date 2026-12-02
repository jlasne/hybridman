/* Hybridman logo: Split H (strength stem + 3 running lanes) in the PHYSIQUE palette,
   with the clean wordmark. Chosen by the partners on 2026-12-02. */
export function LogoMark({ size = 30, mono = false }: { size?: number; mono?: boolean }) {
  const lanes = mono ? ["currentColor", "currentColor", "currentColor"] : ["#e0fbac", "#24c7d6", "#0099ff"];
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className="brand__mark">
      <rect x="0" y="0" width="31" height="100" rx="4" fill="currentColor" />
      <rect x="29" y="38" width="36" height="24.5" fill="currentColor" />
      <rect x="62" y="0" width="8.5" height="100" rx="4.25" fill={lanes[0]} />
      <rect x="76.75" y="0" width="8.5" height="100" rx="4.25" fill={lanes[1]} />
      <rect x="91.5" y="0" width="8.5" height="100" rx="4.25" fill={lanes[2]} />
    </svg>
  );
}

export default function Logo({ small = false, tagline = false }: { small?: boolean; tagline?: boolean }) {
  return (
    <span className={`brand ${small ? "brand--sm" : ""} ${tagline ? "brand--tag" : ""}`}>
      <LogoMark size={small ? 26 : 30} />
      <span className="brand__text">
        <span className="brand__word">Hybridman</span>
        {tagline && (
          <>
            <span className="brand__rule" aria-hidden="true" />
            <span className="brand__tag">Muscles &amp; Miles</span>
          </>
        )}
      </span>
    </span>
  );
}
