import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';

export interface SnowmanPartDef {
  id: string;
  src: string;
  zIndex: number;
  puffTopPct: number;
  puffLeftPct: number;
  /** Visual center & normalized bounds inside 440x600 for crisp pivot, clamping & tight hit shape */
  originPct: string;
  boundsFrac: readonly [number, number, number, number]; // [left, top, right, bottom] in 0..1
  clipPath: string;
}

/**
 * Sequential timer-driven build order (1..11) + tight hit geometry for drag-and-spring-back:
 * 1. base, 2. middle, 3. head, 4. eye-left, 5. eye-right,
 * 6. nose, 7. hat, 8. scarf, 9. buttons, 10. arm-left, 11. arm-right
 */
export const SNOWMAN_BUILD_STEPS: readonly SnowmanPartDef[] = [
  {
    id: 'base',
    src: '/snowman/base.png',
    zIndex: 1,
    puffTopPct: 92,
    puffLeftPct: 50,
    originPct: '50% 80.5%',
    boundsFrac: [0.155, 0.628, 0.843, 0.982],
    clipPath: 'ellipse(35.5% 18% at 50% 80.5%)',
  },
  {
    id: 'middle',
    src: '/snowman/middle.png',
    zIndex: 2,
    puffTopPct: 67,
    puffLeftPct: 50,
    originPct: '50% 56.8%',
    boundsFrac: [0.236, 0.425, 0.761, 0.71],
    clipPath: 'ellipse(27% 14.8% at 50% 56.8%)',
  },
  {
    id: 'head',
    src: '/snowman/head.png',
    zIndex: 4,
    puffTopPct: 44,
    puffLeftPct: 50,
    originPct: '50% 34%',
    boundsFrac: [0.302, 0.213, 0.695, 0.467],
    clipPath: 'ellipse(20.2% 13.2% at 50% 34%)',
  },
  {
    id: 'eye-left',
    src: '/snowman/eye-left.png',
    zIndex: 8,
    puffTopPct: 33,
    puffLeftPct: 45,
    originPct: '45.2% 30.5%',
    boundsFrac: [0.427, 0.288, 0.477, 0.323],
    clipPath: 'circle(4.2% at 45.2% 30.5%)',
  },
  {
    id: 'eye-right',
    src: '/snowman/eye-right.png',
    zIndex: 8,
    puffTopPct: 33,
    puffLeftPct: 56,
    originPct: '56.1% 30.5%',
    boundsFrac: [0.536, 0.287, 0.586, 0.323],
    clipPath: 'circle(4.2% at 56.1% 30.5%)',
  },
  {
    id: 'nose',
    src: '/snowman/nose.png',
    zIndex: 9,
    puffTopPct: 37,
    puffLeftPct: 56,
    originPct: '56.2% 34.5%',
    boundsFrac: [0.459, 0.312, 0.666, 0.377],
    clipPath: 'polygon(45% 30.5%, 67.5% 31.5%, 67.5% 36%, 45% 38.5%)',
  },
  {
    id: 'hat',
    src: '/snowman/hat.png',
    zIndex: 7,
    puffTopPct: 24,
    puffLeftPct: 51,
    originPct: '51.2% 16.8%',
    boundsFrac: [0.234, 0.023, 0.791, 0.313],
    clipPath: 'polygon(22.5% 31.5%, 22.5% 15.5%, 32% 13%, 34.5% 2%, 69.5% 2%, 80% 13.5%, 80% 31.5%, 63.5% 25%, 38% 25%)',
  },
  {
    id: 'scarf',
    src: '/snowman/scarf.png',
    zIndex: 6,
    puffTopPct: 49,
    puffLeftPct: 47,
    originPct: '47.8% 58%',
    boundsFrac: [0.255, 0.373, 0.702, 0.823],
    clipPath: 'polygon(24.5% 37%, 40% 42%, 62% 42%, 71% 37%, 71% 52.5%, 47.5% 55.5%, 47.5% 83%, 28.5% 83%, 29.5% 53%, 24.5% 49%)',
  },
  {
    id: 'buttons',
    src: '/snowman/buttons.png',
    zIndex: 5,
    puffTopPct: 86,
    puffLeftPct: 55,
    originPct: '54.5% 72.4%',
    boundsFrac: [0.507, 0.558, 0.582, 0.89],
    clipPath: 'polygon(49.5% 54.5%, 59.5% 54.5%, 59.5% 90%, 49.5% 90%)',
  },
  {
    id: 'arm-left',
    src: '/snowman/arm-left.png',
    zIndex: 3,
    puffTopPct: 56,
    puffLeftPct: 20,
    originPct: '19.5% 51.2%',
    boundsFrac: [0.073, 0.423, 0.316, 0.6],
    clipPath: 'polygon(6% 41%, 32.5% 49%, 32.5% 60.5%, 16% 60.5%, 6% 49%)',
  },
  {
    id: 'arm-right',
    src: '/snowman/arm-right.png',
    zIndex: 3,
    puffTopPct: 55,
    puffLeftPct: 80,
    originPct: '80.4% 51%',
    boundsFrac: [0.682, 0.42, 0.925, 0.6],
    clipPath: 'polygon(67% 49%, 93.5% 41%, 93.5% 49%, 83% 60.5%, 67% 60.5%)',
  },
] as const;

export const TOTAL_SNOWMAN_STEPS = SNOWMAN_BUILD_STEPS.length;

const LAND_CONTACT_MS = 300;
const PART_SETTLE_MS = 450;
const WAIT_AFTER_LAND_MS = 840;
const CELEBRATE_DURATION_MS = 1800;
const SPRING_RETURN_MS = 680; // 600-800ms spring return

type PartStatus = 'home' | 'dragging' | 'returning';

interface PartPhysics {
  status: PartStatus;
  pointerId: number | null;
  x: number;
  y: number;
  grabAnchorPtrX: number;
  grabAnchorPtrY: number;
  grabStartX: number;
  grabStartY: number;
  lastPtrX: number;
  lastPtrTs: number;
  vx: number;
  tiltDeg: number;
  scaleX: number;
  scaleY: number;
  returnElapsedMs: number;
  returnFromX: number;
  returnFromY: number;
  returnFromTilt: number;
  puffFired: boolean;
  dragSeq: number;
}

// Module-level store: builds ONCE per full page load, pauses/resumes on tab switches
const buildStore = {
  builtCount: 0,
  celebrated: false,
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** Smooth spring-back overshoot curve inspired by cubic-bezier(0.34, 1.56, 0.64, 1): factor 1 -> -0.09 -> 0 */
function springReturnFactor(t: number): number {
  const c = clamp(t, 0, 1);
  if (c < 0.72) {
    // Rapid acceleration past 0 to ~ -0.085 overshoot
    const u = c / 0.72;
    const easeOut = 1 - Math.pow(1 - u, 2.5);
    return 1 - 1.085 * easeOut;
  }
  // Settle smoothly from -0.085 back to exact 0
  const v = (c - 0.72) / 0.28;
  const settle = 0.5 - 0.5 * Math.cos(Math.PI * v);
  return -0.085 * (1 - settle);
}

function createInitialPhysicsMap(): Record<string, PartPhysics> {
  const out: Record<string, PartPhysics> = {};
  for (const part of SNOWMAN_BUILD_STEPS) {
    out[part.id] = {
      status: 'home',
      pointerId: null,
      x: 0,
      y: 0,
      grabAnchorPtrX: 0,
      grabAnchorPtrY: 0,
      grabStartX: 0,
      grabStartY: 0,
      lastPtrX: 0,
      lastPtrTs: 0,
      vx: 0,
      tiltDeg: 0,
      scaleX: 1,
      scaleY: 1,
      returnElapsedMs: 0,
      returnFromX: 0,
      returnFromY: 0,
      returnFromTilt: 0,
      puffFired: false,
      dragSeq: 0,
    };
  }
  return out;
}

export function useSnowmanBuilder(
  stageRef: RefObject<HTMLDivElement | null>
) {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [pageHidden, setPageHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  const [visibleCount, setVisibleCount] = useState<number>(() =>
    reducedMotion ? TOTAL_SNOWMAN_STEPS : buildStore.builtCount
  );
  const [activeDropIndex, setActiveDropIndex] = useState<number | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  const [blinking, setBlinking] = useState(false);
  const [landPuffs, setLandPuffs] = useState<Array<{ id: number; topPct: number; leftPct: number }>>([]);

  // Dragging reaction UI state
  const [draggingIds, setDraggingIds] = useState<string[]>([]);
  const [returningIds, setReturningIds] = useState<string[]>([]);
  const [dragBubble, setDragBubble] = useState<'Whee!' | 'Hey!' | null>(null);

  const physicsRef = useRef<Record<string, PartPhysics>>(createInitialPhysicsMap());
  const partSlotMapRef = useRef<Record<string, HTMLDivElement | null>>({});
  const pointerToPartRef = useRef<Map<number, string>>(new Map());
  const dragSeqCounterRef = useRef(1);
  const puffSeqRef = useRef(1);
  const suppressClickUntilRef = useRef(0);
  const bubbleToggleRef = useRef(false);

  const reducedRef = useRef(reducedMotion);
  const pageHiddenRef = useRef(pageHidden);
  const canDragRef = useRef(false);

  const isBuilt = visibleCount >= TOTAL_SNOWMAN_STEPS && activeDropIndex === null;
  const canDrag = isBuilt && !celebrating;

  useEffect(() => {
    reducedRef.current = reducedMotion;
    pageHiddenRef.current = pageHidden;
    canDragRef.current = canDrag;
  }, [reducedMotion, pageHidden, canDrag]);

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

  const spawnLandPuff = useCallback((topPct: number, leftPct: number) => {
    const id = puffSeqRef.current++;
    setLandPuffs((prev) => [...prev.slice(-6), { id, topPct, leftPct }]);
    window.setTimeout(() => {
      setLandPuffs((prev) => prev.filter((p) => p.id !== id));
    }, 520);
  }, []);

  useEffect(() => {
    if (!celebrating) return;
    const t = window.setTimeout(() => setCelebrating(false), CELEBRATE_DURATION_MS);
    return () => window.clearTimeout(t);
  }, [celebrating]);

  // Sequential timer-driven build (one part at a time, paused/resumed across tabs)
  useEffect(() => {
    if (reducedMotion) {
      buildStore.builtCount = TOTAL_SNOWMAN_STEPS;
      buildStore.celebrated = true;
      const id = window.requestAnimationFrame(() => {
        setVisibleCount(TOTAL_SNOWMAN_STEPS);
        setActiveDropIndex(null);
      });
      return () => window.cancelAnimationFrame(id);
    }

    if (pageHidden || buildStore.builtCount >= TOTAL_SNOWMAN_STEPS) {
      return;
    }

    let cancelled = false;
    let stepTimer = 0;
    let landTimer = 0;
    let settleTimer = 0;

    const runNextPart = () => {
      if (cancelled || pageHiddenRef.current) return;
      const nextIndex = buildStore.builtCount;
      if (nextIndex >= TOTAL_SNOWMAN_STEPS) return;

      const part = SNOWMAN_BUILD_STEPS[nextIndex];
      setActiveDropIndex(nextIndex);
      setVisibleCount(nextIndex + 1);

      landTimer = window.setTimeout(() => {
        if (!cancelled) spawnLandPuff(part.puffTopPct, part.puffLeftPct);
      }, LAND_CONTACT_MS);

      settleTimer = window.setTimeout(() => {
        if (cancelled) return;
        buildStore.builtCount = nextIndex + 1;
        setActiveDropIndex(null);

        if (buildStore.builtCount >= TOTAL_SNOWMAN_STEPS && !buildStore.celebrated) {
          buildStore.celebrated = true;
          setCelebrating(true);
        }
      }, PART_SETTLE_MS);

      if (nextIndex + 1 < TOTAL_SNOWMAN_STEPS) {
        stepTimer = window.setTimeout(runNextPart, LAND_CONTACT_MS + WAIT_AFTER_LAND_MS);
      }
    };

    const initialDelay = buildStore.builtCount === 0 ? 60 : 260;
    stepTimer = window.setTimeout(runNextPart, initialDelay);

    return () => {
      cancelled = true;
      window.clearTimeout(stepTimer);
      window.clearTimeout(landTimer);
      window.clearTimeout(settleTimer);
    };
  }, [reducedMotion, pageHidden, spawnLandPuff]);

  // Natural blinking when built and NO parts are currently held
  const anyDragging = draggingIds.length > 0;
  useEffect(() => {
    if (reducedMotion || pageHidden || !canDrag || anyDragging) {
      return;
    }

    let blinkTimer = 0;
    let openTimer = 0;
    let cancelled = false;

    const scheduleNext = () => {
      if (cancelled) return;
      const delay = 2800 + Math.random() * 2600;
      blinkTimer = window.setTimeout(() => {
        if (cancelled || pageHiddenRef.current) return;
        setBlinking(true);
        openTimer = window.setTimeout(() => {
          setBlinking(false);
          scheduleNext();
        }, 150);
      }, delay);
    };

    scheduleNext();
    return () => {
      cancelled = true;
      window.clearTimeout(blinkTimer);
      window.clearTimeout(openTimer);
    };
  }, [reducedMotion, pageHidden, canDrag, anyDragging]);

  // Occasional "Whee!" or "Hey!" bubble while holding any non-eye part
  const holdingNonEye = draggingIds.some((id) => id !== 'eye-left' && id !== 'eye-right');
  useEffect(() => {
    if (!holdingNonEye) {
      const id = window.requestAnimationFrame(() => setDragBubble(null));
      return () => window.cancelAnimationFrame(id);
    }

    bubbleToggleRef.current = !bubbleToggleRef.current;
    const initialMsg = bubbleToggleRef.current ? 'Whee!' : 'Hey!';
    const showInit = window.setTimeout(() => setDragBubble(initialMsg), 120);
    const hideInit = window.setTimeout(() => setDragBubble(null), 1350);

    const cycle = window.setInterval(() => {
      bubbleToggleRef.current = !bubbleToggleRef.current;
      setDragBubble(bubbleToggleRef.current ? 'Whee!' : 'Hey!');
      window.setTimeout(() => setDragBubble(null), 1100);
    }, 2400);

    return () => {
      window.clearTimeout(showInit);
      window.clearTimeout(hideInit);
      window.clearInterval(cycle);
    };
  }, [holdingNonEye]);

  // Sync body text-selection lock & grabbing cursor while any part is dragged
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (anyDragging) {
      document.body.dataset.snowmanDragging = 'true';
    } else {
      delete document.body.dataset.snowmanDragging;
    }
    return () => {
      delete document.body.dataset.snowmanDragging;
    };
  }, [anyDragging]);

  // Capture-phase click suppressor so releasing a dragged part over a page button never clicks that button
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onWindowClick = (e: MouseEvent) => {
      if (performance.now() <= suppressClickUntilRef.current) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('click', onWindowClick, true);
    return () => window.removeEventListener('click', onWindowClick, true);
  }, []);

  const syncListsFromPhysics = useCallback(() => {
    const dragging: string[] = [];
    const returning: string[] = [];
    for (const part of SNOWMAN_BUILD_STEPS) {
      const st = physicsRef.current[part.id];
      if (st.status === 'dragging') dragging.push(part.id);
      else if (st.status === 'returning') returning.push(part.id);
    }
    setDraggingIds(dragging);
    setReturningIds(returning);
  }, []);

  const setPartSlotEl = useCallback((id: string, el: HTMLDivElement | null) => {
    partSlotMapRef.current[id] = el;
  }, []);

  const applyPartStyle = useCallback(
    (part: SnowmanPartDef, st: PartPhysics) => {
      const el = partSlotMapRef.current[part.id];
      if (!el) return;
      if (st.status === 'home') {
        el.style.transform = '';
        el.style.zIndex = String(part.zIndex);
        return;
      }
      el.style.transform = `translate3d(${st.x.toFixed(2)}px, ${st.y.toFixed(2)}px, 0) rotate(${st.tiltDeg.toFixed(2)}deg) scale(${st.scaleX.toFixed(3)}, ${st.scaleY.toFixed(3)})`;
      el.style.zIndex = String(st.status === 'dragging' ? 100 + st.dragSeq : 60 + st.dragSeq);
    },
    []
  );

  // Physics rAF loop: drives drag velocity tilt & smooth independent spring-back returns
  const hasActive = draggingIds.length > 0 || returningIds.length > 0;
  useEffect(() => {
    if (!hasActive) return;

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtMs = Math.min(48, Math.max(0, now - lastTs));
      const dtSec = dtMs / 1000;
      lastTs = now;

      let stillReturning = false;
      let completedAnyReturn = false;

      if (!pageHiddenRef.current) {
        for (const part of SNOWMAN_BUILD_STEPS) {
          const st = physicsRef.current[part.id];
          if (st.status === 'dragging') {
            if (!reducedRef.current) {
              // Smooth velocity-driven tilt up to +/-12deg and 1.05 grab scale
              const targetTilt = clamp(st.vx * 0.015, -12, 12);
              const blend = 1 - Math.exp(-16 * dtSec);
              st.tiltDeg += (targetTilt - st.tiltDeg) * blend;
              st.vx *= Math.exp(-8 * dtSec);
              st.scaleX = 1.05;
              st.scaleY = 1.05;
            } else {
              st.tiltDeg = 0;
              st.scaleX = 1;
              st.scaleY = 1;
            }
            applyPartStyle(part, st);
          } else if (st.status === 'returning') {
            stillReturning = true;
            if (reducedRef.current) {
              st.status = 'home';
              st.x = 0;
              st.y = 0;
              st.tiltDeg = 0;
              st.scaleX = 1;
              st.scaleY = 1;
              applyPartStyle(part, st);
              completedAnyReturn = true;
              continue;
            }

            st.returnElapsedMs += dtMs;
            const p = clamp(st.returnElapsedMs / SPRING_RETURN_MS, 0, 1);
            const f = springReturnFactor(p);

            st.x = st.returnFromX * f;
            st.y = st.returnFromY * f;
            st.tiltDeg = st.returnFromTilt * clamp(1 - p * 1.4, 0, 1);

            // Landing squash-and-stretch + tiny snow puff right as the part hits home (p ~ 0.72)
            if (p >= 0.72 && !st.puffFired) {
              st.puffFired = true;
              spawnLandPuff(part.puffTopPct, part.puffLeftPct);
            }
            if (p >= 0.68 && p <= 0.96) {
              const sq = Math.sin(((p - 0.68) / 0.28) * Math.PI);
              st.scaleX = 1 + 0.09 * sq;
              st.scaleY = 1 - 0.09 * sq;
            } else {
              st.scaleX = 1;
              st.scaleY = 1;
            }

            applyPartStyle(part, st);

            if (p >= 1) {
              st.status = 'home';
              st.x = 0;
              st.y = 0;
              st.tiltDeg = 0;
              st.scaleX = 1;
              st.scaleY = 1;
              applyPartStyle(part, st);
              completedAnyReturn = true;
            }
          }
        }
      }

      if (completedAnyReturn) {
        syncListsFromPhysics();
      }

      if (stillReturning || draggingIds.length > 0) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [hasActive, draggingIds.length, applyPartStyle, spawnLandPuff, syncListsFromPhysics]);

  // Snap all parts cleanly home on unmount (e.g., switching tabs mid-drag)
  useEffect(() => {
    const pointerMap = pointerToPartRef.current;
    const physicsMap = physicsRef.current;
    const slotMap = partSlotMapRef.current;
    return () => {
      delete document.body.dataset.snowmanDragging;
      pointerMap.clear();
      for (const part of SNOWMAN_BUILD_STEPS) {
        const st = physicsMap[part.id];
        st.status = 'home';
        st.pointerId = null;
        st.x = 0;
        st.y = 0;
        st.tiltDeg = 0;
        st.scaleX = 1;
        st.scaleY = 1;
        const el = slotMap[part.id];
        if (el) {
          el.style.transform = '';
          el.style.zIndex = String(part.zIndex);
        }
      }
    };
  }, []);

  // Track active pointer drags globally on window so fast mouse moves or Blink pointer-capture changes never drop move/up events
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleWindowMove = (e: PointerEvent) => {
      const partId = pointerToPartRef.current.get(e.pointerId);
      if (!partId) return;
      const part = SNOWMAN_BUILD_STEPS.find((p) => p.id === partId);
      if (!part) return;
      const st = physicsRef.current[partId];
      if (st.status !== 'dragging') return;

      if (e.cancelable) e.preventDefault();

      const now = performance.now();
      const dtMs = Math.max(4, now - st.lastPtrTs);
      const instVx = ((e.clientX - st.lastPtrX) / dtMs) * 1000;
      st.vx = st.vx * 0.45 + instVx * 0.55;
      st.lastPtrX = e.clientX;
      st.lastPtrTs = now;

      const stage = stageRef.current;
      let nextX = st.grabStartX + (e.clientX - st.grabAnchorPtrX);
      let nextY = st.grabStartY + (e.clientY - st.grabAnchorPtrY);
      if (stage) {
        const r = stage.getBoundingClientRect();
        const [lf, tf, rf, bf] = part.boundsFrac;
        const minX = 6 - (r.left + lf * r.width);
        const maxX = window.innerWidth - 6 - (r.left + rf * r.width);
        const minY = 6 - (r.top + tf * r.height);
        const maxY = window.innerHeight - 6 - (r.top + bf * r.height);
        nextX = clamp(nextX, Math.min(minX, maxX), Math.max(minX, maxX));
        nextY = clamp(nextY, Math.min(minY, maxY), Math.max(minY, maxY));
      }

      st.x = nextX;
      st.y = nextY;
      applyPartStyle(part, st);
    };

    const handleWindowEnd = (e: PointerEvent) => {
      const partId = pointerToPartRef.current.get(e.pointerId);
      if (!partId) return;
      const part = SNOWMAN_BUILD_STEPS.find((p) => p.id === partId);
      if (!part) return;

      suppressClickUntilRef.current = performance.now() + 90;
      pointerToPartRef.current.delete(e.pointerId);

      const st = physicsRef.current[partId];
      st.pointerId = null;

      if (reducedRef.current) {
        st.status = 'home';
        st.x = 0;
        st.y = 0;
        st.tiltDeg = 0;
        st.scaleX = 1;
        st.scaleY = 1;
      } else {
        st.status = 'returning';
        st.returnElapsedMs = 0;
        st.returnFromX = st.x;
        st.returnFromY = st.y;
        st.returnFromTilt = st.tiltDeg;
        st.puffFired = false;
      }

      applyPartStyle(part, st);
      syncListsFromPhysics();
    };

    window.addEventListener('pointermove', handleWindowMove, { passive: false });
    window.addEventListener('pointerup', handleWindowEnd, true);
    window.addEventListener('pointercancel', handleWindowEnd, true);
    return () => {
      window.removeEventListener('pointermove', handleWindowMove);
      window.removeEventListener('pointerup', handleWindowEnd, true);
      window.removeEventListener('pointercancel', handleWindowEnd, true);
    };
  }, [stageRef, applyPartStyle, syncListsFromPhysics]);

  const onPartPointerDown = useCallback(
    (part: SnowmanPartDef, e: ReactPointerEvent<HTMLDivElement>) => {
      if (!canDragRef.current) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      e.preventDefault();
      e.stopPropagation();

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture unsupported
      }

      const st = physicsRef.current[part.id];
      const now = performance.now();

      // Immediate grab (even mid-flight while returning!) picking up smoothly from current (x, y)
      st.status = 'dragging';
      st.pointerId = e.pointerId;
      st.grabAnchorPtrX = e.clientX;
      st.grabAnchorPtrY = e.clientY;
      st.grabStartX = st.x;
      st.grabStartY = st.y;
      st.lastPtrX = e.clientX;
      st.lastPtrTs = now;
      st.vx = 0;
      st.puffFired = false;
      st.dragSeq = dragSeqCounterRef.current++;
      if (!reducedRef.current) {
        st.scaleX = 1.05;
        st.scaleY = 1.05;
      }

      pointerToPartRef.current.set(e.pointerId, part.id);
      applyPartStyle(part, st);
      syncListsFromPhysics();
    },
    [applyPartStyle, syncListsFromPhysics]
  );

  return {
    visibleCount,
    activeDropIndex,
    isBuilt,
    canDrag,
    celebrating,
    blinking,
    landPuffs,
    draggingIds,
    returningIds,
    holdingNonEye,
    dragBubble,
    reducedMotion,
    pageHidden,
    setPartSlotEl,
    onPartPointerDown,
  };
}
