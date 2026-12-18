import { useEffect, useState } from 'react';
import {
  CheckIcon,
  CopyIcon,
  GiftIcon,
  LockIcon,
  RefreshIcon,
  SparkleIcon,
  UsersIcon,
} from './Icons';
import { OrnamentDivider } from './OrnamentDivider';

type GameLobbyViewProps = {
  exchange: {
    id: string;
    name: string;
    budgetAmount: number;
    currency: string;
    exchangeDate?: string | null;
  };
  participantCount: number;
  drawn: boolean;
  isHost: boolean;
  isParticipant: boolean;
  shareCode: string | null;
  receiverName?: string;
  busy: boolean;
  tooFewPlayers: boolean;
  onRefresh: () => void;
  onCopyCode: (code: string) => Promise<boolean>;
  onOpenDrawConfirm: () => void;
  onOpenLeaveConfirm: () => void;
  onOpenPersonTab: () => void;
  onExitToHome: () => void;
};

export function GameLobbyView({
  exchange,
  participantCount,
  drawn,
  isHost,
  isParticipant,
  shareCode,
  receiverName,
  busy,
  tooFewPlayers,
  onRefresh,
  onCopyCode,
  onOpenDrawConfirm,
  onOpenLeaveConfirm,
  onOpenPersonTab,
  onExitToHome,
}: GameLobbyViewProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2200);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const progressPct = Math.min(100, Math.round((participantCount / 3) * 100));
  const progressText =
    participantCount >= 3
      ? `${participantCount} players joined — ready to draw`
      : `${participantCount} of 3 needed`;

  async function handleCopy() {
    if (!shareCode) return;
    const ok = await onCopyCode(shareCode);
    if (ok) setCopied(true);
  }

  const hasSecondCard = Boolean((isHost && shareCode) || (isParticipant && drawn && receiverName));

  return (
    <section className="page-section" aria-labelledby="lobby-title">
      <div className="page-heading-block">
        <span className="page-eyebrow">{isHost ? 'Hosting Exchange' : 'Exchange Lobby'}</span>
        <h1 id="lobby-title" className="page-title">
          {exchange.name}
        </h1>
        <OrnamentDivider />
        <div className="pill-row lobby-meta-pills">
          <span className="pill pill--gold">
            Budget: {exchange.currency} {exchange.budgetAmount}
          </span>
          {exchange.exchangeDate && (
            <span className="pill pill--blush">Gift day: {exchange.exchangeDate}</span>
          )}
          <span className={`pill ${drawn ? 'pill--success' : 'pill--neutral'}`}>
            {drawn ? 'Names drawn' : 'Gathering players'}
          </span>
        </div>
      </div>

      <div className={`card-grid ${hasSecondCard ? 'card-grid--two' : 'card-grid--single'} stagger-grid`}>
        {/* Main Status & Controls Card */}
        <article className="card">
          <div className="card-header">
            <div className="card-header-with-icon">
              <span className="card-icon-badge" aria-hidden="true">
                <UsersIcon size={20} />
              </span>
              <div>
                <h2 className="card-title">Exchange status</h2>
                <p className="card-description">
                  {drawn
                    ? 'Names have been drawn cleanly on the server.'
                    : 'Waiting for everyone to join and add their wishlists.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              className={`btn-icon ${busy ? 'is-spinning' : ''}`}
              onClick={onRefresh}
              disabled={busy}
              aria-label="Refresh game status"
              title="Refresh"
            >
              <RefreshIcon size={18} />
            </button>
          </div>

          <div className="progress-block">
            <div className="progress-label-row">
              <span className="progress-label">Players joined</span>
              <span className="progress-value">{progressText}</span>
            </div>
            <div
              className="progress-track"
              role="progressbar"
              aria-label="Players joined toward minimum of three"
              aria-valuemin={0}
              aria-valuemax={3}
              aria-valuenow={Math.min(participantCount, 3)}
            >
              <div className="progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
          </div>

          {isHost && !drawn && (
            <div className="lobby-draw-block">
              <button
                type="button"
                className="btn btn-primary btn-full"
                disabled={busy || tooFewPlayers}
                onClick={onOpenDrawConfirm}
                title={
                  tooFewPlayers
                    ? 'At least 3 players are needed before drawing names.'
                    : 'Draw Secret Santa pairings'
                }
                aria-describedby={tooFewPlayers ? 'draw-disabled-reason' : undefined}
              >
                <SparkleIcon size={18} />
                <span>Draw names</span>
              </button>
              {tooFewPlayers && (
                <p id="draw-disabled-reason" className="helper-note">
                  <LockIcon size={15} />
                  <span>
                    Disabled until at least 3 players have joined so everyone gets a secret, non-reciprocal match.
                  </span>
                </p>
              )}
            </div>
          )}

          {!isHost && !drawn && (
            <p className="helper-note">
              <SparkleIcon size={16} />
              <span>
                Add your wishlist ideas and any exclusions while the host prepares the draw.
              </span>
            </p>
          )}

          {isParticipant ? (
            <div className="lobby-leave-row">
              <button
                type="button"
                className="btn-link-danger"
                onClick={onOpenLeaveConfirm}
                disabled={busy}
              >
                Leave this game
              </button>
            </div>
          ) : (
            <div className="lobby-leave-row">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onExitToHome}
                disabled={busy}
              >
                Join or start another game
              </button>
            </div>
          )}
        </article>

        {/* Host Share Ticket OR Match Ready Card */}
        {isHost && shareCode && (
          <article className="card card--gold-accent">
            <div className="card-header-with-icon">
              <span className="card-icon-badge card-icon-badge--gold" aria-hidden="true">
                <GiftIcon size={20} />
              </span>
              <div>
                <h2 className="card-title">Invite ticket</h2>
                <p className="card-description">
                  Share this code with your friends so they can join the circle.
                </p>
              </div>
            </div>

            <div className="ticket-box">
              <span className="ticket-notch ticket-notch--left" aria-hidden="true" />
              <span className="ticket-notch ticket-notch--right" aria-hidden="true" />
              <span className="ticket-eyebrow">Exchange Code</span>
              <div className="ticket-code" aria-label={`Game code ${shareCode.split('').join(' ')}`}>
                {shareCode}
              </div>
            </div>

            <button
              type="button"
              className={`btn ${copied ? 'btn-gold' : 'btn-primary'}`}
              onClick={() => void handleCopy()}
            >
              {copied ? <CheckIcon size={18} /> : <CopyIcon size={18} />}
              <span>{copied ? 'Copied!' : 'Copy code'}</span>
            </button>
          </article>
        )}

        {isParticipant && drawn && receiverName && (
          <article className="card card--gold-accent">
            <div className="card-header-with-icon">
              <span className="card-icon-badge card-icon-badge--gold" aria-hidden="true">
                <GiftIcon size={20} />
              </span>
              <div>
                <h2 className="card-title">Your person is ready</h2>
                <p className="card-description">
                  The draw is sealed. Open your match card to see their wishlist and city.
                </p>
              </div>
            </div>

            <button type="button" className="btn btn-primary" onClick={onOpenPersonTab}>
              <SparkleIcon size={18} />
              <span>Unwrap my person</span>
            </button>
          </article>
        )}
      </div>
    </section>
  );
}
