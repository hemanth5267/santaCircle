import { useEffect, useRef, useState } from 'react';

export type StarSparkleTone = 'gold' | 'cranberry' | 'cream';

export type StarSparkle = {
  id: number;
  x: number;
  y: number;
  dx: number;
  tone: StarSparkleTone;
};

export type UseStarCursorResult = {
  trailActive: boolean;
  visible: boolean;
  x: number;
  y: number;
  isHover: boolean;
  isBusy: boolean;
  sparkles: StarSparkle[];
};

const TRAIL_THROTTLE_MS = 45;
const SPARKLE_LIFETIME_MS = 520;
const MAX_SPARKLES = 12;
const TONES: StarSparkleTone[] = ['gold', 'cream', 'cranberry'];

const INTERACTIVE_SELECTOR =
  'a, button, summary, select, [role="button"], .btn, .btn-icon, .tab-btn, .mobile-tab, .player-exclude-btn, .toast-dismiss, .confirm-link, .wish-link, .amplify-button, .amplify-tabs__item';

const TEXT_INPUT_SELECTOR =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="range"]), textarea, [contenteditable="true"], .amplify-input';

/**
 * Coordinates the global Christmas star cursor press state and a lightweight
 * sparkle trail on fine-pointer desktop devices (disabled under reduced motion
 * and when the browser tab is hidden).
 */
export function useStarCursor(): UseStarCursorResult {
  const [hasFinePointer, setHasFinePointer] = useState(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches,
  );
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [paused, setPaused] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false,
  );

  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState({ x: -100, y: -100 });
  const [isHover, setIsHover] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [sparkles, setSparkles] = useState<StarSparkle[]>([]);

  const nextIdRef = useRef(1);
  const lastSpawnAtRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const fineMq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onFineChange = () => setHasFinePointer(fineMq.matches);
    const onMotionChange = () => setReducedMotion(motionMq.matches);
    fineMq.addEventListener('change', onFineChange);
    motionMq.addEventListener('change', onMotionChange);
    return () => {
      fineMq.removeEventListener('change', onFineChange);
      motionMq.removeEventListener('change', onMotionChange);
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setPaused(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Track pressed cursor state globally on fine-pointer devices (even with reduced motion)
  useEffect(() => {
    if (!hasFinePointer || typeof document === 'undefined') return;

    const root = document.documentElement;
    const setPressed = (pressed: boolean) => {
      if (pressed) {
        root.dataset.cursorPressed = 'true';
      } else {
        delete root.dataset.cursorPressed;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
        setPressed(true);
      }
    };
    const onPointerUp = () => setPressed(false);

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    window.addEventListener('blur', onPointerUp);

    return () => {
      delete root.dataset.cursorPressed;
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('blur', onPointerUp);
    };
  }, [hasFinePointer]);

  const trailActive = hasFinePointer && !reducedMotion && !paused;

  useEffect(() => {
    if (!trailActive || typeof document === 'undefined') return;

    const handleMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;

      const target = e.target instanceof Element ? e.target : null;
      const onText = Boolean(target?.closest(TEXT_INPUT_SELECTOR));
      if (onText) {
        setVisible(false);
        return;
      }

      const hoverControl = Boolean(target?.closest(INTERACTIVE_SELECTOR));
      const busyActive =
        document.documentElement.dataset.cursorBusy === 'true' ||
        Boolean(target?.closest('[aria-busy="true"]'));

      setVisible(true);
      setCoords({ x: e.clientX, y: e.clientY });
      setIsHover(hoverControl);
      setIsBusy(busyActive);

      const now = performance.now();
      if (now - lastSpawnAtRef.current < TRAIL_THROTTLE_MS) return;
      lastSpawnAtRef.current = now;

      const id = nextIdRef.current++;
      const sparkle: StarSparkle = {
        id,
        x: e.clientX,
        y: e.clientY,
        dx: ((id % 5) - 2) * 4,
        tone: hoverControl && id % 2 === 0 ? 'cranberry' : TONES[id % TONES.length],
      };

      setSparkles((prev) => [...prev.slice(-(MAX_SPARKLES - 1)), sparkle]);

      const tid = window.setTimeout(() => {
        timersRef.current = timersRef.current.filter((t) => t !== tid);
        setSparkles((prev) => prev.filter((item) => item.id !== id));
      }, SPARKLE_LIFETIME_MS);
      timersRef.current.push(tid);
    };

    const handleLeave = () => {
      setVisible(false);
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    document.addEventListener('mouseleave', handleLeave);
    window.addEventListener('blur', handleLeave);

    return () => {
      window.removeEventListener('pointermove', handleMove);
      document.removeEventListener('mouseleave', handleLeave);
      window.removeEventListener('blur', handleLeave);
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, [trailActive]);

  return {
    trailActive,
    visible: trailActive && visible,
    x: coords.x,
    y: coords.y,
    isHover,
    isBusy,
    sparkles: trailActive ? sparkles : [],
  };
}
