import type { CSSProperties } from 'react';

export type AtmosphereScene = 'auth' | 'home' | 'game' | 'players' | 'wishes' | 'person';

type FlakeVariant = 0 | 1 | 2;

type FlakeSpec = {
  x: string;
  size: string;
  dur: string;
  delay: string;
  opacity: number;
  drift: string;
  spin: string;
  variant: FlakeVariant;
};

// Deterministic 46-flake crystalline field: mix of large detailed snow stars,
// medium snow stars, and small crisp snow particles, animated purely via CSS.
const FLAKES: FlakeSpec[] = Array.from({ length: 46 }, (_, i) => {
  const x = ((i * 37 + 11) % 96) + 2;
  // ~20% large hero snow stars (18-28px), ~35% medium (10-16px), ~45% small particles (5-9px)
  const tier = i % 10;
  const size =
    tier === 0 || tier === 5
      ? 18 + ((i * 7) % 11)
      : tier <= 4
        ? 10 + ((i * 5) % 7)
        : 5 + ((i * 3) % 5);
  const dur = size >= 18 ? 14 + (i % 7) : size >= 10 ? 11 + (i % 8) : 9 + (i % 7);
  const delay = -((i * 1.37) % 18).toFixed(2);
  const opacity = Number(
    (size >= 18 ? 0.55 + (i % 3) * 0.12 : size >= 10 ? 0.42 + (i % 4) * 0.08 : 0.28 + (i % 4) * 0.1).toFixed(2),
  );
  const driftDir = i % 2 === 0 ? 1 : -1;
  const drift = driftDir * (14 + ((i * 9) % 24));
  const spin = `${driftDir * (120 + ((i * 45) % 180))}deg`;
  return {
    x: `${x}%`,
    size: `${size}px`,
    dur: `${dur}s`,
    delay: `${delay}s`,
    opacity,
    drift: `${drift}px`,
    spin,
    variant: (i % 3) as FlakeVariant,
  };
});

function SnowStarSvg({ variant }: { variant: FlakeVariant }) {
  if (variant === 0) {
    // Classic 6-arm dendritic snow star
    return (
      <svg viewBox="0 0 32 32" fill="none" className="snowflake-svg">
        <g stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 2v28M3.9 9l24.2 14M28.1 9L3.9 23" />
          <path d="M12.5 5.5L16 8.5l3.5-3M12.5 26.5L16 23.5l3.5 3" />
          <path d="M5.4 13.3l4.2-1.1-1.1-4.2M26.6 18.7l-4.2 1.1 1.1 4.2" />
          <path d="M23.5 8l-1.1 4.2 4.2 1.1M8.5 24l1.1-4.2-4.2-1.1" />
        </g>
        <circle cx="16" cy="16" r="2.2" fill="#FFFFFF" />
      </svg>
    );
  }

  if (variant === 1) {
    // Sharp crystalline 6-point star with inner hexagon
    return (
      <svg viewBox="0 0 32 32" fill="none" className="snowflake-svg">
        <g stroke="#FFFFFF" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 2.5v27M4.3 9.25l23.4 13.5M27.7 9.25L4.3 22.75" />
          <polygon points="16,10.5 20.8,13.25 20.8,18.75 16,21.5 11.2,18.75 11.2,13.25" fill="#FFFFFF" fillOpacity="0.22" />
          <path d="M13.5 6.2L16 8.4l2.5-2.2M13.5 25.8L16 23.6l2.5 2.2" />
          <path d="M6.8 13.1l3.1-.8-.8-3.1M25.2 18.9l-3.1.8.8 3.1" />
          <path d="M22.9 9.2l-.8 3.1 3.1.8M9.1 22.8l.8-3.1-3.1-.8" />
        </g>
      </svg>
    );
  }

  // Delicate 6-point star burst crystal
  return (
    <svg viewBox="0 0 32 32" fill="none" className="snowflake-svg">
      <path
        d="M16 2l2.1 9.6 8.3-4.8-4.8 8.3L30 16l-8.4 1.9 4.8 8.3-8.3-4.8L16 30l-2.1-8.6-8.3 4.8 4.8-8.3L2 16l8.4-1.9-4.8-8.3 8.3 4.8L16 2Z"
        fill="#FFFFFF"
        fillOpacity="0.88"
      />
      <circle cx="16" cy="16" r="2.3" fill="#FFFFFF" />
    </svg>
  );
}

export function Atmosphere({ scene = 'home' }: { scene?: AtmosphereScene }) {
  return (
    <div className="atmosphere" aria-hidden="true">
      <div className="atmosphere-glow" />
      <img
        key={scene}
        src={`/backgrounds/${scene}.jpg`}
        alt=""
        decoding="async"
        className={`atmosphere-photo atmosphere-photo--${scene}`}
      />
      <div className="atmosphere-scrim" />
      <div className="atmosphere-grain" />

      <div className="snow-layer">
        {FLAKES.map((f, idx) => (
          <span
            key={idx}
            className="snowflake"
            style={
              {
                '--x': f.x,
                '--size': f.size,
                '--dur': f.dur,
                '--delay': f.delay,
                '--opacity': f.opacity,
                '--drift': f.drift,
                '--spin': f.spin,
              } as CSSProperties
            }
          >
            <SnowStarSvg variant={f.variant} />
          </span>
        ))}
      </div>
    </div>
  );
}
