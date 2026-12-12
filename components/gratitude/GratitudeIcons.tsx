/*
 * أيقونات جوائز الامتنان. البادجات بصور التصميم النهائي (public/images/gratitude).
 */

export const BADGE_IMAGES: { gold: string | null; bronze: string | null } = {
  gold: "/images/gratitude/badge-gold.webp",
  bronze: "/images/gratitude/badge-bronze.webp",
};

const PALETTE = {
  gold: { a: "#FFF1B8", b: "#F2C24E", c: "#B7801A", ribbon1: "#07152E", ribbon2: "#1E3A6B" },
  bronze: { a: "#FBD9B8", b: "#D08A4E", c: "#8C4F1F", ribbon1: "#5A2E12", ribbon2: "#8C4F1F" },
} as const;

export function MedalBadge({ tier, size = 26, title }: { tier: "gold" | "bronze"; size?: number; title?: string }) {
  const img = BADGE_IMAGES[tier];
  if (img) {
    return <img src={img} alt={title ?? ""} width={size} height={size} className="shrink-0 object-contain" draggable={false} />;
  }
  const p = PALETTE[tier];
  const id = `mm-medal-${tier}`;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className="shrink-0" role="img" aria-label={title}>
      <defs>
        <radialGradient id={id} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor={p.a} />
          <stop offset="55%" stopColor={p.b} />
          <stop offset="100%" stopColor={p.c} />
        </radialGradient>
      </defs>
      <path d="M12 2 L20 16 L16 19 L8 4 Z" fill={p.ribbon1} />
      <path d="M28 2 L20 16 L24 19 L32 4 Z" fill={p.ribbon2} />
      <circle cx="20" cy="26" r="12" fill={`url(#${id})`} stroke={p.c} strokeWidth="1.2" />
      <circle cx="20" cy="26" r="8.5" fill="none" stroke={p.a} strokeOpacity="0.8" strokeWidth="1" />
      <path
        d="M20 20.5 l1.7 3.5 3.8.5-2.8 2.7.7 3.8-3.4-1.8-3.4 1.8.7-3.8-2.8-2.7 3.8-.5z"
        fill={p.a}
        stroke={p.c}
        strokeWidth="0.6"
      />
    </svg>
  );
}

export function CertificateIcon({ size = 26, title }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className="shrink-0" role="img" aria-label={title}>
      <rect x="4" y="7" width="32" height="23" rx="2.5" fill="#FFFDF5" stroke="#C99A2E" strokeWidth="1.6" />
      <rect x="7" y="10" width="26" height="17" rx="1.5" fill="none" stroke="#E9C46A" strokeWidth="0.9" />
      <path d="M11 15h18M11 19h12" stroke="#B7801A" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M27 26 l-2 10 3-2 3 2 -2-10z" fill="#07152E" />
      <circle cx="28" cy="25" r="5" fill="#F2C24E" stroke="#B7801A" strokeWidth="1" />
    </svg>
  );
}

/** أيقونة جائزة حسب نصها: شهادة / بادج / غير ذلك (نجمة). */
export function PrizeIcon({ label, tier, size = 26 }: { label: string; tier: "gold" | "bronze"; size?: number }) {
  if (label.includes("شهادة")) return <CertificateIcon size={size} title={label} />;
  if (label.includes("بادج") || label.includes("شارة")) return <MedalBadge tier={label.includes("برونز") ? "bronze" : tier} size={size} title={label} />;
  return <MedalBadge tier={tier} size={size} title={label} />;
}
