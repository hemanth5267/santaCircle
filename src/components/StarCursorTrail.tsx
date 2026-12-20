import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useStarCursor } from './useStarCursor';

/**
 * Lightweight, pointer-events: none sparkle trail & twinkle overlay for the
 * global gold Christmas star cursor on fine-pointer desktop screens.
 */
export function StarCursorTrail() {
  const cursor = useStarCursor();

  if (typeof document === 'undefined' || !cursor.trailActive) {
    return null;
  }

  return createPortal(
    <div className="star-cursor-layer" aria-hidden="true">
      {cursor.visible && (
        <span
          className={`star-cursor-twinkle ${cursor.isHover ? 'is-hover' : ''} ${cursor.isBusy ? 'is-busy' : ''}`}
          style={{
            transform: `translate3d(${cursor.x}px, ${cursor.y}px, 0)`,
          }}
        />
      )}

      {cursor.sparkles.map((s) => (
        <svg
          key={s.id}
          viewBox="0 0 12 12"
          fill="none"
          className={`star-sparkle-dot star-sparkle-dot--${s.tone}`}
          style={
            {
              '--sx': `${s.x}px`,
              '--sy': `${s.y}px`,
              '--dx': `${s.dx}px`,
            } as CSSProperties
          }
        >
          <path
            d="M6 0.8l1.1 3.7 3.7 1.1-3.7 1.1L6 10.4 4.9 6.7 1.2 5.6l3.7-1.1Z"
            fill="currentColor"
          />
        </svg>
      ))}
    </div>,
    document.body,
  );
}
