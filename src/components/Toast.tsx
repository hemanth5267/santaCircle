import { useEffect } from 'react';
import { AlertIcon, CheckIcon, CloseIcon, SparkleIcon } from './Icons';

export type ToastMessage = {
  kind: 'error' | 'success';
  text: string;
  sparkle?: boolean;
};

type ToastProps = {
  message: ToastMessage | null;
  onDismiss: () => void;
};

export function Toast({ message, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!message) return;
    const ms = message.kind === 'error' ? 7000 : 4500;
    const timer = window.setTimeout(onDismiss, ms);
    return () => window.clearTimeout(timer);
  }, [message, onDismiss]);

  return (
    <div className="toast-region" aria-live="polite" aria-atomic="true">
      {message && (
        <div
          className={`toast toast--${message.kind} ${message.sparkle ? 'toast--sparkle' : ''}`.trim()}
          role="status"
        >
          <span className="toast-icon" aria-hidden="true">
            {message.kind === 'error' ? (
              <AlertIcon size={18} />
            ) : message.sparkle ? (
              <SparkleIcon size={18} />
            ) : (
              <CheckIcon size={18} />
            )}
          </span>
          <p className="toast-text">{message.text}</p>
          <button
            type="button"
            className="toast-close"
            onClick={onDismiss}
            aria-label="Dismiss notification"
          >
            <CloseIcon size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
