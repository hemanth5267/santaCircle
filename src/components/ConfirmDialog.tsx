import { useEffect, useRef } from 'react';
import { AlertIcon, SparkleIcon } from './Icons';

export type ConfirmKind = 'draw' | 'leave' | 'remove';

type ConfirmDialogProps = {
  kind: ConfirmKind | null;
  targetName?: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({ kind, targetName, busy, onConfirm, onCancel }: ConfirmDialogProps) {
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
      // Focus safe action on destructive confirmations; confirm on draw
      if (kind === 'draw') {
        confirmRef.current?.focus();
      } else {
        cancelRef.current?.focus();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [kind]);

  const isDestructive = kind === 'leave' || kind === 'remove';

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
        <div className={`confirm-dialog-badge ${isDestructive ? 'confirm-dialog-badge--danger' : ''}`} aria-hidden="true">
          {isDestructive ? <AlertIcon size={22} /> : <SparkleIcon size={22} />}
        </div>
        <h1 id="confirm-dialog-title" className="confirm-dialog-title">
          {copy.title}
        </h1>
        <p id="confirm-dialog-body" className="confirm-dialog-body">
          {copy.body}
        </p>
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
            className={`btn ${isDestructive ? 'btn-danger-solid' : 'btn-primary'}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Working…' : copy.confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
