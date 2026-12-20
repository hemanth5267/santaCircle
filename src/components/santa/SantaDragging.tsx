import { useEffect, useRef, useState } from 'react';
import { SnowGround } from './SnowGround';
import './drag.css';

interface FootPuff {
  id: number;
  x: number;
  kind: 'boot' | 'sack';
}

const STEP_DURATION = 0.6; // 1.2s full pair cycle (left + right step)
const PAIR_DURATION = STEP_DURATION * 2;
const REST_AFTER_STEPS = new Set([12, 26]); // pause to pant & wipe brow twice across strip
const REST_DURATION = 2.2;
const OFF_SCREEN_PAUSE = 3.0;
const MAX_STEP_DEG = 22;
const MAX_STEP_RAD = (MAX_STEP_DEG * Math.PI) / 180;
// Hip-to-sole length on shared 600x400 canvas: front=(403,246), sole=364 -> L=118px
const HIP_TO_SOLE_SRC = 118;
const SRC_CANVAS_W = 600;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function easeInOutSine(t: number) {
  return 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1));
}

/** Smooth heavy-effort progression used identically by planted leg and body X so foot stays locked to snow */
function heavyStepCurve(p: number) {
  const c = clamp(p, 0, 1);
  return 0.68 * c + 0.32 * easeInOutSine(c);
}

/**
 * Purely decorative bottom strip on My person:
 * Stacks layered 600x400 PNGs (leg-back -> sack -> leg-front -> body -> sack-neck + face-strain).
 * Both body and the sack anchor share the exact same body transform, sack-neck lives rigidly inside body,
 * and sack only rotates/stretches around the center mitten GRIP POINT (356px, 203px / 59.33% 50.75%).
 */
export default function SantaDragging() {
  const stripRef = useRef<HTMLDivElement | null>(null);
  const carriageRef = useRef<HTMLDivElement | null>(null);
  const legBackRef = useRef<HTMLImageElement | null>(null);
  const legFrontRef = useRef<HTMLImageElement | null>(null);
  const sackAnchorRef = useRef<HTMLDivElement | null>(null);
  const sackElasticRef = useRef<HTMLDivElement | null>(null);
  const bodyGroupRef = useRef<HTMLDivElement | null>(null);
  const strainRef = useRef<HTMLImageElement | null>(null);
  const sweat1Ref = useRef<SVGSVGElement | null>(null);
  const sweat2Ref = useRef<SVGSVGElement | null>(null);
  const breathRef = useRef<HTMLSpanElement | null>(null);
  const browWipeRef = useRef<HTMLSpanElement | null>(null);
  const trailRef = useRef<SVGSVGElement | null>(null);
  const speedRef = useRef<HTMLDivElement | null>(null);

  const [isPageHidden, setIsPageHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  const [bubbleText, setBubbleText] = useState<'ugh…' | 'heave!' | 'phew' | null>(null);
  const [puffs, setPuffs] = useState<FootPuff[]>([]);

  const pageHiddenRef = useRef(isPageHidden);
  const bubbleRef = useRef(bubbleText);
  const puffIdRef = useRef(1);

  useEffect(() => {
    pageHiddenRef.current = isPageHidden;
  }, [isPageHidden]);

  useEffect(() => {
    bubbleRef.current = bubbleText;
  }, [bubbleText]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => setIsPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      if (carriageRef.current) {
        carriageRef.current.style.transform = 'translate3d(44px, 0px, 0)';
        carriageRef.current.style.opacity = '1';
      }
      if (legBackRef.current) legBackRef.current.style.transform = 'none';
      if (legFrontRef.current) legFrontRef.current.style.transform = 'none';
      if (bodyGroupRef.current) bodyGroupRef.current.style.transform = 'none';
      if (sackAnchorRef.current) sackAnchorRef.current.style.transform = 'none';
      if (sackElasticRef.current) sackElasticRef.current.style.transform = 'none';
      if (strainRef.current) strainRef.current.style.opacity = '0';
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();

    let mode: 'walk' | 'rest' | 'pause_end' = 'walk';
    let stepIndex = 0;
    let stepProgress = 0;
    let stepBaseX = -245;
    let currentX = -245;
    let restTimer = 0;
    let endPauseTimer = 0;
    let elasticEnvelope = 0; // smoothed elastic tension on the sack around the grip point
    let lastPuffStep = -1;

    const spawnFootPuff = (worldX: number, kind: 'boot' | 'sack') => {
      const id = puffIdRef.current++;
      setPuffs((prev) => [...prev.slice(-7), { id, x: worldX, kind }]);
      window.setTimeout(() => {
        setPuffs((prev) => prev.filter((p) => p.id !== id));
      }, 650);
    };

    const setBubbleIfChanged = (next: 'ugh…' | 'heave!' | 'phew' | null) => {
      if (bubbleRef.current !== next) {
        bubbleRef.current = next;
        setBubbleText(next);
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      if (!pageHiddenRef.current && stripRef.current && carriageRef.current) {
        const stripW = stripRef.current.clientWidth || 1200;
        const carriageW = carriageRef.current.clientWidth || 240;
        const scale = carriageW / SRC_CANVAS_W;
        const L = HIP_TO_SOLE_SRC * scale;
        const stridePx = 2 * L * Math.sin(MAX_STEP_RAD);

        let degFront = 0;
        let degBack = 0;
        let liftFront = 0;
        let liftBack = 0;
        let squashFrontX = 1;
        let squashFrontY = 1;
        let squashBackX = 1;
        let squashBackY = 1;

        let bodyBobY = 0;
        let bodyLeanDeg = 7.5;
        let bodyTiltDeg = 0;
        let pantScaleY = 1;

        let targetStretch = 0;
        let sackRotDeg = 0;

        let strainAlpha = 0;
        let sweatAlpha = 0;
        let speedAlpha = 0;
        let breathAlpha = 0;
        let browWipeAlpha = 0;

        if (mode === 'walk') {
          stepProgress += dt / STEP_DURATION;
          while (stepProgress >= 1) {
            stepProgress -= 1;
            stepBaseX += stridePx;
            stepIndex += 1;

            if (REST_AFTER_STEPS.has(stepIndex) && stepBaseX < stripW - carriageW * 0.4) {
              mode = 'rest';
              restTimer = 0;
              break;
            }
            if (stepBaseX > stripW + 24) {
              mode = 'pause_end';
              endPauseTimer = 0;
              break;
            }
          }
        }

        if (mode === 'walk') {
          const p = clamp(stepProgress, 0, 1);
          const u = heavyStepCurve(p);
          const stanceRad = Math.asin((-1 + 2 * u) * Math.sin(MAX_STEP_RAD));
          const stanceDeg = (stanceRad * 180) / Math.PI;
          const swingDeg = MAX_STEP_DEG - 2 * MAX_STEP_DEG * easeInOutSine(p);

          const swingLift = -6 * Math.sin(Math.PI * p);
          const landingSquash = p > 0.85 ? Math.sin(((p - 0.85) / 0.15) * Math.PI) : 0;

          currentX = stepBaseX + stridePx * u;

          const isFrontPlanted = stepIndex % 2 === 0;
          if (isFrontPlanted) {
            degFront = stanceDeg;
            degBack = swingDeg;
            liftBack = swingLift;
            squashBackX = 1 + 0.08 * landingSquash;
            squashBackY = 1 - 0.09 * landingSquash;
          } else {
            degBack = stanceDeg;
            degFront = swingDeg;
            liftFront = swingLift;
            squashFrontX = 1 + 0.08 * landingSquash;
            squashFrontY = 1 - 0.09 * landingSquash;
          }

          if (p > 0.86 && lastPuffStep !== stepIndex) {
            lastPuffStep = stepIndex;
            const bootX = currentX + (isFrontPlanted ? carriageW * 0.72 : carriageW * 0.56);
            spawnFootPuff(bootX, 'boot');
            if (stepIndex % 2 === 0) {
              spawnFootPuff(currentX + carriageW * 0.2, 'sack');
            }
          }

          bodyBobY = 5.5 * Math.pow(Math.abs(Math.cos(Math.PI * p)), 1.5);
          const tugIntensity = Math.sin(Math.PI * p);
          bodyLeanDeg = 6.8 + 3.2 * tugIntensity;
          bodyTiltDeg = (isFrontPlanted ? 1 : -1) * 2.4 * Math.sin(Math.PI * p);

          // Elasticity around GRIP POINT: scaleX 1.00..1.06 & rotate -2.8deg..0deg during tugs
          targetStretch = tugIntensity;

          const isTugStep = stepIndex % 3 === 1 || stepIndex === 0;
          if (isTugStep) {
            strainAlpha = Math.pow(Math.sin(Math.PI * clamp(p * 1.15, 0, 1)), 0.8);
            sweatAlpha = strainAlpha * 0.95;
            speedAlpha = tugIntensity * 0.85;
            if (p > 0.2 && p < 0.72) {
              setBubbleIfChanged(stepIndex % 2 === 0 ? 'ugh…' : 'heave!');
            } else {
              setBubbleIfChanged(null);
            }
          } else {
            setBubbleIfChanged(null);
          }
        } else if (mode === 'rest') {
          restTimer += dt;
          currentX = stepBaseX;

          const blend = clamp(restTimer / 0.28, 0, 1);
          const settle = easeInOutSine(blend);
          degFront = -22 * (1 - settle) + 10 * settle;
          degBack = 22 * (1 - settle) - 10 * settle;

          const pantWave = Math.sin(restTimer * Math.PI * 2.5);
          pantScaleY = 1 + 0.032 * pantWave;
          bodyBobY = -2.2 * Math.max(0, pantWave);
          bodyLeanDeg = 4.5 + 1.5 * Math.cos(restTimer * 4);
          breathAlpha = Math.max(0, pantWave) * 0.85;

          // Relax elasticity gently when resting
          targetStretch = -0.25 * settle;

          if (restTimer > 0.55 && restTimer < 1.65) {
            browWipeAlpha = Math.sin(((restTimer - 0.55) / 1.1) * Math.PI);
            setBubbleIfChanged('phew');
          } else {
            setBubbleIfChanged(null);
          }

          if (restTimer >= REST_DURATION) {
            mode = 'walk';
            stepProgress = 0;
            setBubbleIfChanged(null);
          }
        } else {
          endPauseTimer += dt;
          setBubbleIfChanged(null);
          if (endPauseTimer >= OFF_SCREEN_PAUSE) {
            mode = 'walk';
            stepIndex = 0;
            stepProgress = 0;
            stepBaseX = -(carriageW + 18);
            currentX = stepBaseX;
            lastPuffStep = -1;
            elasticEnvelope = 0;
          }
        }

        // Smooth elastic spring on sack tension (1.00..1.06 scaleX & 1-3deg rotation around grip point ONLY; 0 translation)
        const lerp = 1 - Math.exp(-12 * dt);
        elasticEnvelope += (targetStretch - elasticEnvelope) * lerp;
        const elasticScaleX =
          elasticEnvelope >= 0 ? 1 + 0.06 * elasticEnvelope : 1 + 0.02 * elasticEnvelope;
        sackRotDeg = elasticEnvelope >= 0 ? -2.8 * elasticEnvelope : -4.5 * elasticEnvelope;

        // Shared transform applied identically to BOTH body+sack-neck rig AND sack anchor so GRIP POINT never drifts 1px
        const totalBodyRot = bodyLeanDeg + bodyTiltDeg;
        const bodyTransform = `translate3d(0px, ${bodyBobY.toFixed(2)}px, 0) rotate(${totalBodyRot.toFixed(2)}deg) scaleY(${pantScaleY.toFixed(3)})`;

        carriageRef.current.style.opacity = mode === 'pause_end' ? '0' : '1';
        carriageRef.current.style.transform = `translate3d(${currentX.toFixed(2)}px, 0px, 0)`;

        if (legFrontRef.current) {
          legFrontRef.current.style.transform = `translate3d(0px, ${liftFront.toFixed(2)}px, 0) rotate(${degFront.toFixed(2)}deg) scale(${squashFrontX.toFixed(3)}, ${squashFrontY.toFixed(3)})`;
        }
        if (legBackRef.current) {
          legBackRef.current.style.transform = `translate3d(0px, ${liftBack.toFixed(2)}px, 0) rotate(${degBack.toFixed(2)}deg) scale(${squashBackX.toFixed(3)}, ${squashBackY.toFixed(3)})`;
        }
        if (bodyGroupRef.current) {
          bodyGroupRef.current.style.transform = bodyTransform;
        }
        if (sackAnchorRef.current) {
          sackAnchorRef.current.style.transform = bodyTransform;
        }
        if (sackElasticRef.current) {
          sackElasticRef.current.style.transform = `rotate(${sackRotDeg.toFixed(2)}deg) scaleX(${elasticScaleX.toFixed(4)})`;
        }

        if (strainRef.current) {
          strainRef.current.style.opacity = strainAlpha.toFixed(3);
        }
        if (sweat1Ref.current) {
          sweat1Ref.current.style.opacity = sweatAlpha.toFixed(3);
          sweat1Ref.current.style.transform = `translate3d(${(sweatAlpha * 8).toFixed(1)}px, ${(sweatAlpha * 10).toFixed(1)}px, 0)`;
        }
        if (sweat2Ref.current) {
          sweat2Ref.current.style.opacity = (sweatAlpha * 0.85).toFixed(3);
          sweat2Ref.current.style.transform = `translate3d(${(sweatAlpha * 12).toFixed(1)}px, ${(sweatAlpha * 14).toFixed(1)}px, 0)`;
        }
        if (speedRef.current) {
          speedRef.current.style.opacity = speedAlpha.toFixed(3);
        }
        if (trailRef.current) {
          trailRef.current.style.opacity = mode === 'walk' ? '0.88' : '0.45';
        }
        if (breathRef.current) {
          breathRef.current.style.opacity = breathAlpha.toFixed(3);
          breathRef.current.style.transform = `translate3d(${(-breathAlpha * 14).toFixed(1)}px, ${(-breathAlpha * 8).toFixed(1)}px, 0) scale(${(0.75 + breathAlpha * 0.55).toFixed(2)})`;
        }
        if (browWipeRef.current) {
          browWipeRef.current.style.opacity = browWipeAlpha.toFixed(3);
          browWipeRef.current.style.transform = `translate3d(${(Math.sin(restTimer * 10) * 3).toFixed(1)}px, 0px, 0)`;
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [reducedMotion]);

  return (
    <aside
      className="santa-drag-band"
      aria-hidden="true"
      data-paused={isPageHidden ? 'true' : 'false'}
      data-step-pair-sec={PAIR_DURATION}
    >
      <div className="santa-drag-strip" ref={stripRef}>
        <SnowGround />

        {/* Dynamic ground snow puffs behind sack & at boot landings */}
        <div className="pull-ground-puffs">
          {puffs.map((puff) => (
            <span
              key={puff.id}
              className="pull-ground-puff-slot"
              style={{ transform: `translate3d(${puff.x.toFixed(0)}px, 0px, 0)` }}
            >
              <span className={`pull-ground-puff pull-ground-puff--${puff.kind}`} />
            </span>
          ))}
        </div>

        <div className="pull-carriage" ref={carriageRef}>
          {/* Shallow fading snow rut strictly behind the sack */}
          <svg
            ref={trailRef}
            className="pull-drag-trail"
            width="136"
            height="16"
            viewBox="0 0 136 16"
            fill="none"
          >
            <defs>
              <linearGradient id="pull-trail-fade" x1="0" y1="8" x2="136" y2="8" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#9EC2DF" stopOpacity="0" />
                <stop offset="45%" stopColor="#A9CAE5" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#8BB4D6" stopOpacity="0.72" />
              </linearGradient>
            </defs>
            <path d="M4 10c32 2 78 1 128-1" stroke="url(#pull-trail-fade)" strokeWidth="5" strokeLinecap="round" />
            <path d="M16 12c38 1 76 0 116-1" stroke="#FFF8EC" strokeOpacity="0.52" strokeWidth="1.6" strokeLinecap="round" />
          </svg>

          {/* Effort speed lines behind sack */}
          <div className="pull-speed-lines" ref={speedRef}>
            <span className="speed-line speed-line--1" />
            <span className="speed-line speed-line--2" />
            <span className="speed-line speed-line--3" />
          </div>

          <div className="pull-stage">
            {/* STACKING BACK TO FRONT: 1. leg-back -> 2. sack -> 3. leg-front -> 4. body -> 5. sack-neck */}
            <img
              ref={legBackRef}
              src="/santa/leg-back.png"
              alt=""
              draggable={false}
              className="pull-layer pull-layer--leg-back"
            />

            {/* Sack shares identical body transform and rotates/stretches ONLY around mitten GRIP POINT */}
            <div className="pull-layer-group pull-layer--sack-anchor" ref={sackAnchorRef}>
              <div className="pull-layer-group pull-sack-elastic" ref={sackElasticRef}>
                <img
                  src="/santa/sack.png"
                  alt=""
                  draggable={false}
                  className="pull-layer-img pull-img--sack"
                />
              </div>
            </div>

            <img
              ref={legFrontRef}
              src="/santa/leg-front.png"
              alt=""
              draggable={false}
              className="pull-layer pull-layer--leg-front"
            />

            {/* Upper body rig: sack-neck is rigidly locked inside body right above mittens */}
            <div className="pull-layer-group pull-layer--body" ref={bodyGroupRef}>
              <img
                src="/santa/body.png"
                alt=""
                draggable={false}
                className="pull-layer-img pull-img--body"
              />
              <img
                ref={strainRef}
                src="/santa/face-strain.png"
                alt=""
                draggable={false}
                className="pull-layer pull-layer--face-strain"
              />
              <img
                src="/santa/sack-neck.png"
                alt=""
                draggable={false}
                className="pull-layer pull-layer--sack-neck"
              />

              {/* Sweat drops, breath puff, brow-wipe mitten cue & bubble */}
              <svg ref={sweat1Ref} className="pull-sweat pull-sweat--1" width="9" height="13" viewBox="0 0 10 14" fill="none">
                <path d="M5 1C3 5 1 7.4 1 9.6A4 4 0 0 0 9 9.6C9 7.4 7 5 5 1Z" fill="#BFE3FA" stroke="#39759E" strokeWidth="1.2" />
              </svg>
              <svg ref={sweat2Ref} className="pull-sweat pull-sweat--2" width="7" height="10" viewBox="0 0 10 14" fill="none">
                <path d="M5 1C3 5 1 7.4 1 9.6A4 4 0 0 0 9 9.6C9 7.4 7 5 5 1Z" fill="#D5EEFC" stroke="#39759E" strokeWidth="1.2" />
              </svg>
              <span ref={breathRef} className="pull-breath" />
              <span ref={browWipeRef} className="pull-brow-wipe" />
              {bubbleText && !reducedMotion && <span className="pull-bubble">{bubbleText}</span>}
            </div>
          </div>
        </div>
      </div>

      <p className="santa-drag-caption">Santa is working hard so nobody finds out.</p>
    </aside>
  );
}
