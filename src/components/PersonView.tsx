import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  ExternalLinkIcon,
  HeartWishIcon,
  LockGiftIcon,
  LockIcon,
  PinIcon,
  SparkleIcon,
} from './Icons';
import { OrnamentDivider } from './OrnamentDivider';
import { safeExternalUrl } from '../utils/url';

type WishJson = {
  title?: string;
  link?: string;
  note?: string;
  price?: number;
};

type AssignmentPayload = {
  receiver?: { name?: string; city?: string };
  wishlist?: WishJson[];
  revision?: number;
  santa?: { name?: string; city?: string } | null;
  status?: string;
  dataDeleted?: boolean;
  revealSantas?: boolean;
};

type PersonViewProps = {
  exchangeId: string;
  currency: string;
  budgetAmount: number;
  isParticipant: boolean;
  drawn: boolean;
  ended?: boolean;
  busy?: boolean;
  assignment: AssignmentPayload | null;
  changedNotice: boolean;
  onOpenCompleteConfirm?: () => void;
};

type ConfettiPiece = {
  x: string;
  y: string;
  rot: string;
  delay: string;
  tone: number;
};

const CONFETTI_PIECES: ConfettiPiece[] = Array.from({ length: 24 }, (_, i) => {
  const angle = (i / 24) * Math.PI * 2;
  const dist = 90 + ((i * 29) % 110);
  const dx = Math.round(Math.cos(angle) * dist);
  const dy = Math.round(Math.sin(angle) * dist - 40);
  const rot = `${((i * 53) % 360) - 180}deg`;
  return {
    x: `${dx}px`,
    y: `${dy}px`,
    rot,
    delay: `${(i % 5) * 28}ms`,
    tone: i % 4,
  };
});

function revealedStorageKey(exchangeId: string, revision: number) {
  return `santa.revealed.${exchangeId}.${revision}`;
}

export function PersonView({
  exchangeId,
  currency,
  budgetAmount,
  isParticipant,
  drawn,
  ended = false,
  busy = false,
  assignment,
  changedNotice,
  onOpenCompleteConfirm,
}: PersonViewProps) {
  const dataDeleted = Boolean(assignment?.dataDeleted);
  const santa = assignment?.santa ?? null;
  const hasMatch = Boolean(isParticipant && drawn && assignment?.receiver && !dataDeleted);
  const revision = assignment?.revision ?? 1;
  const storageKey = revealedStorageKey(exchangeId, revision);
  const middleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    middleRef.current?.scrollTo({ top: 0, left: 0 });
  }, [exchangeId, hasMatch, revision]);

  const [stage, setStage] = useState<'opening' | 'revealed'>(() => {
    if (!hasMatch) return 'revealed';
    if (typeof window !== 'undefined') {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'revealed';
      if (sessionStorage.getItem(storageKey) === '1') return 'revealed';
    }
    return 'opening';
  });

  const [showConfetti, setShowConfetti] = useState(false);

  useEffect(() => {
    if (!hasMatch) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const alreadyRevealed = sessionStorage.getItem(storageKey) === '1';

    if (reduced || alreadyRevealed) {
      return;
    }

    const openTimer = window.setTimeout(() => {
      sessionStorage.setItem(storageKey, '1');
      setStage('revealed');
      setShowConfetti(true);
    }, 820);

    const confettiTimer = window.setTimeout(() => {
      setShowConfetti(false);
    }, 2400);

    return () => {
      window.clearTimeout(openTimer);
      window.clearTimeout(confettiTimer);
    };
  }, [hasMatch, storageKey]);

  const receiver = assignment?.receiver;
  const wishlist = assignment?.wishlist ?? [];

  return (
    <section className="page-section" aria-labelledby="person-title">
      <div className="page-heading-block">
        <span className="page-eyebrow">Your Secret Match</span>
        <h1 id="person-title" className="page-title">
          My person
        </h1>
        <OrnamentDivider />
      </div>
      <div className="person-middle" ref={middleRef}>
        {dataDeleted ? (
        <article className="card card--locked">
          <div className="locked-state">
            <span className="locked-icon-wrap" aria-hidden="true">
              <LockGiftIcon size={64} />
            </span>
            <h2 className="card-title">Game data has been deleted</h2>
            <p className="locked-desc">
              Private pairings, reveal details, and wishlists for this ended game have been permanently removed.
            </p>
          </div>
        </article>
      ) : !hasMatch || !receiver ? (
        <article className="card card--locked">
          <div className="locked-state">
            <span className="locked-icon-wrap" aria-hidden="true">
              <LockGiftIcon size={64} />
            </span>
            <h2 className="card-title">Names have not been drawn yet</h2>
            <p className="locked-desc">
              {isParticipant
                ? 'Once the host presses Draw names in the Game tab, your secret recipient and their wishlist will appear right here.'
                : 'Join this game first, and once the host draws names your match will appear here.'}
            </p>
          </div>
        </article>
      ) : stage === 'opening' ? (
        <article className="card card--gold-accent unwrap-stage" aria-live="polite">
          <div className="gift-box-scene" aria-hidden="true">
            <div className="gift-box-glow" />
            <div className="gift-box">
              <div className="gift-lid">
                <span className="gift-bow gift-bow--left" />
                <span className="gift-bow gift-bow--right" />
                <span className="gift-lid-ribbon" />
              </div>
              <div className="gift-base">
                <span className="gift-base-ribbon" />
              </div>
            </div>
          </div>
          <p className="unwrap-caption">Unwrapping your Secret Santa match…</p>
        </article>
      ) : (
        <div className="person-reveal-wrap">
          {ended && santa?.name && (
            <article className="card card--gold-accent santa-reveal-card" aria-live="polite">
              <div className="santa-reveal-header">
                <span className="pill pill--gold">
                  <SparkleIcon size={14} />
                  <span>Secret Santa Reveal</span>
                </span>
              </div>
              <p className="santa-reveal-text">
                Your Secret Santa was:{' '}
                <strong>
                  {santa.name}
                  {santa.city ? ` (${santa.city})` : ''}
                </strong>
              </p>
            </article>
          )}

          {showConfetti && (
            <div className="confetti-burst" aria-hidden="true">
              {CONFETTI_PIECES.map((c, idx) => (
                <span
                  key={idx}
                  className={`confetti-piece confetti-piece--${c.tone}`}
                  style={
                    {
                      '--cx': c.x,
                      '--cy': c.y,
                      '--crot': c.rot,
                      '--cdelay': c.delay,
                    } as CSSProperties
                  }
                />
              ))}
            </div>
          )}

          <article className="card card--gold-accent person-card">
            {changedNotice && (
              <div className="rebalance-notice" role="status">
                <SparkleIcon size={17} />
                <span>Your assignment changed after a player left. Here is your new match.</span>
              </div>
            )}

            <div className="person-card-header">
              <span className="keep-secret-pill">
                <LockIcon size={14} />
                <span>{ended ? 'Game ended' : 'Keep it secret'}</span>
              </span>
              <span className="pill pill--gold">
                Budget: {currency} {budgetAmount}
              </span>
            </div>

            <div className="person-hero">
              <p className="person-hero-label">You are gifting to</p>
              <h2 className="person-hero-name">{receiver.name}</h2>
              <div className="pill-row person-hero-meta">
                {receiver.city && (
                  <span className="pill pill--blush">
                    <PinIcon size={13} />
                    <span>{receiver.city}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="person-wishlist-section">
              <div className="person-wishlist-heading">
                <HeartWishIcon size={18} />
                <h3>Their wishlist</h3>
              </div>

              {wishlist.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-state-icon" aria-hidden="true">
                    <SparkleIcon size={20} />
                  </span>
                  <p className="empty-state-text">
                    They have not added any wishes yet — check back soon for gift ideas.
                  </p>
                </div>
              ) : (
                <ul className={`wish-list${wishlist.length > 3 ? ' wish-list--scrollable' : ''}`} role="list">
                  {wishlist.map((w, idx) => {
                    const href = safeExternalUrl(w.link);
                    return (
                      <li key={idx} className="wish-card">
                        <div className="wish-card-content">
                          <div className="wish-title-line">
                            <strong className="wish-title">{w.title}</strong>
                            {w.price != null && (
                              <span className="pill pill--gold">
                                ~ {currency} {w.price}
                              </span>
                            )}
                          </div>
                          {w.note && <p className="wish-note">{w.note}</p>}
                          {href && (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="wish-link"
                            >
                              <span>View gift link</span>
                              <ExternalLinkIcon size={14} />
                            </a>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </article>
          {!ended && onOpenCompleteConfirm && (
            <div className="person-complete-row">
              <button
                type="button"
                className="completed-action"
                onClick={onOpenCompleteConfirm}
                disabled={busy}
              >
                <svg
                  className="completed-action-icon"
                  viewBox="0 0 16 16"
                  width="16"
                  height="16"
                  aria-hidden="true"
                  fill="none"
                >
                  <path d="M3 8.2 6.3 11.5 13 4.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>Completed</span>
              </button>
            </div>
          )}
        </div>
        )}
      </div>
    </section>
  );
}
