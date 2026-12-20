import type { CSSProperties, RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { UseSantaPeekResult } from './useSantaPeek';
import './peek.css';

type SantaPeekProps = {
  peek: UseSantaPeekResult;
  rigRef: RefObject<HTMLDivElement | null>;
};

export default function SantaPeek({ peek, rigRef }: SantaPeekProps) {
  if (typeof document === 'undefined') return null;

  const isCelebrating = peek.state === 'celebrate';
  const showThought = peek.thoughtVisible && !peek.oopsVisible && peek.state === 'watching';
  const showRig = !peek.reducedMotion || peek.state === 'watching';

  return createPortal(
    <div
      className="santa-peek-layer"
      aria-hidden="true"
      data-state={peek.state}
      data-lean={peek.leanLevel}
      data-eyebrows={peek.eyebrowsRaised ? 'up' : 'rest'}
      data-blinking={peek.isBlinking ? 'true' : 'false'}
      data-reduced={peek.reducedMotion ? 'true' : 'false'}
      data-paused={peek.paused ? 'true' : 'false'}
    >
      <div className="santa-peek-anchor">
        {/* Thought bubble while spying on wishes */}
        {showThought && (
          <div className="santa-peek-bubble santa-peek-thought">
            <span>hmm</span>
            <svg width="13" height="13" viewBox="0 0 20 20" fill="none">
              <rect x="3" y="8" width="14" height="10" rx="2" fill="#D11622" />
              <rect x="8.5" y="8" width="3" height="10" fill="#F0D9A0" />
              <rect x="2" y="5" width="16" height="4" rx="1.5" fill="#EC2B36" />
              <circle cx="10" cy="4.5" r="2" fill="#F0D9A0" />
            </svg>
          </div>
        )}

        {/* Brief "Oops!" bubble on spooked exit */}
        {peek.oopsVisible && (
          <div className="santa-peek-bubble santa-peek-oops">Oops!</div>
        )}

        {/* Sparkle burst on wish save celebration */}
        {isCelebrating && (
          <div className="santa-peek-sparkles">
            <span className="peek-spark peek-spark--1" />
            <span className="peek-spark peek-spark--2" />
            <span className="peek-spark peek-spark--3" />
            <span className="peek-spark peek-spark--4" />
            <span className="peek-spark peek-spark--5" />
          </div>
        )}

        {/* Right-edge tilted peeking /santa/santa-peek.png artwork */}
        {showRig && (
          <div
            ref={rigRef}
            className="santa-peek-rig"
            style={{ '--head-tilt': `${peek.headTiltDeg}deg` } as CSSProperties}
          >
            <div className="santa-peek-breath">
              <div className="santa-peek-tilt">
                {/* Base artwork crop (hat, head, eyes, beard, shoulder) */}
                <img
                  src="/santa/santa-peek.png"
                  alt=""
                  draggable={false}
                  className="peek-img peek-img--base"
                />

                {/* Delayed pom-pom slice pivoting softly after head movement */}
                <img
                  src="/santa/santa-peek.png"
                  alt=""
                  draggable={false}
                  className="peek-img peek-img--pom"
                />

                {/* First-on-edge mitten slice + celebratory thumbs-up wiggle */}
                <img
                  src="/santa/santa-peek.png"
                  alt=""
                  draggable={false}
                  className="peek-img peek-img--mitten"
                />

                {/* Celebratory mitten thumbs-up overlay during wish save */}
                {isCelebrating && (
                  <span className="peek-thumbs-up" aria-hidden="true" />
                )}

                {/* Skin-tone blinking eyelid overlays pixel-locked over eyes */}
                <span className="peek-eyelid peek-eyelid--left" />
                <span className="peek-eyelid peek-eyelid--right" />

                {/* Subtle eyebrow nudge overlays */}
                <span className="peek-brow-nudge peek-brow-nudge--left" />
                <span className="peek-brow-nudge peek-brow-nudge--right" />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
