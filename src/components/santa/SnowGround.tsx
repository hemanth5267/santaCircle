import type { SVGProps } from 'react';

export type SnowGroundProps = SVGProps<SVGSVGElement>;

/**
 * Rolling cream and pale-blue snowy hill backdrop with faint evergreen silhouettes
 * and soft snow mounds, blending seamlessly above the page footer.
 */
export function SnowGround({ className = '', ...props }: SnowGroundProps) {
  return (
    <svg
      className={`snow-ground ${className}`}
      viewBox="0 0 1440 180"
      preserveAspectRatio="xMidYMax slice"
      fill="none"
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id="scenes-hill-far" x1="0" y1="92" x2="0" y2="180" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#DCEBF8" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#B8CEE2" stopOpacity="0.98" />
        </linearGradient>
        <linearGradient id="scenes-hill-near" x1="0" y1="112" x2="0" y2="180" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF8EC" />
          <stop offset="44%" stopColor="#EBF3FB" />
          <stop offset="80%" stopColor="#C7DBEE" />
          <stop offset="100%" stopColor="#94B5D2" stopOpacity="0.25" />
        </linearGradient>
      </defs>

      {/* Faint evergreen pine silhouettes */}
      <g className="snow-ground-trees" opacity="0.82">
        <g transform="translate(88 60)">
          <path d="M22 0L6 34h11L3 58h38L27 34h11L22 0Z" fill="#12392D" />
          <path d="M22 0l-6 12c4 2 8 2 12 0L22 0Z" fill="#E8F2FC" fillOpacity="0.38" />
        </g>
        <g transform="translate(132 74)">
          <path d="M16 0L4 25h8L2 44h28L20 25h8L16 0Z" fill="#0E2B22" />
        </g>
        <g transform="translate(410 68)">
          <path d="M18 0L5 28h9L2 48h32L22 28h9L18 0Z" fill="#12392D" />
          <path d="M18 0l-5 10c3 1.8 7 1.8 10 0L18 0Z" fill="#E8F2FC" fillOpacity="0.34" />
        </g>
        <g transform="translate(865 62)">
          <path d="M20 0L6 32h10L3 54h34L24 32h10L20 0Z" fill="#0E2B22" />
          <path d="M20 0l-6 11c4 1.8 8 1.8 12 0L20 0Z" fill="#E8F2FC" fillOpacity="0.36" />
        </g>
        <g transform="translate(1210 58)">
          <path d="M24 0L7 36h12L4 62h40L29 36h12L24 0Z" fill="#12392D" />
          <path d="M24 0l-7 13c5 2 9 2 14 0L24 0Z" fill="#E8F2FC" fillOpacity="0.38" />
        </g>
        <g transform="translate(1265 76)">
          <path d="M15 0L4 24h8L2 42h26L18 24h8L15 0Z" fill="#0E2B22" />
        </g>
      </g>

      {/* Pale blue far hill line */}
      <path
        d="M0 120C180 100 360 128 560 112C760 96 940 126 1140 110C1280 99 1370 112 1440 118V180H0V120Z"
        fill="url(#scenes-hill-far)"
      />

      {/* Warm cream foreground snow bank */}
      <path
        d="M0 128C210 118 430 130 680 124C930 118 1180 129 1440 123V180H0V128Z"
        fill="url(#scenes-hill-near)"
      />

      <path
        d="M0 128C210 118 430 130 680 124C930 118 1180 129 1440 123"
        stroke="#FFFFFF"
        strokeOpacity="0.72"
        strokeWidth="2"
      />

      {/* Small snow mounds */}
      <g className="snow-mounds">
        <ellipse cx="220" cy="150" rx="46" ry="8" fill="#E6F1FA" />
        <ellipse cx="216" cy="149" rx="34" ry="5" fill="#FFF8EC" />
        <ellipse cx="640" cy="156" rx="54" ry="9" fill="#DCEAF7" />
        <ellipse cx="635" cy="155" rx="38" ry="5.5" fill="#FFF8EC" />
        <ellipse cx="1090" cy="152" rx="48" ry="8" fill="#E6F1FA" />
        <ellipse cx="1085" cy="151" rx="35" ry="5" fill="#FFF8EC" />
      </g>
    </svg>
  );
}
