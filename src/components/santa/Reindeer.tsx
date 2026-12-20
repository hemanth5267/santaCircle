import type { SVGProps } from 'react';

export type ReindeerProps = SVGProps<SVGSVGElement> & {
  hasRedNose?: boolean;
  gallopDelay?: string;
  size?: number;
};

export function Reindeer({
  hasRedNose = false,
  gallopDelay = '0s',
  size = 76,
  className = '',
  style,
  ...props
}: ReindeerProps) {
  const height = Math.round(size * 0.78);
  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 110 86"
      fill="none"
      aria-hidden="true"
      className={`santa-reindeer ${className}`}
      style={{ ['--gallop-delay' as string]: gallopDelay, ...style }}
      {...props}
    >
      {/* Far legs */}
      <g className="reindeer-leg reindeer-leg--back">
        <path d="M28 54 L16 74 L21 76 L34 56 Z" fill="#6E4427" />
        <rect x="15" y="73" width="6" height="4" rx="1.5" fill="#2A1B12" />
      </g>
      <g className="reindeer-leg reindeer-leg--front-far">
        <path d="M66 52 L79 71 L74 74 L61 55 Z" fill="#6E4427" />
        <rect x="74" y="70" width="6" height="4" rx="1.5" fill="#2A1B12" />
      </g>

      {/* Fluffy tail */}
      <path d="M18 44c-5-2-8 2-4 6 3 2 6 0 7-3Z" fill="#FFF8EC" />

      {/* Warm storybook body */}
      <ellipse cx="46" cy="48" rx="26" ry="13" transform="rotate(-7 46 48)" fill="#9A623B" />
      <ellipse cx="48" cy="51" rx="21" ry="8.5" transform="rotate(-7 48 51)" fill="#B87A4E" />

      {/* Neck & chest */}
      <path d="M62 42 L74 22 L84 26 L73 48 Z" fill="#9A623B" />
      <path d="M66 43 L76 26 L81 28 L72 47 Z" fill="#D9B896" opacity="0.55" />

      {/* Festive collar & bell */}
      <path d="M66 36 L77 41" stroke="#C81E2F" strokeWidth="5.5" strokeLinecap="round" />
      <circle cx="77" cy="44" r="3.4" fill="#F0D9A0" stroke="#B88A3E" strokeWidth="1" />

      {/* Head & muzzle */}
      <ellipse cx="83" cy="24" rx="12" ry="8" transform="rotate(-8 83 24)" fill="#9A623B" />
      <ellipse cx="91" cy="26" rx="6" ry="4.6" fill="#C99268" />
      <ellipse cx="73" cy="18" rx="4.5" ry="2.4" transform="rotate(-28 73 18)" fill="#85512E" />
      <circle cx="84" cy="21.5" r="1.7" fill="#141418" />
      <circle cx="84.6" cy="20.9" r="0.6" fill="#FFFFFF" />

      {/* Antlers */}
      <path
        d="M76 17 C73 9 67 6 62 7 M71 11 L69 4 M74 13 L77 6"
        stroke="#E6D2B5"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M80 16 C82 8 88 5 94 6 M85 10 L86 3 M82 12 L79 5"
        stroke="#F6EAD6"
        strokeWidth="2.3"
        strokeLinecap="round"
      />

      {/* Nose (glowing red for lead reindeer) */}
      {hasRedNose ? (
        <g>
          <circle cx="97" cy="25" r="7.5" fill="#FF3B4E" fillOpacity="0.38" />
          <circle cx="96.5" cy="25" r="3.5" fill="#FF3B4E" />
          <circle cx="95.4" cy="23.9" r="1.1" fill="#FFFFFF" fillOpacity="0.85" />
        </g>
      ) : (
        <circle cx="96" cy="25.5" r="2.3" fill="#2A1B12" />
      )}

      {/* Near legs */}
      <g className="reindeer-leg reindeer-leg--back-near">
        <path d="M32 54 L24 76 L29 77 L38 56 Z" fill="#85512E" />
        <rect x="23" y="74" width="6" height="4" rx="1.5" fill="#2A1B12" />
      </g>
      <g className="reindeer-leg reindeer-leg--front-near">
        <path d="M68 51 L86 67 L81 71 L64 55 Z" fill="#85512E" />
        <rect x="81" y="67" width="6" height="4" rx="1.5" fill="#2A1B12" />
      </g>
    </svg>
  );
}
