import { useEffect, useState } from 'react';
import { ChecklistCard } from './ChecklistCard';
import {
  CheckIcon,
  CopyIcon,
  GiftIcon,
  LockIcon,
  RefreshIcon,
  SparkleIcon,
  TrashIcon,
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
    status?: string | null;
    revealSantas?: boolean | null;
    endedPlayerCount?: number | null;
    dataDeleted?: boolean | null;
  };
  gameStatus: 'open' | 'drawn' | 'ended';
  participantCount: number;
  drawn: boolean;
  isHost: boolean;
  isParticipant: boolean;
  shareCode: string | null;
  receiverName?: string;
  busy: boolean;
  drawingNames?: boolean;
  tooFewPlayers: boolean;
  hasWishes: boolean;
  hasSavedBan: boolean;
  bansSkipped: boolean;
  viewedPerson: boolean;
  completionProgress?: { completedCount: number; totalCount: number } | null;
  onRefresh: () => void;
  onCopyCode: (code: string) => Promise<boolean>;
  onOpenDrawConfirm: () => void;
  onOpenEndGameConfirm: () => void;
  onOpenDeleteDataConfirm: () => void;
  onOpenLeaveConfirm: () => void;
  onOpenWishesTab: () => void;
  onOpenPlayersTab: () => void;
  onSkipBans: () => void;
  onOpenPersonTab: () => void;
  onExitToHome: () => void;
};

export function GameLobbyView({
  exchange,
  gameStatus,
  participantCount,
  drawn,
  isHost,
  isParticipant,
  shareCode,
  receiverName,
  busy,
  tooFewPlayers,
  hasWishes,
  hasSavedBan,
  bansSkipped,
  viewedPerson,
  completionProgress = null,
  drawingNames = false,
  onRefresh,
  onCopyCode,
  onOpenDrawConfirm,
  onOpenEndGameConfirm,
  onOpenDeleteDataConfirm,
  onOpenLeaveConfirm,
  onOpenWishesTab,
  onOpenPlayersTab,
  onSkipBans,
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

  const statusBadge =
    gameStatus === 'ended'
      ? { label: 'Ended', cls: 'pill--cranberry' }
      : gameStatus === 'drawn'
        ? { label: 'Drawn', cls: 'pill--success' }
        : { label: 'Open', cls: 'pill--neutral' };

  const isEnded = gameStatus === 'ended';
  const summaryPlayers = exchange.endedPlayerCount ?? participantCount;

  return (
    <section className="page-section" aria-labelledby="lobby-title">
      <div className="page-heading-block">
        <span className="page-eyebrow">
          {isEnded ? 'Exchange Closed' : isHost ? 'Hosting Exchange' : 'Exchange Lobby'}
        </span>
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
          <span className={`pill ${statusBadge.cls}`}>Status: {statusBadge.label}</span>
        </div>
      </div>

      {isEnded ? (
        <div className="card-grid card-grid--single stagger-grid">
          <article className="card card--gold-accent ended-card" aria-labelledby="ended-title">
            <div className="card-header-with-icon">
              <span className="card-icon-badge card-icon-badge--gold" aria-hidden="true">
                <GiftIcon size={20} />
              </span>
              <div>
                <h2 id="ended-title" className="card-title">
                  This game has ended. Merry Christmas!
                </h2>
                <p className="card-description">
                  {exchange.dataDeleted
                    ? 'Private assignments, wishlists, bans, and membership records have been deleted.'
                    : exchange.revealSantas
                      ? 'Secret Santas are revealed on the My person tab until the data is deleted.'
                      : 'Pairings remain secret. Everyone can still view who they gave to on My person until the data is deleted.'}
                </p>
              </div>
            </div>

            <dl className="ended-summary-grid">
              <div className="ended-summary-item">
                <dt>Game</dt>
                <dd>{exchange.name}</dd>
              </div>
              <div className="ended-summary-item">
                <dt>Budget</dt>
                <dd>
                  {exchange.currency} {exchange.budgetAmount}
                </dd>
              </div>
              <div className="ended-summary-item">
                <dt>Players</dt>
                <dd>{summaryPlayers}</dd>
              </div>
            </dl>

            <div className="ended-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={onExitToHome}
                disabled={busy}
              >
                <SparkleIcon size={18} />
                <span>Start a new game</span>
              </button>

              {isParticipant && !exchange.dataDeleted && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onOpenPersonTab}
                  disabled={busy}
                >
                  <GiftIcon size={18} />
                  <span>View My person</span>
                </button>
              )}
            </div>

            <p className="ended-retention-note">
              {exchange.dataDeleted
                ? 'Game data has been deleted.'
                : 'Game data is deleted automatically 7 days after the game ends.'}
            </p>

            {isHost && !exchange.dataDeleted && (
              <div className="lobby-leave-row ended-host-cleanup">
                <button
                  type="button"
                  className="btn-link-danger"
                  onClick={onOpenDeleteDataConfirm}
                  disabled={busy}
                >
                  <TrashIcon size={15} />
                  <span>Delete game data now</span>
                </button>
              </div>
            )}
          </article>
        </div>
      ) : (
        <div className="card-grid card-grid--two lobby-active-grid stagger-grid">
          {/* Main Status & Controls Card */}
          <article className="card lobby-status-card">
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

              {isHost && drawn && completionProgress && (
                <div className="lobby-completion-row">
                  <span className="lobby-completion-label">Gifts completed</span>
                  <span className="lobby-completion-value">
                    {completionProgress.completedCount} of {completionProgress.totalCount} completed
                  </span>
                </div>
              )}
            </div>

            {isHost && !drawn && (
              <div className="lobby-draw-block">
                <button
                  type="button"
                  className={`btn btn-primary btn-full ${drawingNames ? 'is-spinning' : ''}`}
                  disabled={busy || tooFewPlayers || drawingNames}
                  onClick={onOpenDrawConfirm}
                  title={
                    tooFewPlayers
                      ? 'At least 3 players are needed before drawing names.'
                      : 'Draw Secret Santa pairings'
                  }
                  aria-describedby={tooFewPlayers ? 'draw-disabled-reason' : undefined}
                >
                  <SparkleIcon size={18} />
                  <span>{drawingNames ? 'Drawing names...' : 'Draw names'}</span>
                </button>
                {tooFewPlayers && (
                  <p id="draw-disabled-reason" className="helper-note">
                    <LockIcon size={15} />
                    <span>
                      Disabled until at least 3 players have joined so everyone gets a secret,
                      non-reciprocal match.
                    </span>
                  </p>
                )}
              </div>
            )}

            {isHost && drawn && (
              <div className="lobby-draw-block">
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  disabled={busy}
                  onClick={onOpenEndGameConfirm}
                >
                  <LockIcon size={16} />
                  <span>End game</span>
                </button>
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

          {/* Compact Onboarding Checklist Card */}
          <ChecklistCard
            hasWishes={hasWishes}
            hasSavedBan={hasSavedBan}
            bansSkipped={bansSkipped}
            drawn={drawn}
            viewedPerson={viewedPerson}
            isParticipant={isParticipant}
            busy={busy}
            onOpenWishesTab={onOpenWishesTab}
            onOpenPlayersTab={onOpenPlayersTab}
            onSkipBans={onSkipBans}
            onOpenPersonTab={onOpenPersonTab}
          />

          {/* Host Share Ticket OR Match Ready Card (compact full-width strip below) */}
          {isHost && shareCode && (
            <article className="card card--gold-accent lobby-wide-card lobby-ticket-strip">
              <div className="lobby-ticket-strip-info">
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

              <div className="ticket-box ticket-box--compact">
                <span className="ticket-notch ticket-notch--left" aria-hidden="true" />
                <span className="ticket-notch ticket-notch--right" aria-hidden="true" />
                <span className="ticket-eyebrow">Exchange Code</span>
                <div className="ticket-code" aria-label={`Game code ${shareCode.split('').join(' ')}`}>
                  {shareCode}
                </div>
              </div>

              <button
                type="button"
                className={`btn ${copied ? 'btn-gold' : 'btn-primary'} lobby-ticket-copy-btn`}
                onClick={() => void handleCopy()}
              >
                {copied ? <CheckIcon size={18} /> : <CopyIcon size={18} />}
                <span>{copied ? 'Copied!' : 'Copy code'}</span>
              </button>
            </article>
          )}

          {(!isHost || !shareCode) && isParticipant && drawn && receiverName && (
            <article className="card card--gold-accent lobby-wide-card lobby-ready-strip">
              <div className="lobby-ticket-strip-info">
                <span className="card-icon-badge card-icon-badge--gold" aria-hidden="true">
                  <GiftIcon size={20} />
                </span>
                <div>
                  <h2 className="card-title">Your draw is ready</h2>
                  <p className="card-description">
                    Open the My person tab to unwrap who you are gifting to and check their wishlist.
                  </p>
                </div>
              </div>
              <button type="button" className="btn btn-primary" onClick={onOpenPersonTab}>
                <GiftIcon size={18} />
                <span>Open My person</span>
              </button>
            </article>
          )}
        </div>
      )}
    </section>
  );
}
