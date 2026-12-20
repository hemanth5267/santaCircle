import type { SVGProps } from 'react';

export type GiftVariant = 'crimson' | 'snow' | 'evergreen' | 'gold';

export type GiftBoxProps = SVGProps<SVGSVGElement> & {
  variant?: GiftVariant;
  size?: number;
};

const PALETTES: Record<
  GiftVariant,
  { box: string; shade: string; lid: string; ribbon: string; ribbonShade: string }
> = {
  crimson: {
    box: '#C81E2F',
    shade: '#9B1422',
    lid: '#DF293B',
    ribbon: '#FFFFFF',
    ribbonShade: '#E6E9EE',
  },
  snow: {
    box: '#FFFFFF',
    shade: '#E6E9EE',
    lid: '#FFFFFF',
    ribbon: '#C81E2F',
    ribbonShade: '#9B1422',
  },
  evergreen: {
    box: '#1E5240',
    shade: '#13372B',
    lid: '#276952',
    ribbon: '#F0D9A0',
    ribbonShade: '#D9B26B',
  },
  gold: {
    box: '#D9B26B',
    shade: '#B88A3E',
    lid: '#F0D9A0',
    ribbon: '#C81E2F',
    ribbonShade: '#9B1422',
  },
};

export function GiftBox({
  variant = 'crimson',
  size = 56,
  className = '',
  ...props
}: GiftBoxProps) {
  const p = PALETTES[variant];
  const height = Math.round(size * 1.05);

  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 100 105"
      fill="none"
      aria-hidden="true"
      className={`santa-giftbox ${className}`}
      {...props}
    >
      <ellipse cx="50" cy="96" rx="32" ry="5" fill="#000000" fillOpacity="0.32" />
      <rect x="16" y="44" width="68" height="48" rx="8" fill={p.box} />
      <path d="M66 44h10a8 8 0 0 1 8 8v32a8 8 0 0 1-8 8H66V44Z" fill={p.shade} fillOpacity="0.45" />
      <rect x="43" y="44" width="14" height="48" fill={p.ribbon} />
      <rect x="53" y="44" width="4" height="48" fill={p.ribbonShade} fillOpacity="0.45" />
      <rect x="11" y="30" width="78" height="17" rx="5" fill={p.lid} stroke={p.shade} strokeOpacity="0.28" strokeWidth="1" />
      <rect x="42" y="30" width="16" height="17" fill={p.ribbon} />
      <path
        d="M50 30c-7-14-21-15-24-6-2.5 7 6 11 16 11h8Z"
        fill={p.ribbon}
        stroke={p.ribbonShade}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M50 30c7-14 21-15 24-6 2.5 7-6 11-16 11h-8Z"
        fill={p.ribbon}
        stroke={p.ribbonShade}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="50" cy="30" r="5" fill={p.ribbon} stroke={p.ribbonShade} strokeWidth="1.2" />
    </svg>
  );
}
