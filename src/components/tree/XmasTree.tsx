import { useEffect, useState } from 'react';
import './xmasTree.css';

type BulbColor = 'red' | 'gold' | 'blue' | 'green';

interface BulbSlot {
  id: number;
  color: BulbColor;
  /** Center X% and Y% inside the shared 440 x 600 tree stage */
  leftPct: number;
  topPct: number;
  rotDeg: number;
  /** Randomized blink cycle duration (0.8 - 2.4s) & phase offset */
  twinkleSec: number;
  delaySec: number;
  /** Bottom-to-top chase delay along the 9.0s wave */
  chaseDelaySec: number;
}

const BULB_SLOTS: readonly BulbSlot[] = [
  { id: 1, color: 'gold', leftPct: 53.2, topPct: 20.5, rotDeg: -14, twinkleSec: 1.35, delaySec: -0.4, chaseDelaySec: 1.02 },
  { id: 2, color: 'red', leftPct: 60.8, topPct: 25.0, rotDeg: 18, twinkleSec: 1.85, delaySec: -1.1, chaseDelaySec: 0.94 },
  { id: 3, color: 'blue', leftPct: 49.0, topPct: 27.8, rotDeg: -12, twinkleSec: 1.05, delaySec: -0.2, chaseDelaySec: 0.89 },
  { id: 4, color: 'green', leftPct: 64.0, topPct: 32.8, rotDeg: 16, twinkleSec: 2.15, delaySec: -1.6, chaseDelaySec: 0.81 },
  { id: 5, color: 'gold', leftPct: 42.5, topPct: 35.8, rotDeg: -18, twinkleSec: 1.55, delaySec: -0.8, chaseDelaySec: 0.75 },
  { id: 6, color: 'red', leftPct: 70.5, topPct: 40.5, rotDeg: 16, twinkleSec: 0.92, delaySec: -0.5, chaseDelaySec: 0.67 },
  { id: 7, color: 'blue', leftPct: 37.8, topPct: 45.2, rotDeg: -16, twinkleSec: 2.28, delaySec: -1.3, chaseDelaySec: 0.59 },
  { id: 8, color: 'gold', leftPct: 71.2, topPct: 49.5, rotDeg: 15, twinkleSec: 1.42, delaySec: -0.9, chaseDelaySec: 0.52 },
  { id: 9, color: 'green', leftPct: 46.8, topPct: 52.8, rotDeg: -10, twinkleSec: 1.78, delaySec: -0.3, chaseDelaySec: 0.46 },
  { id: 10, color: 'red', leftPct: 60.5, topPct: 53.8, rotDeg: 12, twinkleSec: 1.18, delaySec: -1.4, chaseDelaySec: 0.44 },
  { id: 11, color: 'blue', leftPct: 32.4, topPct: 56.5, rotDeg: -22, twinkleSec: 1.96, delaySec: -0.6, chaseDelaySec: 0.39 },
  { id: 12, color: 'gold', leftPct: 75.6, topPct: 57.5, rotDeg: 20, twinkleSec: 0.86, delaySec: -1.7, chaseDelaySec: 0.38 },
  { id: 13, color: 'green', leftPct: 42.5, topPct: 60.8, rotDeg: -14, twinkleSec: 2.08, delaySec: -1.0, chaseDelaySec: 0.32 },
  { id: 14, color: 'red', leftPct: 66.8, topPct: 62.2, rotDeg: 16, twinkleSec: 1.48, delaySec: -0.2, chaseDelaySec: 0.29 },
  { id: 15, color: 'gold', leftPct: 29.0, topPct: 66.6, rotDeg: -16, twinkleSec: 1.72, delaySec: -1.5, chaseDelaySec: 0.21 },
  { id: 16, color: 'blue', leftPct: 79.4, topPct: 67.5, rotDeg: 16, twinkleSec: 1.12, delaySec: -0.7, chaseDelaySec: 0.20 },
  { id: 17, color: 'red', leftPct: 38.2, topPct: 69.2, rotDeg: -12, twinkleSec: 2.34, delaySec: -1.8, chaseDelaySec: 0.16 },
  { id: 18, color: 'green', leftPct: 53.5, topPct: 72.2, rotDeg: 6, twinkleSec: 1.28, delaySec: -0.4, chaseDelaySec: 0.11 },
  { id: 19, color: 'gold', leftPct: 64.5, topPct: 72.8, rotDeg: 14, twinkleSec: 1.92, delaySec: -1.2, chaseDelaySec: 0.10 },
  { id: 20, color: 'blue', leftPct: 74.2, topPct: 76.0, rotDeg: 16, twinkleSec: 1.62, delaySec: -0.8, chaseDelaySec: 0.04 },
];

/**
 * Purely decorative animated Christmas tree fixed in the bottom-right margin
 * of the Players tab only. Uses /public/tree/ sprites stacked on a 440 x 600 grid.
 */
export default function XmasTree() {
  const [pageHidden, setPageHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  return (
    <div
      className="xmas-tree-layer"
      aria-hidden="true"
      data-paused={pageHidden ? 'true' : 'false'}
    >
      <div className="xmas-tree-anchor">
        {/* Soft warm light pool beneath the pot & gifts */}
        <div className="xmas-floor-glow" />

        <div className="xmas-tree-stage">
          {/* Drifting ambient snowflakes past the tree */}
          <div className="xmas-tree-snow">
            <span className="xmas-flake xmas-flake--1" />
            <span className="xmas-flake xmas-flake--2" />
            <span className="xmas-flake xmas-flake--3" />
            <span className="xmas-flake xmas-flake--4" />
            <span className="xmas-flake xmas-flake--5" />
            <span className="xmas-flake xmas-flake--6" />
          </div>

          {/* 1. Tree sprite */}
          <img
            src="/tree/tree.png"
            alt=""
            draggable={false}
            loading="lazy"
            decoding="async"
            className="xmas-layer-img xmas-layer-img--tree"
          />

          {/* 2. Gifts cluster at tree base */}
          <img
            src="/tree/gifts.png"
            alt=""
            draggable={false}
            loading="lazy"
            decoding="async"
            className="xmas-layer-img xmas-layer-img--gifts"
          />

          {/* 3. Star on very top tip + behind halo + sparkle flash */}
          <div className="xmas-star-halo" />
          <div className="xmas-star-wrap">
            <img
              src="/tree/star.png"
              alt=""
              draggable={false}
              loading="lazy"
              decoding="async"
              className="xmas-layer-img xmas-layer-img--star"
            />
            <svg className="xmas-star-sparkle" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 1L14.3 9.7L23 12L14.3 14.3L12 23L9.7 14.3L1 12L9.7 9.7L12 1Z"
                fill="#FFF8EC"
                stroke="#D9B26B"
                strokeWidth="1"
              />
            </svg>
          </div>

          {/* 4. 20 blinking fairy bulbs along branches & garland */}
          <div className="xmas-bulbs-layer">
            {BULB_SLOTS.map((b) => (
              <div
                key={b.id}
                className="xmas-bulb-chase"
                style={{
                  left: `${b.leftPct}%`,
                  top: `${b.topPct}%`,
                  transform: `translate3d(-50%, -50%, 0) rotate(${b.rotDeg}deg)`,
                  animationDelay: `${b.chaseDelaySec}s`,
                }}
              >
                <div
                  className={`xmas-bulb xmas-bulb--${b.color}`}
                  style={{
                    animationDuration: `${b.twinkleSec}s`,
                    animationDelay: `${b.delaySec}s`,
                  }}
                >
                  <img
                    src={`/tree/bulb-${b.color}.png`}
                    alt=""
                    draggable={false}
                    loading="lazy"
                    decoding="async"
                    className="xmas-bulb-img"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
