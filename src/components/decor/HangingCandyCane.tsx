import { useEffect, useRef, useState } from 'react';
import './candyCane.css';

const TRIGGER_RADIUS = 80;
const DAMPED_DURATION_MS = 2000;

function distanceToRect(px: number, py: number, rect: DOMRect): number {
  const cx = Math.max(rect.left, Math.min(px, rect.right));
  const cy = Math.max(rect.top, Math.min(py, rect.bottom));
  return Math.hypot(px - cx, py - cy);
}

/**
 * Purely decorative hanging candy cane attached to the red bottom separator
 * line of the top navigation bar, automatically centered in the empty space
 * between the last nav item (or brand on mobile) and Sign out.
 */
export function HangingCandyCane() {
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const swingRef = useRef<HTMLDivElement | null>(null);

  const [posLeftPx, setPosLeftPx] = useState<number | null>(null);
  const [caneHeightPx, setCaneHeightPx] = useState<number>(64);
  const [sparkling, setSparkling] = useState(false);

  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  const [pageHidden, setPageHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  const reducedRef = useRef(reducedMotion);
  const hiddenRef = useRef(pageHidden);
  const busyBurstRef = useRef(false);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    hiddenRef.current = pageHidden;
  }, [reducedMotion, pageHidden]);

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

  // Dynamically measure empty gap between last nav tab (or brand on mobile) and Sign out, and avoid overlapping content
  useEffect(() => {
    const anchor = anchorRef.current;
    const headerInner = anchor?.closest('.site-header-inner') as HTMLElement | null;
    const headerEl = anchor?.closest('.site-header') as HTMLElement | null;
    if (!anchor || !headerInner || !headerEl) return;

    const measure = () => {
      const signout = headerInner.querySelector('.btn-signout') as HTMLElement | null;
      const nav = headerInner.querySelector('.desktop-tabs') as HTMLElement | null;
      const brand = headerInner.querySelector('.brand') as HTMLElement | null;

      if (!signout) {
        setPosLeftPx(null);
        return;
      }

      const innerRect = headerInner.getBoundingClientRect();
      const headerRect = headerEl.getBoundingClientRect();
      const signoutRect = signout.getBoundingClientRect();
      const navVisible = nav && nav.getBoundingClientRect().width > 0;
      const leftAnchorEl = navVisible ? nav : brand;
      if (!leftAnchorEl) {
        setPosLeftPx(null);
        return;
      }

      const leftRect = leftAnchorEl.getBoundingClientRect();
      const gapWidth = signoutRect.left - leftRect.right;

      const isCompact = window.innerWidth <= 880;
      const minGap = isCompact ? 38 : 48;
      if (gapWidth < minGap) {
        setPosLeftPx(null);
        return;
      }

      const centerRatio = navVisible ? 0.5 : 0.72;
      const xInViewport = leftRect.right + gapWidth * centerRatio;
      const xLocal = xInViewport - innerRect.left;

      let targetH = isCompact ? 42 : 64;
      const maxWidthByGap = Math.max(24, gapWidth - 14);
      const caneAspect = 160 / 219;
      if (targetH * caneAspect > maxWidthByGap) {
        targetH = Math.floor(maxWidthByGap / caneAspect);
      }
      if (targetH < 36) {
        setPosLeftPx(null);
        return;
      }

      // Check vertical clearance below header's red line against headings, cards, inputs, or buttons on active tab
      const caneWidth = targetH * caneAspect;
      const cordH = isCompact ? 8 : 10;
      const hangTop = headerRect.bottom;
      const hangBox = new DOMRect(
        xInViewport - caneWidth / 2 - 4,
        hangTop,
        caneWidth + 8,
        cordH + targetH + 4
      );

      const blockers = Array.from(
        document.querySelectorAll(
          '.main-content .card, .main-content button, .main-content input, .main-content .page-title, .main-content .page-eyebrow, .main-content .auth-headline'
        )
      );
      for (const el of blockers) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const intersects =
          hangBox.left < r.right &&
          hangBox.right > r.left &&
          hangBox.top < r.bottom &&
          hangBox.bottom > r.top;
        if (intersects) {
          const availableV = Math.floor(r.top - hangTop - cordH - 4);
          if (availableV < 36) {
            setPosLeftPx(null);
            return;
          }
          targetH = Math.min(targetH, availableV);
        }
      }

      setCaneHeightPx(targetH);
      setPosLeftPx(xLocal);
    };

    measure();
    const raf1 = window.requestAnimationFrame(measure);
    const t1 = window.setTimeout(measure, 200);

    const ro = new ResizeObserver(measure);
    ro.observe(headerInner);
    if (document.body) ro.observe(document.body);

    const mo = new MutationObserver(() => {
      window.requestAnimationFrame(measure);
    });
    mo.observe(headerInner, { childList: true, subtree: true });
    const mainEl = document.querySelector('.main-content');
    if (mainEl) mo.observe(mainEl, { childList: true, subtree: true });

    window.addEventListener('resize', measure, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.clearTimeout(t1);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  // Cursor proximity trigger (~80px): bigger +/-18deg damped pendulum settling over 2s + tiny sparkle
  useEffect(() => {
    if (typeof window === 'undefined' || posLeftPx === null) return;
    let lastMove = 0;
    let rafId = 0;

    const triggerDampedSwing = (pushDir: number) => {
      if (busyBurstRef.current || reducedRef.current || hiddenRef.current) return;
      const swingEl = swingRef.current;
      if (!swingEl) return;

      busyBurstRef.current = true;
      setSparkling(true);
      const start = performance.now();

      const step = (now: number) => {
        if (hiddenRef.current || reducedRef.current) {
          swingEl.style.transform = '';
          busyBurstRef.current = false;
          setSparkling(false);
          return;
        }
        const elapsed = now - start;
        if (elapsed >= DAMPED_DURATION_MS) {
          swingEl.style.transform = '';
          busyBurstRef.current = false;
          setSparkling(false);
          return;
        }
        const t = elapsed / DAMPED_DURATION_MS;
        const decay = Math.pow(1 - t, 1.85);
        const envelope = Math.min(1, elapsed / 110) * decay;
        const angle = pushDir * 18 * envelope * Math.cos(t * Math.PI * 5);
        swingEl.style.transform = `rotate(${angle.toFixed(2)}deg)`;
        rafId = window.requestAnimationFrame(step);
      };

      rafId = window.requestAnimationFrame(step);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const now = performance.now();
      if (now - lastMove < 65) return;
      lastMove = now;

      if (busyBurstRef.current || reducedRef.current || hiddenRef.current) return;
      const el = swingRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      if (distanceToRect(e.clientX, e.clientY, rect) <= TRIGGER_RADIUS) {
        const cx = rect.left + rect.width / 2;
        const dir = e.clientX >= cx ? -1 : 1;
        triggerDampedSwing(dir);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.cancelAnimationFrame(rafId);
      busyBurstRef.current = false;
    };
  }, [posLeftPx]);

  if (posLeftPx === null) {
    return <span className="nav-candy-probe" ref={anchorRef} aria-hidden="true" />;
  }

  const caneWidth = Math.round(caneHeightPx * (160 / 219));
  const cordHeight = caneHeightPx < 50 ? 8 : 10;

  return (
    <div
      ref={anchorRef}
      className="nav-candy-anchor"
      aria-hidden="true"
      data-paused={pageHidden ? 'true' : 'false'}
      style={{ left: `${posLeftPx.toFixed(1)}px` }}
    >
      <div
        ref={swingRef}
        className={`nav-candy-pendulum ${sparkling ? 'is-burst' : ''}`}
      >
        {/* Top gold bead/ring flush on the red separator line + thin cord + knot on the crook */}
        <svg
          className="nav-candy-cord"
          width="14"
          height={cordHeight + 6}
          viewBox={`0 0 14 ${cordHeight + 6}`}
          fill="none"
        >
          <defs>
            <linearGradient id="candy-cord-gold" x1="0" y1="0" x2="14" y2="16" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFF0C2" />
              <stop offset="55%" stopColor="#D9B26B" />
              <stop offset="100%" stopColor="#B88A3E" />
            </linearGradient>
          </defs>
          <circle cx="7" cy="2.5" r="2.2" fill="url(#candy-cord-gold)" stroke="#6B4C18" strokeWidth="0.7" />
          <line x1="7" y1="4.5" x2="7" y2={cordHeight + 2} stroke="url(#candy-cord-gold)" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="7" cy={cordHeight + 2.5} rx="2.3" ry="1.6" fill="url(#candy-cord-gold)" stroke="#6B4C18" strokeWidth="0.7" />
        </svg>

        {/* Candy cane artwork positioned so 38.8% crook apex hangs directly on the gold knot */}
        <div
          className="nav-candy-cane-wrap"
          style={{
            width: `${caneWidth}px`,
            height: `${caneHeightPx}px`,
            marginTop: `${cordHeight}px`,
          }}
        >
          <img
            src="/decor/candy-cane.png"
            alt=""
            draggable={false}
            className="nav-candy-img"
          />

          {/* Fixed mask matching candy-cane silhouette so animated glint beam only crosses glossy surface */}
          <div className="nav-candy-glint-mask">
            <span className="nav-candy-glint-beam" />
          </div>

          {sparkling && !reducedMotion && (
            <svg className="nav-candy-sparkle" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 1L14.2 9.8L23 12L14.2 14.2L12 23L9.8 14.2L1 12L9.8 9.8L12 1Z"
                fill="#FFF8EC"
                stroke="#D9B26B"
                strokeWidth="1"
              />
            </svg>
          )}
        </div>
      </div>
    </div>
  );
}
