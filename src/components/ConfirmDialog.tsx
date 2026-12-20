import { useEffect, useRef } from 'react';
import { AlertIcon, EyeIcon, LockIcon, SparkleIcon } from './Icons';

export type ConfirmKind = 'draw' | 'leave' | 'remove' | 'endGame' | 'deleteData' | 'complete';

type ConfirmDialogProps = {
  kind: ConfirmKind | null;
  targetName?: string;
  busy: boolean;
  drawingNames?: boolean;
  onConfirm: () => void;
  onEndGameChoice?: (revealSantas: boolean) => void;
  onCancel: () => void;
};

export function ConfirmDialog({
  kind,
  targetName,
  busy,
  drawingNames = false,
  onConfirm,
  onEndGameChoice,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (kind) {
      if (!dialog.open) {
        dialog.showModal();
      }
      if (kind === 'draw') {
        confirmRef.current?.focus();
      } else {
        cancelRef.current?.focus();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [kind]);

  const isDestructive = kind === 'leave' || kind === 'remove' || kind === 'deleteData';

  const copy = (() => {
    if (kind === 'draw') {
      return {
        title: 'Draw names now?',
        body: 'Once names are drawn, everyone can unwrap only the one person they are gifting to. Exclusions will be locked.',
        confirmLabel: 'Yes, draw names',
        cancelLabel: 'Not yet',
      };
    }
    if (kind === 'leave') {
      return {
        title: 'Leave this game?',
        body: 'Your wishlist and exclusions will be removed. If names were already drawn, the server will quietly rebalance the pairings.',
        confirmLabel: 'Leave game',
        cancelLabel: 'Stay in game',
      };
    }
    if (kind === 'deleteData') {
      return {
        title: 'Delete game data now?',
        body: 'This permanently deletes assignments, wishlists, bans, and membership records immediately and cannot be undone.',
        confirmLabel: 'Delete game data now',
        cancelLabel: 'Keep for 7 days',
      };
    }
    if (kind === 'endGame') {
      return {
        title: 'End this game?',
        body: 'Ending a game cannot be undone — joining, leaving, wishlists, bans, and draws will be locked.',
        confirmLabel: 'End game',
        cancelLabel: 'Cancel',
      };
    }
    if (kind === 'complete') {
      return {
        title: 'Mark this game as completed?',
        body: 'You will leave this game and can start or join another one. Your Secret Santa and the person you buy for are not affected.',
        confirmLabel: 'Confirm',
        cancelLabel: 'Cancel',
      };
    }
    return {
      title: `Remove ${targetName ?? 'this player'}?`,
      body: 'They will be removed from the lobby along with their wishlist and exclusions before names are drawn.',
      confirmLabel: 'Remove player',
      cancelLabel: 'Keep player',
    };
  })();

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-body"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={(e) => {
        if (busy) return;
        const dialog = dialogRef.current;
        if (!dialog) return;
        const rect = dialog.getBoundingClientRect();
        const outside =
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom;
        if (outside) onCancel();
      }}
    >
      <div className="confirm-dialog-inner">
        <div
          className={`confirm-dialog-badge ${
            isDestructive || kind === 'endGame' ? 'confirm-dialog-badge--danger' : ''
          }`.trim()}
          aria-hidden="true"
        >
          {isDestructive ? <AlertIcon size={22} /> : <SparkleIcon size={22} />}
        </div>
        <h1 id="confirm-dialog-title" className="confirm-dialog-title">
          {copy.title}
        </h1>
        <p id="confirm-dialog-body" className="confirm-dialog-body">
          {copy.body}
        </p>

        {kind === 'endGame' ? (
          <div className="endgame-dialog-choices">
            <button
              type="button"
              className="endgame-choice-btn endgame-choice-btn--reveal"
              disabled={busy}
              onClick={() => onEndGameChoice?.(true)}
            >
              <span className="endgame-choice-title">
                <EyeIcon size={17} />
                <span>{busy ? 'Ending game…' : 'End game and reveal Santas'}</span>
              </span>
              <span className="endgame-choice-desc">
                Every player will see who their Secret Santa was.
              </span>
            </button>

            <button
              type="button"
              className="endgame-choice-btn endgame-choice-btn--secret"
              disabled={busy}
              onClick={() => onEndGameChoice?.(false)}
            >
              <span className="endgame-choice-title">
                <LockIcon size={17} />
                <span>{busy ? 'Ending game…' : 'End game, keep everything secret'}</span>
              </span>
              <span className="endgame-choice-desc">No reveal — pairings stay secret.</span>
            </button>

            <div className="confirm-dialog-actions">
              <button
                ref={cancelRef}
                type="button"
                className="btn btn-secondary"
                onClick={onCancel}
                disabled={busy}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="confirm-dialog-actions">
            <button
              ref={cancelRef}
              type="button"
              className="btn btn-secondary"
              onClick={onCancel}
              disabled={busy}
            >
              {copy.cancelLabel}
            </button>
            <button
              ref={confirmRef}
              type="button"
              className={`btn ${isDestructive ? 'btn-danger-solid' : 'btn-primary'} ${kind === 'draw' && drawingNames ? 'is-spinning' : ''}`}
              onClick={onConfirm}
              disabled={busy}
            >
              {kind === 'draw' && drawingNames
                ? 'Drawing names...'
                : busy
                  ? 'Working…'
                  : copy.confirmLabel}
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
