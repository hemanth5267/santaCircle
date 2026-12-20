import { useEffect, useState, type AnimationEvent, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import './flyover.css';

type TrailSpec = {
  id: number;
  xPct: number;
  yPct: number;
  sizePx: number;
  delay: string;
  gold: boolean;
};

// Keep sparkle trail light (~8 particles) aligned with the 0.8s start delay
const TRAIL_SPARKLES: readonly TrailSpec[] = [
  { id: 1, xPct: 84, yPct: 48, sizePx: 7, delay: '0.8s', gold: true },
  { id: 2, xPct: 70, yPct: 58, sizePx: 5, delay: '1.05s', gold: false },
  { id: 3, xPct: 58, yPct: 44, sizePx: 8, delay: '1.25s', gold: true },
  { id: 4, xPct: 46, yPct: 62, sizePx: 5, delay: '1.45s', gold: false },
  { id: 5, xPct: 35, yPct: 50, sizePx: 7, delay: '1.65s', gold: true },
  { id: 6, xPct: 24, yPct: 64, sizePx: 4, delay: '1.85s', gold: false },
  { id: 7, xPct: 14, yPct: 52, sizePx: 6, delay: '2.0s', gold: true },
  { id: 8, xPct: 6, yPct: 60, sizePx: 4, delay: '2.2s', gold: false },
];

const ASSETS = ['/santa/sleigh.png', '/santa/reindeer.png', '/santa/gift.png'] as const;

// Plays once per page load; persists across tab navigation, sign-out, and re-renders.
let hasPlayedFlyover = false;

/**
 * Full-viewport fixed Santa sleigh single-pass diagonal flyover (Start page only).
 * Starts ~0.8s after landing, crosses lower-left -> upper-right once (~6.8s) with
 * one falling gift, unmounts itself via onAnimationEnd, and stays hidden afterwards.
 */
export default function SantaFlyover() {
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  const [pageHidden, setPageHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false,
  );
  const [completed, setCompleted] = useState(() => hasPlayedFlyover);
  const [assetsReady, setAssetsReady] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    if (reducedMotion || completed || typeof Image === 'undefined') return;
    let alive = true;
    let settled = 0;
    const markDone = () => {
      settled += 1;
      if (alive && settled >= ASSETS.length) {
        setAssetsReady(true);
      }
    };

    const imgs = ASSETS.map((src) => {
      const img = new Image();
      let done = false;
      const settleOnce = () => {
        if (done) return;
        done = true;
        markDone();
      };
      img.onload = settleOnce;
      img.onerror = settleOnce;
      img.src = src;
      if (img.complete) {
        queueMicrotask(settleOnce);
      }
      return img;
    });

    return () => {
      alive = false;
      for (const img of imgs) {
        img.onload = null;
        img.onerror = null;
      }
    };
  }, [reducedMotion, completed]);

  if (reducedMotion || completed || !assetsReady || typeof document === 'undefined') {
    return null;
  }

  function handlePassStart(e: AnimationEvent<HTMLDivElement>) {
    if (e.target === e.currentTarget && e.animationName === 'flyover-diagonal-pass') {
      hasPlayedFlyover = true;
    }
  }

  function handlePassEnd(e: AnimationEvent<HTMLDivElement>) {
    if (e.target === e.currentTarget && e.animationName === 'flyover-diagonal-pass') {
      hasPlayedFlyover = true;
      setCompleted(true);
    }
  }

  return createPortal(
    <div
      className="flyover-layer"
      aria-hidden="true"
      data-paused={pageHidden ? 'true' : 'false'}
    >
      {/* Single 1-iteration keyframe path: lower-left off-screen -> upper-right off-screen */}
      <div
        className="flyover-flight-container"
        onAnimationStart={handlePassStart}
        onAnimationEnd={handlePassEnd}
      >
        <div className="flyover-team">
          {/* Sparkling gold/snow trail behind the sleigh */}
          <div className="flyover-trail">
            {TRAIL_SPARKLES.map((sp) => (
              <span
                key={sp.id}
                className={`flyover-spark ${sp.gold ? 'flyover-spark--gold' : ''}`}
                style={
                  {
                    '--sx': `${sp.xPct}%`,
                    '--sy': `${sp.yPct}%`,
                    '--ssize': `${sp.sizePx}px`,
                    '--sdelay': sp.delay,
                  } as CSSProperties
                }
              />
            ))}
          </div>

          <div className="flyover-sleigh-wrap">
            <img
              className="flyover-sleigh-img"
              src="/santa/sleigh.png"
              alt=""
              width={480}
              height={369}
              decoding="async"
              draggable={false}
            />
          </div>

          {/* Thin red/gold harness lines joining sleigh curl to reindeer harnesses */}
          <svg
            className="flyover-reins"
            viewBox="0 0 80 60"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M2 37 C24 44, 50 42, 78 30"
              stroke="#B3202F"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M2 37 C24 44, 50 42, 78 30"
              stroke="#F0D9A0"
              strokeWidth="0.9"
              strokeLinecap="round"
              strokeDasharray="4 4"
            />
            <path
              d="M4 34 C26 39, 52 35, 78 24"
              stroke="#8C1622"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>

          <div className="flyover-reindeer-wrap">
            <img
              className="flyover-reindeer-img"
              src="/santa/reindeer.png"
              alt=""
              width={640}
              height={324}
              decoding="async"
              draggable={false}
            />
          </div>
        </div>
      </div>

      {/* Single falling gift during the single pass */}
      <div className="flyover-gift flyover-gift--left">
        <img
          className="flyover-gift-img"
          src="/santa/gift.png"
          alt=""
          width={220}
          height={240}
          decoding="async"
          draggable={false}
        />
      </div>
    </div>,
    document.body,
  );
}
