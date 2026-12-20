import { useRef } from 'react';
import { SNOWMAN_BUILD_STEPS, useSnowmanBuilder } from './useSnowmanBuilder';
import './snowman.css';

function GoldSparkle({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 1.5L14.3 9.7L22.5 12L14.3 14.3L12 22.5L9.7 14.3L1.5 12L9.7 9.7L12 1.5Z"
        fill="#F0D9A0"
        stroke="#B88A3E"
        strokeWidth="1"
      />
    </svg>
  );
}

export default function SnowmanBuilder() {
  const stageRef = useRef<HTMLDivElement | null>(null);

  const {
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
  } = useSnowmanBuilder(stageRef);

  const hasStep = (index: number) => visibleCount > index;
  const isAnyActive = draggingIds.length > 0 || returningIds.length > 0;
  const isIdleAlive = !reducedMotion && isBuilt && !celebrating && draggingIds.length === 0;

  return (
    <div
      className={`snowman-layer ${isAnyActive ? 'has-active' : ''}`.trim()}
      aria-hidden="true"
      data-page-hidden={pageHidden ? 'true' : 'false'}
      data-snowman-steps={visibleCount}
      data-can-drag={canDrag ? 'true' : 'false'}
      data-snowman-dragging={draggingIds.length > 0 ? 'true' : 'false'}
    >
      <div className={`snowman-anchor ${isAnyActive ? 'has-active' : ''}`.trim()}>
        <div className="snowman-stage" ref={stageRef}>
          <div
            className={`snowman-rig ${isIdleAlive ? 'is-idle-alive' : ''} ${
              celebrating ? 'is-celebrating' : ''
            }`.trim()}
          >
            {/* Ambient ground cushion once base drops */}
            {hasStep(0) && <div className="snowman-ground" />}

            {/* Gentle settling snow at feet (paused when dragging) */}
            {isBuilt && draggingIds.length === 0 && (
              <div className="snowman-foot-snow">
                <span className="snowman-foot-flake snowman-foot-flake--1" />
                <span className="snowman-foot-flake snowman-foot-flake--2" />
                <span className="snowman-foot-flake snowman-foot-flake--3" />
                <span className="snowman-foot-flake snowman-foot-flake--4" />
              </div>
            )}

            {/* Sequential parts (1..11), independently draggable once built & celebration ends */}
            {SNOWMAN_BUILD_STEPS.map((part, index) => {
              if (!hasStep(index)) return null;

              const isDragging = draggingIds.includes(part.id);
              const isReturning = returningIds.includes(part.id);
              const isDropping = activeDropIndex === index;
              const isEye = part.id === 'eye-left' || part.id === 'eye-right';

              // Face reaction when a non-eye part is held: show each stationary eye's half of eyes-wide.png (or eye-closed.png on blink) inside its own clipPath so the right eye never vanishes
              const showWideEye =
                isEye && !isDragging && !isReturning && holdingNonEye && !reducedMotion;

              const showClosedEye =
                isEye &&
                !isDragging &&
                !isReturning &&
                !holdingNonEye &&
                blinking &&
                draggingIds.length === 0;

              let displaySrc = part.src;
              if (showWideEye) {
                displaySrc = '/snowman/eyes-wide.png';
              } else if (showClosedEye) {
                displaySrc = '/snowman/eye-closed.png';
              }

              const slotClass = [
                'snowman-part-slot',
                isDropping ? 'is-dropping' : '',
                canDrag ? 'is-grabbable' : '',
                isDragging ? 'is-dragging' : '',
                isReturning ? 'is-returning' : '',
              ]
                .filter(Boolean)
                .join(' ');

              const secondaryClass =
                part.id === 'scarf' && isIdleAlive
                  ? 'snowman-secondary snowman-secondary--scarf'
                  : part.id === 'nose' && isIdleAlive
                    ? 'snowman-secondary snowman-secondary--nose'
                    : '';

              return (
                <div
                  key={part.id}
                  ref={(el) => setPartSlotEl(part.id, el)}
                  className={slotClass}
                  data-part-id={part.id}
                  style={{
                    zIndex: part.zIndex,
                    transformOrigin: part.originPct,
                    clipPath: canDrag ? part.clipPath : undefined,
                  }}
                  onPointerDown={canDrag ? (e) => onPartPointerDown(part, e) : undefined}
                  onDragStart={(e) => e.preventDefault()}
                >
                  <div className={`snowman-part-inner ${secondaryClass}`.trim()}>
                    <img
                      className="snowman-part-img"
                      src={displaySrc}
                      alt=""
                      draggable={false}
                      onDragStart={(e) => e.preventDefault()}
                      decoding="async"
                    />
                  </div>
                </div>
              );
            })}

            {/* Tiny snow puffs on part drops & spring-back landings */}
            {landPuffs.map((lp) => (
              <span
                key={lp.id}
                className="snowman-land-puff"
                style={{ top: `${lp.topPct}%`, left: `${lp.leftPct}%` }}
              />
            ))}

            {/* Ta-da! celebration sparkle burst */}
            {celebrating && !reducedMotion && (
              <div className="snowman-burst">
                <GoldSparkle className="snowman-burst-star snowman-burst-star--1" />
                <GoldSparkle className="snowman-burst-star snowman-burst-star--2" />
                <GoldSparkle className="snowman-burst-star snowman-burst-star--3" />
                <GoldSparkle className="snowman-burst-star snowman-burst-star--4" />
              </div>
            )}

            {/* Celebration or playful drag reaction bubbles ("Ta-da!", "Whee!", "Hey!") */}
            {celebrating && <span className="snowman-bubble">Ta-da!</span>}
            {!celebrating && dragBubble && !reducedMotion && (
              <span className="snowman-bubble">{dragBubble}</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
