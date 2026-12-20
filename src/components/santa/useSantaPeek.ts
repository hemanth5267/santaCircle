import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

export type SantaPeekState =
  | 'hidden'
  | 'sneaking-in'
  | 'watching'
  | 'spooked'
  | 'celebrate'
  | 'sneaking-out';

export type UseSantaPeekResult = {
  state: SantaPeekState;
  headTiltDeg: number;
  leanLevel: 0 | 1 | 2 | 3;
  eyebrowsRaised: boolean;
  isBlinking: boolean;
  thoughtVisible: boolean;
  oopsVisible: boolean;
  reducedMotion: boolean;
  paused: boolean;
  notifyFocus: () => void;
  notifyTyping: (length: number, wordCount: number) => void;
  notifyBlur: () => void;
  notifyCelebrate: () => void;
  setSaving: (saving: boolean) => void;
};

const FOCUS_DELAY_MS = 750;
const SNEAK_IN_MS = 1000;
const SNEAK_OUT_MS = 720;
const IDLE_TIMEOUT_MS = 4000;
const SPOOK_COOLDOWN_MS = 3000;
const OOPS_DURATION_MS = 500;
const CELEBRATE_DURATION_MS = 1200;
const THOUGHT_VISIBLE_MS = 2200;
const BLUR_DEBOUNCE_MS = 90;
const POINTER_THROTTLE_MS = 70;
const SPOOK_PROXIMITY_PX = 120;
const POP_INTERVAL_MIN_MS = 20000;
const POP_INTERVAL_MAX_MS = 40000;
const POP_WATCH_HOLD_MS = 2500;

function visibleRectDistance(px: number, py: number, rect: DOMRect): number {
  const left = Math.max(0, rect.left);
  const right = Math.min(window.innerWidth, rect.right);
  const top = Math.max(0, rect.top);
  const bottom = Math.min(window.innerHeight, rect.bottom);

  if (right <= left || bottom <= top) return Number.POSITIVE_INFINITY;

  const dx = Math.max(left - px, 0, px - right);
  const dy = Math.max(top - py, 0, py - bottom);
  return Math.hypot(dx, dy);
}

/**
 * Coordinates the secretly peeking Santa state machine from local input events alone.
 * Reads numeric typing metrics (length, wordCount) only; typed text is never stored.
 */
export function useSantaPeek(santaRef: RefObject<HTMLElement | null>): UseSantaPeekResult {
  const [state, setState] = useState<SantaPeekState>('hidden');
  const [headTiltDeg, setHeadTiltDeg] = useState(-14);
  const [leanLevel, setLeanLevel] = useState<0 | 1 | 2 | 3>(0);
  const [eyebrowsRaised, setEyebrowsRaised] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);
  const [thoughtVisible, setThoughtVisible] = useState(false);
  const [oopsVisible, setOopsVisible] = useState(false);
  const [paused, setPaused] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false,
  );
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  const stateRef = useRef<SantaPeekState>('hidden');
  const isFocusedRef = useRef(false);
  const isSavingRef = useRef(false);
  const hasTypedRef = useRef(false);
  const recentTypingRef = useRef(false);
  const inputLengthRef = useRef(0);
  const lastWordMilestoneRef = useRef(0);
  const lastThoughtAtRef = useRef(0);

  const delayInTimerRef = useRef<number | null>(null);
  const slideInTimerRef = useRef<number | null>(null);
  const idleOutTimerRef = useRef<number | null>(null);
  const slideOutTimerRef = useRef<number | null>(null);
  const spookTimerRef = useRef<number | null>(null);
  const oopsTimerRef = useRef<number | null>(null);
  const celebrateTimerRef = useRef<number | null>(null);
  const thoughtHideTimerRef = useRef<number | null>(null);
  const blurDebounceRef = useRef<number | null>(null);
  const eyebrowTimerRef = useRef<number | null>(null);
  const popHoldTimerRef = useRef<number | null>(null);
  const popScheduleTimerRef = useRef<number | null>(null);

  const setPeekState = useCallback((next: SantaPeekState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const clearTimer = (ref: { current: number | null }) => {
    if (ref.current !== null) {
      window.clearTimeout(ref.current);
      ref.current = null;
    }
  };

  const clearMotionTimers = useCallback(() => {
    clearTimer(delayInTimerRef);
    clearTimer(slideInTimerRef);
    clearTimer(idleOutTimerRef);
    clearTimer(slideOutTimerRef);
    clearTimer(celebrateTimerRef);
    clearTimer(blurDebounceRef);
    clearTimer(popHoldTimerRef);
  }, []);

  // Page Visibility API: pause animations when tab or window is hidden
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => setPaused(document.hidden);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Reduced-motion listener
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      setReducedMotion(mq.matches);
      if (mq.matches) {
        clearMotionTimers();
        clearTimer(spookTimerRef);
        clearTimer(oopsTimerRef);
        clearTimer(popScheduleTimerRef);
        setOopsVisible(false);
        setThoughtVisible(false);
        setIsBlinking(false);
        setPeekState(isFocusedRef.current ? 'watching' : 'hidden');
      }
    };
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [clearMotionTimers, setPeekState]);

  const startSneakOut = useCallback(() => {
    if (reducedMotion) {
      clearMotionTimers();
      setThoughtVisible(false);
      setEyebrowsRaised(false);
      setPeekState('hidden');
      return;
    }

    const curr = stateRef.current;
    if (curr === 'hidden' || curr === 'spooked' || curr === 'sneaking-out') return;

    clearMotionTimers();
    setThoughtVisible(false);
    setEyebrowsRaised(false);
    setPeekState('sneaking-out');
    slideOutTimerRef.current = window.setTimeout(() => {
      slideOutTimerRef.current = null;
      setPeekState('hidden');
      setLeanLevel(0);
      setHeadTiltDeg(-14);
    }, SNEAK_OUT_MS);
  }, [clearMotionTimers, reducedMotion, setPeekState]);

  const scheduleIdleExit = useCallback(() => {
    if (reducedMotion) return;
    clearTimer(idleOutTimerRef);
    idleOutTimerRef.current = window.setTimeout(() => {
      idleOutTimerRef.current = null;
      recentTypingRef.current = false;
      startSneakOut();
    }, IDLE_TIMEOUT_MS);
  }, [reducedMotion, startSneakOut]);

  const beginSneakIn = useCallback(
    (isAmbientPopIn = false) => {
      if (reducedMotion) {
        setPeekState(isFocusedRef.current ? 'watching' : 'hidden');
        return;
      }
      clearTimer(slideInTimerRef);
      clearTimer(slideOutTimerRef);
      clearTimer(popHoldTimerRef);
      clearTimer(popScheduleTimerRef);

      setPeekState('sneaking-in');
      slideInTimerRef.current = window.setTimeout(() => {
        slideInTimerRef.current = null;
        if (stateRef.current !== 'sneaking-in') return;
        setPeekState('watching');

        if (isAmbientPopIn && !isFocusedRef.current) {
          popHoldTimerRef.current = window.setTimeout(() => {
            popHoldTimerRef.current = null;
            if (!isFocusedRef.current && stateRef.current === 'watching') {
              startSneakOut();
            }
          }, POP_WATCH_HOLD_MS);
        } else {
          scheduleIdleExit();
        }
      }, SNEAK_IN_MS);
    },
    [reducedMotion, scheduleIdleExit, setPeekState, startSneakOut],
  );

  const queueSneakInAfterDelay = useCallback(() => {
    if (reducedMotion) {
      setPeekState('watching');
      return;
    }
    if (stateRef.current === 'spooked') return;
    clearTimer(popHoldTimerRef);
    clearTimer(popScheduleTimerRef);

    if (stateRef.current === 'sneaking-in' || stateRef.current === 'watching') {
      scheduleIdleExit();
      return;
    }
    if (delayInTimerRef.current !== null) return;

    delayInTimerRef.current = window.setTimeout(() => {
      delayInTimerRef.current = null;
      if (!isFocusedRef.current) return;
      if (stateRef.current === 'spooked' || stateRef.current === 'celebrate') return;
      beginSneakIn(false);
    }, FOCUS_DELAY_MS);
  }, [beginSneakIn, reducedMotion, scheduleIdleExit, setPeekState]);

  const triggerSpook = useCallback(() => {
    if (reducedMotion) return;
    const curr = stateRef.current;
    if (curr !== 'sneaking-in' && curr !== 'watching' && curr !== 'celebrate') return;

    clearMotionTimers();
    clearTimer(spookTimerRef);
    clearTimer(oopsTimerRef);
    clearTimer(thoughtHideTimerRef);

    setThoughtVisible(false);
    setEyebrowsRaised(false);
    setOopsVisible(true);
    setPeekState('spooked');

    oopsTimerRef.current = window.setTimeout(() => {
      oopsTimerRef.current = null;
      setOopsVisible(false);
    }, OOPS_DURATION_MS);

    spookTimerRef.current = window.setTimeout(() => {
      spookTimerRef.current = null;
      setLeanLevel(0);
      setHeadTiltDeg(-14);
      if (isFocusedRef.current && (recentTypingRef.current || inputLengthRef.current > 0)) {
        beginSneakIn(false);
      } else {
        setPeekState('hidden');
      }
    }, SPOOK_COOLDOWN_MS);
  }, [beginSneakIn, clearMotionTimers, reducedMotion, setPeekState]);

  const showThoughtMomentarily = useCallback(() => {
    const now = Date.now();
    if (now - lastThoughtAtRef.current < 3400) return;
    lastThoughtAtRef.current = now;
    clearTimer(thoughtHideTimerRef);
    setThoughtVisible(true);
    thoughtHideTimerRef.current = window.setTimeout(() => {
      thoughtHideTimerRef.current = null;
      setThoughtVisible(false);
    }, THOUGHT_VISIBLE_MS);
  }, []);

  const notifyFocus = useCallback(() => {
    clearTimer(blurDebounceRef);
    clearTimer(popHoldTimerRef);
    clearTimer(popScheduleTimerRef);
    isFocusedRef.current = true;
    hasTypedRef.current = false;

    if (reducedMotion) {
      setPeekState('watching');
      return;
    }

    if (stateRef.current === 'sneaking-out') {
      clearTimer(slideOutTimerRef);
      beginSneakIn(false);
      return;
    }

    if (stateRef.current === 'hidden') {
      queueSneakInAfterDelay();
    } else if (stateRef.current === 'watching') {
      scheduleIdleExit();
    }
  }, [beginSneakIn, queueSneakInAfterDelay, reducedMotion, scheduleIdleExit, setPeekState]);

  const notifyTyping = useCallback(
    (length: number, wordCount: number) => {
      clearTimer(blurDebounceRef);
      clearTimer(popHoldTimerRef);
      clearTimer(popScheduleTimerRef);
      isFocusedRef.current = true;
      inputLengthRef.current = length;

      if (length > 0) {
        hasTypedRef.current = true;
        recentTypingRef.current = true;
      }

      if (reducedMotion) {
        setPeekState('watching');
        return;
      }

      // Tilt Santa a few extra degrees toward the wish input as typing progresses
      const wave = Math.sin(length * 0.4);
      const nextLean = Math.min(3, Math.floor(wordCount / 2)) as 0 | 1 | 2 | 3;
      setLeanLevel(nextLean);
      setHeadTiltDeg(Number((-14 - nextLean * 1.6 + wave * 1.5).toFixed(2)));

      if (wordCount > lastWordMilestoneRef.current && wordCount > 0) {
        lastWordMilestoneRef.current = wordCount;
        setEyebrowsRaised(true);
        clearTimer(eyebrowTimerRef);
        eyebrowTimerRef.current = window.setTimeout(() => {
          eyebrowTimerRef.current = null;
          setEyebrowsRaised(false);
        }, 900);

        if (wordCount % 3 === 2 && stateRef.current === 'watching') {
          showThoughtMomentarily();
        }
      } else if (wordCount < lastWordMilestoneRef.current) {
        lastWordMilestoneRef.current = wordCount;
      }

      if (length === 0 && hasTypedRef.current) {
        hasTypedRef.current = false;
        recentTypingRef.current = false;
        if (stateRef.current === 'watching' || stateRef.current === 'sneaking-in') {
          startSneakOut();
        } else {
          clearTimer(delayInTimerRef);
        }
        return;
      }

      if (stateRef.current === 'spooked') return;

      if (stateRef.current === 'sneaking-out') {
        clearTimer(slideOutTimerRef);
        beginSneakIn(false);
      } else if (stateRef.current === 'hidden') {
        queueSneakInAfterDelay();
      } else {
        scheduleIdleExit();
      }
    },
    [beginSneakIn, queueSneakInAfterDelay, reducedMotion, scheduleIdleExit, setPeekState, showThoughtMomentarily, startSneakOut],
  );

  const notifyBlur = useCallback(() => {
    clearTimer(blurDebounceRef);
    blurDebounceRef.current = window.setTimeout(() => {
      blurDebounceRef.current = null;
      isFocusedRef.current = false;

      if (isSavingRef.current) return;

      if (reducedMotion) {
        setPeekState('hidden');
        return;
      }

      clearTimer(delayInTimerRef);
      if (stateRef.current === 'sneaking-in' || stateRef.current === 'watching') {
        startSneakOut();
      }
    }, BLUR_DEBOUNCE_MS);
  }, [reducedMotion, setPeekState, startSneakOut]);

  const setSaving = useCallback((saving: boolean) => {
    isSavingRef.current = saving;
  }, []);

  const notifyCelebrate = useCallback(() => {
    isSavingRef.current = false;
    hasTypedRef.current = false;
    recentTypingRef.current = false;
    inputLengthRef.current = 0;
    lastWordMilestoneRef.current = 0;

    if (reducedMotion) {
      setPeekState(isFocusedRef.current ? 'watching' : 'hidden');
      return;
    }

    clearMotionTimers();
    clearTimer(spookTimerRef);
    clearTimer(oopsTimerRef);
    clearTimer(thoughtHideTimerRef);
    setOopsVisible(false);
    setThoughtVisible(false);
    setEyebrowsRaised(true);
    setPeekState('celebrate');

    celebrateTimerRef.current = window.setTimeout(() => {
      celebrateTimerRef.current = null;
      setEyebrowsRaised(false);
      setPeekState('sneaking-out');
      slideOutTimerRef.current = window.setTimeout(() => {
        slideOutTimerRef.current = null;
        setPeekState('hidden');
        setLeanLevel(0);
        setHeadTiltDeg(-14);
      }, SNEAK_OUT_MS);
    }, CELEBRATE_DURATION_MS);
  }, [clearMotionTimers, reducedMotion, setPeekState]);

  // Randomized blinking every 2–5s (with ~28% chance of double blink)
  useEffect(() => {
    const isVisible = state === 'sneaking-in' || state === 'watching' || state === 'celebrate';
    if (reducedMotion || paused || !isVisible) return;

    let cancelled = false;
    const timers: number[] = [];

    const scheduleBlink = () => {
      const waitMs = 2000 + Math.round(Math.random() * 3000);
      const t1 = window.setTimeout(() => {
        if (cancelled) return;
        setIsBlinking(true);
        const t2 = window.setTimeout(() => {
          if (cancelled) return;
          setIsBlinking(false);
          if (Math.random() < 0.28) {
            const t3 = window.setTimeout(() => {
              if (cancelled) return;
              setIsBlinking(true);
              const t4 = window.setTimeout(() => {
                if (!cancelled) {
                  setIsBlinking(false);
                  scheduleBlink();
                }
              }, 120);
              timers.push(t4);
            }, 140);
            timers.push(t3);
          } else {
            scheduleBlink();
          }
        }, 135);
        timers.push(t2);
      }, waitMs);
      timers.push(t1);
    };

    scheduleBlink();
    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [paused, reducedMotion, state]);

  // Periodic "hmm" thought bubble while watching
  useEffect(() => {
    if (reducedMotion || paused || state !== 'watching') return;
    const id = window.setInterval(() => {
      if (stateRef.current === 'watching') {
        showThoughtMomentarily();
      }
    }, 4600);
    return () => window.clearInterval(id);
  }, [paused, reducedMotion, showThoughtMomentarily, state]);

  // Subtle ambient pop-ins (2-3s every 20-40s while tab is visible and no input is focused)
  useEffect(() => {
    if (reducedMotion || paused || state !== 'hidden' || isFocusedRef.current) {
      clearTimer(popScheduleTimerRef);
      return;
    }

    const delayMs =
      POP_INTERVAL_MIN_MS + Math.round(Math.random() * (POP_INTERVAL_MAX_MS - POP_INTERVAL_MIN_MS));
    popScheduleTimerRef.current = window.setTimeout(() => {
      popScheduleTimerRef.current = null;
      if (!isFocusedRef.current && stateRef.current === 'hidden' && !document.hidden) {
        beginSneakIn(true);
      }
    }, delayMs);

    return () => clearTimer(popScheduleTimerRef);
  }, [beginSneakIn, paused, reducedMotion, state]);

  // Throttled pointermove (~70ms) and pointerdown tap listener (mounted only with My wishes)
  useEffect(() => {
    if (reducedMotion || paused) return;

    let lastMoveCheck = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveCheck < POINTER_THROTTLE_MS) return;
      lastMoveCheck = now;

      const curr = stateRef.current;
      if (curr !== 'sneaking-in' && curr !== 'watching' && curr !== 'celebrate') return;
      const el = santaRef.current;
      if (!el) return;

      const dist = visibleRectDistance(e.clientX, e.clientY, el.getBoundingClientRect());
      if (dist <= SPOOK_PROXIMITY_PX) {
        triggerSpook();
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      const curr = stateRef.current;
      if (curr !== 'sneaking-in' && curr !== 'watching' && curr !== 'celebrate') return;

      if (e.target instanceof Element && e.target.closest('input, textarea, select, button, a')) {
        return;
      }

      const el = santaRef.current;
      if (!el) return;
      const dist = visibleRectDistance(e.clientX, e.clientY, el.getBoundingClientRect());
      if (dist <= 24) {
        triggerSpook();
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [paused, reducedMotion, santaRef, triggerSpook]);

  useEffect(() => {
    return () => {
      clearMotionTimers();
      clearTimer(spookTimerRef);
      clearTimer(oopsTimerRef);
      clearTimer(thoughtHideTimerRef);
      clearTimer(eyebrowTimerRef);
      clearTimer(popScheduleTimerRef);
    };
  }, [clearMotionTimers]);

  const isVisibleState = state === 'sneaking-in' || state === 'watching' || state === 'celebrate';
  const effectiveBlinking = isBlinking && !reducedMotion && !paused && isVisibleState;

  return {
    state,
    headTiltDeg,
    leanLevel,
    eyebrowsRaised,
    isBlinking: effectiveBlinking,
    thoughtVisible,
    oopsVisible,
    reducedMotion,
    paused,
    notifyFocus,
    notifyTyping,
    notifyBlur,
    notifyCelebrate,
    setSaving,
  };
}
